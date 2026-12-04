import "server-only"
import { execFile } from "node:child_process"
import { access, mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { tmpdir } from "node:os"
import mammoth from "mammoth"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { inspectApplicantDocument, type ApplicantDocumentFormat } from "@/lib/storage"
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
const MAX_IMAGE_PIXELS = 16_777_216 // 4096 x 4096
const MAX_DOCX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024 // 20 MB

// ดึงขนาดความกว้าง x สูง ของภาพจาก Header ของ JPEG/PNG/WebP/GIF/BMP เบื้องต้นเพื่อป้องกันรูปความละเอียดสูงเกินไป
function readImageDimensions(bytes: Buffer, format: ApplicantDocumentFormat): { width: number; height: number } | null {
  try {
    if (format === "jpg") {
      let offset = 2
      while (offset < bytes.length) {
        if (bytes[offset] !== 0xff) return null
        const marker = bytes[offset + 1]
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2 || marker === 0xc3) {
          const height = bytes.readUInt16BE(offset + 5)
          const width = bytes.readUInt16BE(offset + 7)
          return { width, height }
        }
        offset += 2 + bytes.readUInt16BE(offset + 2)
      }
    } else if (format === "png" && bytes.length >= 24) {
      const width = bytes.readUInt32BE(16)
      const height = bytes.readUInt32BE(20)
      return { width, height }
    } else if (format === "webp" && bytes.length >= 30) {
      if (bytes.toString("ascii", 12, 16) === "VP8X") {
        const width = bytes.readUIntLE(24, 3) + 1
        const height = bytes.readUIntLE(27, 3) + 1
        return { width, height }
      }
    } else if (format === "gif" && bytes.length >= 10) {
      const width = bytes.readUInt16LE(6)
      const height = bytes.readUInt16LE(8)
      return { width, height }
    } else if (format === "bmp" && bytes.length >= 26) {
      const width = bytes.readInt32LE(18)
      const height = Math.abs(bytes.readInt32LE(22))
      return { width, height }
    }
  } catch {
    // ignore inspection errors
  }
  return null
}

// ตรวจสอบขนาด uncompressed ของ ZIP archive (เช่น DOCX) ป้องกัน Zip Bomb
function verifyDocxUncompressedSize(bytes: Buffer) {
  let offset = 0
  let totalUncompressed = 0
  while (offset < bytes.length - 30) {
    if (bytes.readUInt32LE(offset) !== 0x04034b50) break
    const uncompressedSize = bytes.readUInt32LE(offset + 22)
    const compressedSize = bytes.readUInt32LE(offset + 18)
    const fileNameLength = bytes.readUInt16LE(offset + 26)
    const extraFieldLength = bytes.readUInt16LE(offset + 28)

    totalUncompressed += uncompressedSize
    if (totalUncompressed > MAX_DOCX_UNCOMPRESSED_BYTES) {
      throw new ApplicantOcrError("ไฟล์ Word (DOCX) มีขนาดภายในใหญ่เกินกำหนด (Zip Bomb protection)")
    }

    offset += 30 + fileNameLength + extraFieldLength + compressedSize
  }
}


// เก็บตัวนับไว้ที่ globalThis เพื่อให้ทุก route/bundle ใน process เดียวกันใช้ตัวจำกัดชุดเดียวกัน
const globalForOcr = globalThis as typeof globalThis & {
  __applicantOcrQueue?: { active: number; waiting: Array<() => void> }
}
const ocrQueue = (globalForOcr.__applicantOcrQueue ??= { active: 0, waiting: [] })

function acquireOcrSlot(): Promise<void> {
  if (ocrQueue.active < MAX_CONCURRENT_OCR_JOBS) {
    ocrQueue.active += 1
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => {
    ocrQueue.waiting.push(() => {
      ocrQueue.active += 1
      resolve()
    })
  })
}

function releaseOcrSlot() {
  ocrQueue.active = Math.max(0, ocrQueue.active - 1)
  const next = ocrQueue.waiting.shift()
  if (next) next()
}

