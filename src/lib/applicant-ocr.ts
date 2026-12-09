import "server-only"
import { execFile } from "node:child_process"
import { access, mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { tmpdir } from "node:os"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { inspectApplicantDocument, type ApplicantDocumentFormat } from "@/lib/storage"
import { createJobLimiter, type JobLimiter, type JobSource } from "@/lib/job-limiter"
import {
  looksLikeIdCardDocument,
  parseApplicantOcrDocuments,
  parseApplicantOcrTexts,
  type ApplicantOcrDocumentText,
  type ApplicantOcrResult,
} from "@/app/(app)/applicants/ocr-parser"

const MAX_PDF_PAGES = 10
const MAX_TEXT_CHARACTERS = 150_000
const COMMAND_TIMEOUT_MS = 45_000
const COMMAND_OUTPUT_LIMIT = 4 * 1024 * 1024
const MAX_CONCURRENT_OCR_JOBS = 2
const MAX_IMAGE_PIXELS = 25_000_000

const MAX_CONCURRENT_PUBLIC_OCR_JOBS = 1
const MAX_WAITING_OCR_JOBS = 4
const OCR_QUEUE_WAIT_MS = 60_000
const MAX_OCR_PAGES_PER_JOB = 20
const OCR_JOB_TIME_BUDGET_MS = 90_000
const OCR_BUSY_MESSAGE = "ระบบอ่านเอกสารมีผู้ใช้จำนวนมาก กรุณากรอกข้อมูลเองหรือลองใหม่ภายหลัง"
const OCR_TIMEOUT_MESSAGE = "อ่านเอกสารใช้เวลานานเกินไป กรุณาแนบไฟล์ให้น้อยลงหรือกรอกข้อมูลเอง"

// Tesseract ใช้ทุก core ของเครื่องต่อ 1 process ถ้าไม่จำกัด บน server ที่ใช้ร่วมกับระบบอื่นจะกิน CPU เต็ม
// จำกัดเหลือ 1 thread ต่อ process (อ่านพร้อมกันสูงสุด = MAX_CONCURRENT_OCR_JOBS core)
const TESSERACT_THREAD_LIMIT = "1"

// ใช้คิวเดียวกันระหว่าง route/bundle ใน process เดียวกัน
const globalForOcr = globalThis as typeof globalThis & {
  __applicantOcrLimiter?: JobLimiter
}
const ocrLimiter = (globalForOcr.__applicantOcrLimiter ??= createJobLimiter({
  maxActive: MAX_CONCURRENT_OCR_JOBS,
  maxActivePublic: MAX_CONCURRENT_PUBLIC_OCR_JOBS,
  maxWaiting: MAX_WAITING_OCR_JOBS,
  // งานสาธารณะใช้คิวรอได้สูงสุด 3 ช่อง เพื่อเหลืออย่างน้อย 1 ช่องให้ HR
  maxWaitingPublic: 3,
  maxWaitMs: OCR_QUEUE_WAIT_MS,
}))

type OcrJobBudget = { pagesLeft: number; signal: AbortSignal }

function takeOcrPages(budget: OcrJobBudget, count: number) {
  if (count > budget.pagesLeft) {
    throw new ApplicantOcrError(
      `อ่านเอกสารได้ไม่เกิน ${MAX_OCR_PAGES_PER_JOB} หน้าต่อครั้ง กรุณาลดจำนวนไฟล์หรือจำนวนหน้า PDF แล้วลองใหม่`,
    )
  }
  budget.pagesLeft -= count
}

export class ApplicantOcrError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ApplicantOcrError"
  }
}

type ApplicantOcrInputDocument = {
  file: File
  label: string
  isIdCard?: boolean
  allowPdf?: boolean
  kind?: AttachmentKind
}

type ValidatedDocument = {
  label: string
  filename: string
  isIdCardSlot: boolean
  isPhotoSlot: boolean
  kind?: AttachmentKind
  bytes: Buffer
  format: Exclude<ApplicantDocumentFormat, "docx">
}

