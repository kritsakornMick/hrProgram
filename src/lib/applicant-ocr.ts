import "server-only"
import { execFile } from "node:child_process"
import { access, mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { tmpdir } from "node:os"
import mammoth from "mammoth"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { inspectApplicantDocument, type ApplicantDocumentFormat } from "@/lib/storage"
import { createJobLimiter, JobLimiterBusyError, type JobLimiter } from "@/lib/job-limiter"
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

// เก็บตัวนับไว้ที่ globalThis เพื่อให้ทุก route/bundle ใน process เดียวกันใช้ตัวจำกัดชุดเดียวกัน
// (ค่าคงที่ของคิวเปลี่ยนแล้วต้องรีสตาร์ต server เพราะตัวจำกัดถูกสร้างครั้งเดียวต่อ process)
// - รอคิวได้ไม่เกิน 4 งาน และรอได้ไม่เกิน 60 วินาที เกินนั้นตอบว่าระบบไม่ว่าง แทนการค้างกิน RAM
// - แต่ละงานอ่านได้ไม่เกิน 20 หน้า (รูปละ 1 หน้า + หน้า PDF ที่ต้อง OCR) และใช้เวลาไม่เกิน 2 นาที
//   ช่องคิวจึงถูกถือไว้ไม่นานเกินไป ผู้สมัครและ HR ที่รอต่อจะได้คิวในเวลาที่คาดได้
const MAX_WAITING_OCR_JOBS = 4
const OCR_QUEUE_WAIT_MS = 60_000
const MAX_OCR_PAGES_PER_JOB = 20
const OCR_JOB_TIME_BUDGET_MS = 120_000
const OCR_BUSY_MESSAGE = "ขณะนี้ระบบกำลังอ่านเอกสารจำนวนมาก กรุณารอสักครู่แล้วลองใหม่ หรือกรอกข้อมูลเองได้เลย"

// Tesseract ใช้ทุก core ของเครื่องต่อ 1 process ถ้าไม่จำกัด บน server ที่ใช้ร่วมกับระบบอื่นจะกิน CPU เต็ม
// จำกัดเหลือ 1 thread ต่อ process (อ่านพร้อมกันสูงสุด = MAX_CONCURRENT_OCR_JOBS core)
const TESSERACT_THREAD_LIMIT = "1"

const globalForOcr = globalThis as typeof globalThis & {
  __applicantOcrLimiter?: JobLimiter
}
const ocrLimiter = (globalForOcr.__applicantOcrLimiter ??= createJobLimiter({
  maxActive: MAX_CONCURRENT_OCR_JOBS,
  maxWaiting: MAX_WAITING_OCR_JOBS,
  maxWaitMs: OCR_QUEUE_WAIT_MS,
}))

/** โควตาของงาน OCR 1 ครั้ง: จำนวนหน้าที่ยังอ่านได้ และเวลาที่ต้องเสร็จ */
type OcrJobBudget = { pagesLeft: number; deadline: number }

function createOcrJobBudget(): OcrJobBudget {
  return { pagesLeft: MAX_OCR_PAGES_PER_JOB, deadline: Date.now() + OCR_JOB_TIME_BUDGET_MS }
}

function takeOcrPages(budget: OcrJobBudget, count: number) {
  if (count > budget.pagesLeft) {
    throw new ApplicantOcrError(
      `อ่านเอกสารได้ไม่เกิน ${MAX_OCR_PAGES_PER_JOB} หน้าต่อครั้ง กรุณาลดจำนวนไฟล์หรือจำนวนหน้า PDF แล้วลองใหม่`,
    )
  }
  budget.pagesLeft -= count
}

/** เวลาที่เหลือของงานนี้ (ms) ถ้าหมดแล้วหยุดทันที */
function remainingOcrTime(budget: OcrJobBudget) {
  const remaining = budget.deadline - Date.now()
  if (remaining <= 0) {
    throw new ApplicantOcrError("อ่านเอกสารใช้เวลานานเกินไป กรุณาแนบไฟล์ให้น้อยลงหรือใช้ไฟล์ที่ชัดขึ้นแล้วลองใหม่")
  }
  return remaining
}

/** เวลาสูงสุดของคำสั่งถัดไป: ไม่เกิน COMMAND_TIMEOUT_MS และไม่เกินเวลาที่งานนี้เหลือ */
function commandTimeout(budget: OcrJobBudget) {
  return Math.min(COMMAND_TIMEOUT_MS, remainingOcrTime(budget))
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
  format: ApplicantDocumentFormat
}

export async function extractApplicantOcrResult(input: { documents: ApplicantOcrInputDocument[] }): Promise<ApplicantOcrResult> {
  if (input.documents.length === 0) throw new ApplicantOcrError("กรุณาแนบเอกสารอย่างน้อย 1 รายการก่อนอ่านข้อมูล")
  if (input.documents.length > 9) throw new ApplicantOcrError("อ่านเอกสารได้ไม่เกิน 9 รายการต่อครั้ง")

  const documents: ValidatedDocument[] = []
  for (const [index, document] of input.documents.entries()) {
    const inspected = await inspectApplicantDocument(document.file)
    if (!inspected.ok) throw new ApplicantOcrError(`ไฟล์${document.label}: ${inspected.error}`)
    if (!document.allowPdf && (inspected.format === "pdf" || inspected.format === "docx")) {
      throw new ApplicantOcrError(`ไฟล์${document.label}: ช่องนี้รับเฉพาะไฟล์รูป`)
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

  try {
    return await ocrLimiter.run(() => extractValidatedDocuments(documents))
  } catch (error) {
    if (error instanceof JobLimiterBusyError) throw new ApplicantOcrError(OCR_BUSY_MESSAGE)
    throw error
  }
}

async function extractValidatedDocuments(documents: ValidatedDocument[]): Promise<ApplicantOcrResult> {
  // นับเวลาเมื่อได้คิวแล้ว (เวลาที่รอคิวไม่นับ)
  const budget = createOcrJobBudget()
  const workingDirectory = await mkdtemp(path.join(tmpdir(), "hr-applicant-ocr-"))
  try {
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
    checkTextLength(extractedDocuments.map((document) => `${document.label}\n${document.text}`).join("\n\n"))
    return {
      fields: parseApplicantOcrDocuments(parsedDocuments),
      documents: extractedDocuments,
    }
  } finally {
    await rm(workingDirectory, { recursive: true, force: true })
  }
}

async function extractDocumentText(document: ValidatedDocument, workingDirectory: string, budget: OcrJobBudget) {
  const filePath = path.join(/* turbopackIgnore: true */ workingDirectory, `${document.filename}.${document.format}`)
  await writeFile(filePath, document.bytes)

  if (document.format === "docx") {
    const result = await mammoth.extractRawText({ buffer: document.bytes })
    if (result.messages.some((message) => message.type === "error")) {
      throw new ApplicantOcrError("อ่านไฟล์ DOCX ไม่สำเร็จ กรุณาตรวจสอบไฟล์แล้วลองใหม่")
    }
    return checkTextLength(result.value)
  }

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
      { timeoutMs: commandTimeout(budget) },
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
    ["-f", "1", "-l", String(MAX_PDF_PAGES + 1), "-r", isIdCardSlot ? "300" : "200", "-png", filePath, prefix],
    {
      timeoutMessage: "แปลง PDF ใช้เวลานานเกินไป กรุณาลองไฟล์ที่มีขนาดเล็กลง",
      missingCommandMessage: "ไม่พบเครื่องมือ Poppler สำหรับแปลง PDF บนเซิร์ฟเวอร์",
      failureMessage: "แปลง PDF ไม่สำเร็จ กรุณาตรวจสอบว่าไฟล์ไม่เสียหายหรือมีรหัสผ่าน",
    },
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
      {
        timeoutMs: commandTimeout(options.budget),
        env: { ...process.env, OMP_THREAD_LIMIT: TESSERACT_THREAD_LIMIT },
      },
    )

  const blockText = await recognizeWithMode("6")
  if (!options.allowRetryPass) return checkTextLength(blockText)

  // ทำรอบอ่านซ้ำเฉพาะเมื่ออยู่ในช่องบัตร/รูปถ่าย และเข้าข่ายว่าเป็นบัตรประชาชนจริง
  // - ช่องบัตร: อ่านซ้ำ เว้นแต่ข้อความเป็นเอกสารอื่นชัดเจน (เช่น ทะเบียนบ้านที่แนบผิดช่อง) หรืออ่านรอบแรกไม่ได้เลย
  // - ช่องรูปถ่าย: อ่านซ้ำเมื่อมีหัวบัตรชัดเจนเท่านั้น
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
  options: { timeoutMs?: number; env?: NodeJS.ProcessEnv } = {},
) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      command,
      args,
      {
        encoding: "utf8",
        timeout: options.timeoutMs ?? COMMAND_TIMEOUT_MS,
        maxBuffer: COMMAND_OUTPUT_LIMIT,
        windowsHide: true,
        env: options.env,
      },
      (error, stdout) => {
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