async function withOcrConcurrencyLimit<T>(task: () => Promise<T>): Promise<T> {
  await acquireOcrSlot()
  try {
    return await task()
  } finally {
    releaseOcrSlot()
  }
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
    if (inspected.format !== "pdf" && inspected.format !== "docx") {
      const dims = readImageDimensions(inspected.bytes, inspected.format)
      if (dims && dims.width * dims.height > MAX_IMAGE_PIXELS) {
        throw new ApplicantOcrError(`ไฟล์${document.label}: รูปภาพมีความละเอียดสูงเกินไป (เกิน 4096×4096 พิกเซล)`)
      }
    }
    if (inspected.format === "docx") {
      verifyDocxUncompressedSize(inspected.bytes)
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

  return withOcrConcurrencyLimit(async () => {
    const workingDirectory = await mkdtemp(path.join(tmpdir(), "hr-applicant-ocr-"))
    try {
      const extractedDocuments: ApplicantOcrResult["documents"] = []
      const parsedDocuments: ApplicantOcrDocumentText[] = []
      for (const document of documents) {
        const text = await extractDocumentText(document, workingDirectory)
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
  })
}

async function extractDocumentText(document: ValidatedDocument, workingDirectory: string) {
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
    )
    if (text.replace(/\s/g, "").length >= 30) return checkTextLength(text)
    return extractScannedPdfText(filePath, workingDirectory, document.filename, document.isIdCardSlot)
  }

  // ทำรอบอ่านซ้ำเฉพาะไฟล์รูปภาพในช่องบัตรประชาชนหรือช่องรูปถ่ายเท่านั้น
  const allowRetryPass = document.isIdCardSlot || document.isPhotoSlot
  return recognizeImage(filePath, {
    isIdCardSlot: document.isIdCardSlot,
    allowRetryPass,
  })
}

async function extractScannedPdfText(
  filePath: string,
  workingDirectory: string,
  filename: string,
  isIdCardSlot: boolean,
) {
  const prefix = path.join(workingDirectory, `${filename}-page`)
  const pdfToPpmCommand = await resolvePopplerCommand(process.env.PDFTOPPM_CMD, "pdftoppm.exe")
  let dpi = isIdCardSlot ? "300" : "200"
  await runCommand(
    pdfToPpmCommand,
    ["-f", "1", "-l", String(MAX_PDF_PAGES + 1), "-r", dpi, "-png", filePath, prefix],
    {
      timeoutMessage: "แปลง PDF ใช้เวลานานเกินไป กรุณาลองไฟล์ที่มีขนาดเล็กลง",
      missingCommandMessage: "ไม่พบเครื่องมือ Poppler สำหรับแปลง PDF บนเซิร์ฟเวอร์",
      failureMessage: "แปลง PDF ไม่สำเร็จ กรุณาตรวจสอบว่าไฟล์ไม่เสียหายหรือมีรหัสผ่าน",
    },
  )

  let pages = (await readdir(workingDirectory))
    .filter((name) => name.startsWith(`${filename}-page-`) && name.endsWith(".png"))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))

  if (pages.length > 0) {
    const firstPageBuf = await import("node:fs/promises").then((fs) => fs.readFile(path.join(workingDirectory, pages[0])))
    const dims = readImageDimensions(firstPageBuf, "png")
    if (dims && (dims.width > 4096 || dims.height > 4096)) {
      for (const p of pages) {
        await rm(path.join(workingDirectory, p), { force: true }).catch(() => {})
      }
      dpi = "150"
      await runCommand(
        pdfToPpmCommand,
        ["-f", "1", "-l", String(MAX_PDF_PAGES + 1), "-r", dpi, "-png", filePath, prefix],
        {
          timeoutMessage: "แปลง PDF ใช้เวลานานเกินไป กรุณาลองไฟล์ที่มีขนาดเล็กลง",
          missingCommandMessage: "ไม่พบเครื่องมือ Poppler สำหรับแปลง PDF บนเซิร์ฟเวอร์",
          failureMessage: "แปลง PDF ไม่สำเร็จ กรุณาตรวจสอบว่าไฟล์ไม่เสียหายหรือมีรหัสผ่าน",
        },
      )
      pages = (await readdir(workingDirectory))
        .filter((name) => name.startsWith(`${filename}-page-`) && name.endsWith(".png"))
        .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
    }
  }

  if (pages.length === 0) throw new ApplicantOcrError("ไม่พบหน้าเอกสารใน PDF")
  if (pages.length > MAX_PDF_PAGES) {
    throw new ApplicantOcrError(`อ่าน PDF ได้ไม่เกิน ${MAX_PDF_PAGES} หน้า กรุณาแบ่งไฟล์แล้วลองใหม่`)
  }

  // ไม่ทำรอบอ่านซ้ำกับ PDF ทุกหน้า เพื่อลดภาระ CPU
  const results: string[] = []
  for (const page of pages) {
    results.push(
      await recognizeImage(path.join(workingDirectory, page), {
        isIdCardSlot: false,
        allowRetryPass: false,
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
  options: { isIdCardSlot: boolean; allowRetryPass: boolean },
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
) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      command,
      args,
      { encoding: "utf8", timeout: COMMAND_TIMEOUT_MS, maxBuffer: COMMAND_OUTPUT_LIMIT, windowsHide: true },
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