export async function readImageDimensions(bytes: Buffer): Promise<{ width: number; height: number } | null> {
  if (bytes.length < 12) return null

  // JPEG: SOI marker 0xFFD8, search for SOF0 (0xFFC0) or SOF2 (0xFFC2)
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2
    while (offset < bytes.length) {
      if (bytes[offset] !== 0xff) return null
      const marker = bytes[offset + 1]
      if (marker === 0xc0 || marker === 0xc2) {
        if (offset + 9 >= bytes.length) return null
        const height = bytes.readUInt16BE(offset + 5)
        const width = bytes.readUInt16BE(offset + 7)
        return { width, height }
      }
      if (marker === 0xd9 || marker === 0xda) break
      if (offset + 4 >= bytes.length) return null
      const length = bytes.readUInt16BE(offset + 2)
      offset += 2 + length
    }
    return null
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR chunk at offset 16 for width/height (Big Endian)
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const width = bytes.readUInt32BE(16)
    const height = bytes.readUInt32BE(20)
    return { width, height }
  }

  // GIF: GIF87a or GIF89a, width/height at offset 6, 8 (Little Endian)
  if (bytes.length >= 10 && (bytes.toString("ascii", 0, 6) === "GIF87a" || bytes.toString("ascii", 0, 6) === "GIF89a")) {
    const width = bytes.readUInt16LE(6)
    const height = bytes.readUInt16LE(8)
    return { width, height }
  }

  // BMP: BM, width/height at offset 18, 22 (Little Endian 32-bit int)
  if (bytes.length >= 26 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    const width = bytes.readInt32LE(18)
    const height = Math.abs(bytes.readInt32LE(22))
    return { width, height }
  }

  // WebP: RIFF ... WEBP
  if (bytes.length >= 30 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    const chunk = bytes.toString("ascii", 12, 16)
    if (chunk === "VP8 ") {
      if (bytes.length < 30) return null
      return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff }
    }
    if (chunk === "VP8L") {
      if (bytes.length < 25) return null
      const bits = bytes.readUInt32LE(21)
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
    }
    if (chunk === "VP8X") {
      if (bytes.length < 30) return null
      const width = (bytes.readUIntLE(24, 3) & 0xffffff) + 1
      const height = (bytes.readUIntLE(27, 3) & 0xffffff) + 1
      return { width, height }
    }
  }

  return null
}

export async function extractApplicantOcrResult(
  input: { documents: ApplicantOcrInputDocument[] },
  source: JobSource = "staff",
): Promise<ApplicantOcrResult> {
  if (input.documents.length === 0) throw new ApplicantOcrError("กรุณาแนบเอกสารอย่างน้อย 1 รายการก่อนอ่านข้อมูล")
  if (input.documents.length > 9) throw new ApplicantOcrError("อ่านเอกสารได้ไม่เกิน 9 รายการต่อครั้ง")

  try {
    // รอคิวด้วย File เดิม เริ่มอ่านเป็น Buffer เมื่อได้ช่องทำงานแล้ว
    return await ocrLimiter.run(() => runOcrJob(input.documents), source)
  } catch (error) {
    // คิวถูกแชร์ข้าม bundle จึงตรวจชื่อ error ที่คิวคืนมาได้โดยไม่อาศัย constructor เดียวกัน
    if (error instanceof Error && error.name === "JobLimiterBusyError") throw new ApplicantOcrError(OCR_BUSY_MESSAGE)
    throw error
  }
}

async function validateDocuments(inputDocuments: ApplicantOcrInputDocument[], signal: AbortSignal) {
  const documents: ValidatedDocument[] = []
  for (const [index, document] of inputDocuments.entries()) {
    signal.throwIfAborted()
    const inspected = await inspectApplicantDocument(document.file)
    if (!inspected.ok) throw new ApplicantOcrError(`ไฟล์${document.label}: ${inspected.error}`)
    if (inspected.format === "docx") {
      throw new ApplicantOcrError(`ไฟล์${document.label}: ไม่รับไฟล์ DOCX กรุณาใช้ไฟล์ PDF หรือรูปภาพ`)
    }
    if (!document.allowPdf && inspected.format === "pdf") {
      throw new ApplicantOcrError(`ไฟล์${document.label}: ช่องนี้รับเฉพาะไฟล์รูป`)
    }

    if (inspected.format !== "pdf") {
      const dims = await readImageDimensions(inspected.bytes)
      if (!dims || dims.width * dims.height > MAX_IMAGE_PIXELS) {
        throw new ApplicantOcrError(`ไฟล์${document.label}: ขนาดรูปภาพใหญ่เกินกำหนดหรืออ่านขนาดไม่ได้`)
      }
    }

    documents.push({
      label: document.label,
      filename: `document-${index + 1}`,
      isIdCardSlot: Boolean(document.isIdCard || document.kind === "ID_CARD"),
      isPhotoSlot: document.kind === "PHOTO",
      kind: document.kind,
      bytes: inspected.bytes,
      format: inspected.format,
    })
  }

  return documents
}

async function runOcrJob(inputDocuments: ApplicantOcrInputDocument[]): Promise<ApplicantOcrResult> {
  const controller = new AbortController()
  const budget = { pagesLeft: MAX_OCR_PAGES_PER_JOB, signal: controller.signal }
  const timeout = setTimeout(() => controller.abort(new ApplicantOcrError(OCR_TIMEOUT_MESSAGE)), OCR_JOB_TIME_BUDGET_MS)
  let workingDirectory: string | undefined
  try {
    const documents = await validateDocuments(inputDocuments, budget.signal)
    budget.signal.throwIfAborted()
    workingDirectory = await mkdtemp(path.join(tmpdir(), "hr-applicant-ocr-"))
    const extractedDocuments: ApplicantOcrResult["documents"] = []
    const parsedDocuments: ApplicantOcrDocumentText[] = []
    for (const document of documents) {
      const text = await extractDocumentText(document, workingDirectory, budget)
      extractedDocuments.push({ label: document.label, text })
      parsedDocuments.push({
        label: document.label,
        text,
        isIdCard: document.isIdCardSlot,
        kind: document.kind,
      })
    }
    budget.signal.throwIfAborted()
    checkTextLength(extractedDocuments.map((document) => `${document.label}\n${document.text}`).join("\n\n"))
    return {
      fields: parseApplicantOcrDocuments(parsedDocuments),
      documents: extractedDocuments,
    }
  } finally {
    clearTimeout(timeout)
    if (workingDirectory) await rm(workingDirectory, { recursive: true, force: true })
  }
}

async function extractDocumentText(document: ValidatedDocument, workingDirectory: string, budget: OcrJobBudget) {
  budget.signal.throwIfAborted()
  const filePath = path.join(/* turbopackIgnore: true */ workingDirectory, `${document.filename}.${document.format}`)
  await writeFile(filePath, document.bytes)

  if (document.format === "pdf") {
    const pdfToTextCommand = await resolvePopplerCommand(process.env.PDFTOTEXT_CMD, "pdftotext.exe")
    const text = await runCommand(
      pdfToTextCommand,
      ["-layout", filePath, "-"],
      {
        timeoutMessage: "อ่าน PDF ใช้เวลานานเกินไป กรุณาลองไฟล์ที่มีขนาดเล็กลง",
        missingCommandMessage: "ไม่พบเครื่องมือ Poppler สำหรับอ่าน PDF บนเซิร์ฟเวอร์",
        failureMessage: "อ่าน PDF ไม่สำเร็จ กรุณาตรวจสอบว่าไฟล์ไม่เสียหายหรือมีรหัสผ่าน",
      },
      budget.signal,
    )
    if (text.replace(/\s/g, "").length >= 30) return checkTextLength(text)
    return extractScannedPdfText(filePath, workingDirectory, document.filename, document.isIdCardSlot, budget)
  }

  // ทำรอบอ่านซ้ำเฉพาะไฟล์รูปภาพในช่องบัตรประชาชนหรือช่องรูปถ่ายเท่านั้น
  takeOcrPages(budget, 1)
  const allowRetryPass = document.isIdCardSlot || document.isPhotoSlot
  return recognizeImage(filePath, {
    isIdCardSlot: document.isIdCardSlot,
    allowRetryPass,
    budget,
  })
}

async function extractScannedPdfText(
  filePath: string,
  workingDirectory: string,
  filename: string,
  isIdCardSlot: boolean,
  budget: OcrJobBudget,
) {
  const prefix = path.join(workingDirectory, `${filename}-page`)
  const pdfToPpmCommand = await resolvePopplerCommand(process.env.PDFTOPPM_CMD, "pdftoppm.exe")
  await runCommand(
    pdfToPpmCommand,
    ["-f", "1", "-l", String(MAX_PDF_PAGES + 1), "-scale-to", isIdCardSlot ? "3500" : "2400", "-png", filePath, prefix],
    {
      timeoutMessage: "แปลง PDF ใช้เวลานานเกินไป กรุณาลองไฟล์ที่มีขนาดเล็กลง",
      missingCommandMessage: "ไม่พบเครื่องมือ Poppler สำหรับแปลง PDF บนเซิร์ฟเวอร์",
      failureMessage: "แปลง PDF ไม่สำเร็จ กรุณาตรวจสอบว่าไฟล์ไม่เสียหายหรือมีรหัสผ่าน",
    },
    budget.signal,
  )

  const pages = (await readdir(workingDirectory))
    .filter((name) => name.startsWith(`${filename}-page-`) && name.endsWith(".png"))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
  if (pages.length === 0) throw new ApplicantOcrError("ไม่พบหน้าเอกสารใน PDF")
  if (pages.length > MAX_PDF_PAGES) {
    throw new ApplicantOcrError(`อ่าน PDF ได้ไม่เกิน ${MAX_PDF_PAGES} หน้า กรุณาแบ่งไฟล์แล้วลองใหม่`)
  }

  // ไม่ทำรอบอ่านซ้ำกับ PDF ทุกหน้า เพื่อลดภาระ CPU
  takeOcrPages(budget, pages.length)
  const results: string[] = []
  for (const page of pages) {
    results.push(
      await recognizeImage(path.join(workingDirectory, page), {
        isIdCardSlot: false,
        allowRetryPass: false,
        budget,
      }),
    )
    if (results.join("\n").length > MAX_TEXT_CHARACTERS) {
      throw new ApplicantOcrError("ข้อความใน PDF ยาวเกินกำหนด กรุณาใช้ไฟล์ที่สั้นลง")
    }
  }
  return results.join("\n")
}

async function resolvePopplerCommand(configuredCommand: string | undefined, executable: "pdftotext.exe" | "pdftoppm.exe") {
  const configured = configuredCommand?.trim()
  if (configured) return configured

  const commandName = process.platform === "win32" ? executable : executable.replace(/\.exe$/i, "")
  const localAppData = process.env.LOCALAPPDATA
  if (process.platform !== "win32" || !localAppData) return commandName

  const packageRoot = path.join(
    localAppData,
    "Microsoft",
    "WinGet",
    "Packages",
    "oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe",
  )

  let installs
  try {
    installs = await readdir(packageRoot, { withFileTypes: true })
  } catch (error) {
    if (isMissingFile(error)) return commandName
    throw error
  }

  const versions = installs
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("poppler-"))
    .sort((left, right) => right.name.localeCompare(left.name, undefined, { numeric: true }))

  for (const version of versions) {
    const commandPath = path.join(packageRoot, version.name, "Library", "bin", executable)
    try {
      await access(commandPath)
      return commandPath
    } catch (error) {
      if (!isMissingFile(error)) throw error
    }
  }

  return commandName
}

function isMissingFile(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT"
}

async function recognizeImage(
  imagePath: string,
  options: { isIdCardSlot: boolean; allowRetryPass: boolean; budget: OcrJobBudget },
) {
  const tessdataDir = await resolveTessdataDir()
  const command = process.env.TESSERACT_CMD?.trim() || defaultTesseractCommand()
  const recognizeWithMode = (pageSegmentationMode: "6" | "11") =>
    runCommand(
      command,
      [
        imagePath,
        "stdout",
        ...(tessdataDir ? ["--tessdata-dir", tessdataDir] : []),
        "-l",
        "tha+eng",
        "--psm",
        pageSegmentationMode,
        "-c",
        "preserve_interword_spaces=1",
      ],
      {
        timeoutMessage: "อ่านรูปใช้เวลานานเกินไป กรุณาลองรูปที่ชัดหรือขนาดเล็กลง",
        missingCommandMessage: "ไม่พบ Tesseract บนเซิร์ฟเวอร์ กรุณาติดตั้ง Tesseract และชุดภาษาไทย/อังกฤษ",
        failureMessage: "อ่านรูปไม่สำเร็จ กรุณาตรวจสอบว่าติดตั้งชุดภาษาไทยและอังกฤษของ Tesseract แล้ว",
      },
      options.budget.signal,
      { ...process.env, OMP_THREAD_LIMIT: TESSERACT_THREAD_LIMIT },
    )

  const blockText = await recognizeWithMode("6")
  if (!options.allowRetryPass) return checkTextLength(blockText)

  const shouldRetry = options.isIdCardSlot
    ? !blockText.trim() || looksLikeIdCardDocument(blockText, { isIdCardSlot: true })
    : looksLikeIdCardDocument(blockText)
  if (!shouldRetry) return checkTextLength(blockText)

  const sparseText = await recognizeWithMode("11")
  return checkTextLength(scoreIdCardText(sparseText) > scoreIdCardText(blockText) ? sparseText : blockText)
}

async function resolveTessdataDir() {
  const configured = process.env.TESSDATA_DIR?.trim()
  if (configured) {
    if (await hasThaiAndEnglishData(configured)) return configured
    throw new ApplicantOcrError("ไม่พบไฟล์ชุดภาษาไทยและอังกฤษใน TESSDATA_DIR ที่กำหนด")
  }

  if (process.platform === "win32" && process.env.LOCALAPPDATA) {
    const projectTessdataDir = path.join(process.env.LOCALAPPDATA, "hrProgram", "ocr", "tessdata")
    if (await hasThaiAndEnglishData(projectTessdataDir)) return projectTessdataDir
  }
  return undefined
}

async function hasThaiAndEnglishData(directory: string) {
  try {
    await Promise.all([
      access(path.join(directory, "tha.traineddata")),
      access(path.join(directory, "eng.traineddata")),
    ])
    return true
  } catch (error) {
    if (isMissingFile(error)) return false
    throw error
  }
}

function scoreIdCardText(text: string) {
  const recognizedFieldCount = Object.values(parseApplicantOcrTexts(text, "")).filter(
    (value) => typeof value === "string" && value.trim(),
  ).length
  const thaiCharacterCount = (text.match(/[ก-๙]/gu) ?? []).length
  return recognizedFieldCount * 20 + Math.min(thaiCharacterCount, 100)
}

function runCommand(
  command: string,
  args: string[],
  messages: {
    timeoutMessage: string
    missingCommandMessage: string
    failureMessage: string
  },
  signal: AbortSignal,
  env?: NodeJS.ProcessEnv,
) {
  signal.throwIfAborted()
  return new Promise<string>((resolve, reject) => {
    const child = execFile(
      command,
      args,
      {
        encoding: "utf8",
        timeout: COMMAND_TIMEOUT_MS,
        killSignal: "SIGKILL",
        signal,
        maxBuffer: COMMAND_OUTPUT_LIMIT,
        windowsHide: true,
        env,
      },
      (error, stdout) => {
        if (signal.aborted) return
        if (!error) {
          resolve(stdout)
          return
        }
        if ("code" in error && error.code === "ENOENT") {
          reject(new ApplicantOcrError(messages.missingCommandMessage))
          return
        }
        if ("killed" in error && error.killed) {
          reject(new ApplicantOcrError(messages.timeoutMessage))
          return
        }
        reject(new ApplicantOcrError(messages.failureMessage))
      },
    )
    // execFile อาจแจ้ง abort ก่อน child process ปิด รอให้ปิดก่อนลบไฟล์และคืนช่องคิว
    child.once("close", () => {
      if (signal.aborted) reject(signal.reason)
    })
  })
}

function checkTextLength(text: string) {
  if (text.length > MAX_TEXT_CHARACTERS) {
    throw new ApplicantOcrError("ข้อความในเอกสารยาวเกินกำหนด กรุณาใช้ไฟล์ที่สั้นลง")
  }
  return text
}

function defaultTesseractCommand() {
  return process.platform === "win32" ? "C:\\Program Files\\Tesseract-OCR\\tesseract.exe" : "tesseract"
}