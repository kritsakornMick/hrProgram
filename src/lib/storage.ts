import "server-only"
import { randomUUID } from "node:crypto"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { compressPdf } from "./compress-document"
import { areValidUploadPathSegments } from "./upload-path"
import { MAX_ATTACHMENT_BYTES, MAX_IMAGE_BYTES, MAX_TOR_FILE_BYTES, TOR_TYPE_ERROR } from "./upload-rules"

/*
 * ที่เก็บไฟล์อัปโหลด (รูปพนักงาน ลายเซ็น และไฟล์แนบอื่นๆ ในอนาคต)
 * - ตัวไฟล์อยู่บน disk ใต้ UPLOAD_DIR (เครื่องพัฒนาไม่ตั้ง = ./storage/uploads ซึ่งอยู่ใน .gitignore)
 * - production ต้องตั้ง UPLOAD_DIR เป็น absolute path ไปยังพื้นที่ถาวร และ backup พร้อมฐานข้อมูล
 *   ไม่ตั้งหรือตั้งผิด ระบบจะ throw ตั้งแต่เริ่มทำงาน (ตรวจใน src/instrumentation.ts)
 * - ในฐานข้อมูลเก็บแค่ path แบบสัมพัทธ์ เช่น "staff/12/3f9a….jpg"
 * - ห้ามวางไฟล์ใน public/ (ใครมีลิงก์ก็เปิดได้) ให้เปิดผ่าน route /files/... ที่เช็คการล็อกอินเท่านั้น
 * - ถ้าวันหลังย้ายไปเก็บบน object storage (S3/R2) แก้แค่ไฟล์นี้ไฟล์เดียว
 */

/** โฟลเดอร์หลักของไฟล์อัปโหลด (throw ถ้าเป็น production แล้วไม่ได้ตั้ง UPLOAD_DIR หรือไม่ใช่ absolute path) */
export function getUploadRoot(): string {
  const configuredDir = process.env.UPLOAD_DIR?.trim()
  const isProduction = process.env.NODE_ENV === "production"

  if (configuredDir) {
    if (isProduction && !path.isAbsolute(configuredDir)) {
      throw new Error("UPLOAD_DIR must be an absolute path in production")
    }
    return path.resolve(/*turbopackIgnore: true*/ configuredDir)
  }
  if (isProduction) throw new Error("UPLOAD_DIR is required in production")
  // turbopackIgnore: path นี้รู้ตอนรันเท่านั้น ไม่ให้ build ตามไฟล์ทั้งโปรเจกต์เข้าไปใน .next/standalone
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), "storage", "uploads")
}

/** ชนิดรูปที่รับ (ให้ตรงกับ IMAGE_MIME_TYPES ใน upload-rules.ts) ตรวจจาก byte แรกของไฟล์จริง ไม่เชื่อนามสกุลหรือ type ที่ browser ส่งมา */
const IMAGE_TYPES = [
  { ext: "jpg", mime: "image/jpeg", matches: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    ext: "png",
    mime: "image/png",
    matches: (b: Uint8Array) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v),
  },
  {
    ext: "webp",
    mime: "image/webp",
    matches: (b: Uint8Array) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP",
  },
  {
    ext: "gif",
    mime: "image/gif",
    matches: (b: Uint8Array) => ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a",
  },
  { ext: "bmp", mime: "image/bmp", matches: (b: Uint8Array) => ascii(b, 0, 2) === "BM" },
] as const

/** PDF (สแกนเอกสาร) ไฟล์ต้องขึ้นต้นด้วย "%PDF-" */
const PDF_TYPE = { ext: "pdf", mime: "application/pdf", matches: (b: Uint8Array) => ascii(b, 0, 5) === "%PDF-" } as const

/** DOCX เป็น ZIP archive */
const DOCX_TYPE = {
  ext: "docx",
  mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  matches: (b: Uint8Array) => ascii(b, 0, 4) === "PK\x03\x04",
} as const

/** DOCX ที่เป็นเอกสาร Word จริง (ชื่อไฟล์ข้างใน ZIP ไม่ถูกบีบอัด จึงหาได้ตรงๆ) ไม่รับ ZIP หรือ Excel ที่เปลี่ยนนามสกุล */
const WORD_TYPE = {
  ...DOCX_TYPE,
  matches: (b: Uint8Array) => DOCX_TYPE.matches(b) && Buffer.from(b.buffer, b.byteOffset, b.byteLength).includes("word/document.xml"),
} as const

const ALL_DOCUMENT_TYPES = [...IMAGE_TYPES, PDF_TYPE, DOCX_TYPE] as const
export type ApplicantDocumentFormat = (typeof ALL_DOCUMENT_TYPES)[number]["ext"]

const CONTENT_TYPES: Record<string, string> = Object.fromEntries(
  ALL_DOCUMENT_TYPES.map((t) => [t.ext, t.mime]),
)

function ascii(bytes: Uint8Array, from: number, to: number) {
  return String.fromCharCode(...bytes.subarray(from, to))
}

/** โฟลเดอร์ย่อยที่อนุญาต: ตัวพิมพ์เล็ก ตัวเลข ขีด คั่นด้วย / เช่น "staff/12" */
const FOLDER_PATTERN = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/

/**
 * แปลง path สัมพัทธ์เป็น path เต็มใต้ upload root หรือใต้โฟลเดอร์ที่ระบุใน expectedFolder
 * คืน null ถ้า path ไม่ถูกต้อง
 */
function resolveUploadPath(relativePath: string, expectedFolder?: string): string | null {
  if (!relativePath || relativePath.includes("\0") || path.isAbsolute(relativePath)) return null
  if (expectedFolder !== undefined && !areValidUploadPathSegments([expectedFolder])) return null

  const uploadRoot = getUploadRoot()
  const absolute = path.resolve(/*turbopackIgnore: true*/ uploadRoot, relativePath)
  const allowedRoot = expectedFolder === undefined ? uploadRoot : path.join(uploadRoot, expectedFolder)
  const allowedPrefix = allowedRoot.endsWith(path.sep) ? allowedRoot : allowedRoot + path.sep
  return absolute !== allowedRoot && absolute.startsWith(allowedPrefix) ? absolute : null
}

export type SaveImageResult =
  | { ok: true; path: string; mimeType: string; sizeBytes: number }
  | { ok: false; error: string }

/**
 * บันทึกรูปลง disk แล้วคืน path สัมพัทธ์ไว้เก็บในฐานข้อมูล
 * ตรวจขนาดและชนิดจากเนื้อไฟล์จริง และตั้งชื่อไฟล์ใหม่แบบสุ่ม (ไม่ใช้ชื่อเดิมของผู้ใช้)
 */
export async function saveImage(file: File, folder: string): Promise<SaveImageResult> {
  return saveFile(file, folder, IMAGE_TYPES, MAX_IMAGE_BYTES, "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF หรือ BMP")
}

/**
 * บันทึกไฟล์แนบเอกสาร (รูป, PDF หรือ DOCX ถ้า allowPdf และ allowDocx) ตรวจชนิดจากเนื้อไฟล์จริงเหมือน saveImage
 * รูปถูกย่อมาจาก browser แล้ว (src/lib/compress-image.ts) แต่ server ยังจำกัดขนาดเองเสมอ
 */
export async function saveAttachment(
  file: File,
  folder: string,
  allowPdf: boolean,
  options?: { allowDocx?: boolean },
): Promise<SaveImageResult> {
  const allowDocx = options?.allowDocx ?? true
  const types = allowPdf
    ? allowDocx
      ? [...IMAGE_TYPES, PDF_TYPE, DOCX_TYPE]
      : [...IMAGE_TYPES, PDF_TYPE]
    : allowDocx
      ? [...IMAGE_TYPES, DOCX_TYPE]
      : IMAGE_TYPES
  const typeError = allowPdf
    ? allowDocx
      ? "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF, BMP, PDF หรือ DOCX"
      : "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF, BMP หรือ PDF"
    : allowDocx
      ? "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF, BMP หรือ DOCX"
      : "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF หรือ BMP"

  return saveFile(file, folder, types, MAX_ATTACHMENT_BYTES, typeError)
}

/** บันทึกสำเนาบัตรประชาชนหรือเรซูเม่ (รูป, PDF และ DOCX เว้นแต่กำหนด allowDocx: false) */
export async function saveApplicantDocument(
  file: File,
  folder: string,
  options?: { allowDocx?: boolean },
): Promise<SaveImageResult> {
  const allowDocx = options?.allowDocx ?? true
  return saveFile(
    file,
    folder,
    allowDocx ? ALL_DOCUMENT_TYPES : [...IMAGE_TYPES, PDF_TYPE],
    MAX_ATTACHMENT_BYTES,
    allowDocx
      ? "รองรับเฉพาะไฟล์ JPG, PNG, WEBP, GIF, BMP, PDF หรือ DOCX"
      : "รองรับเฉพาะไฟล์ JPG, PNG, WEBP, GIF, BMP หรือ PDF",
  )
}

/** บันทึกไฟล์ TOR (รูป, PDF หรือ DOCX ไม่เกิน 20 MB) ย่อ PDF ก่อนเก็บ sizeBytes ที่คืนคือขนาดหลังย่อ */
export async function saveTorFile(file: File, folder: string): Promise<SaveImageResult> {
  return saveFile(file, folder, [...IMAGE_TYPES, PDF_TYPE, WORD_TYPE], MAX_TOR_FILE_BYTES, TOR_TYPE_ERROR, (bytes, ext) =>
    ext === "pdf" ? compressPdf(bytes) : Promise.resolve(bytes),
  )
}

export async function inspectApplicantDocument(
  file: File,
): Promise<
  | { ok: true; bytes: Buffer; format: ApplicantDocumentFormat }
  | { ok: false; error: string }
> {
  if (file.size === 0) return { ok: false, error: "ไฟล์ว่างเปล่า" }
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: "ไฟล์ต้องมีขนาดไม่เกิน 5 MB" }

  const bytes = Buffer.from(await file.arrayBuffer())
  const type = ALL_DOCUMENT_TYPES.find((candidate) => candidate.matches(bytes))
  if (!type) return { ok: false, error: "ชนิดไฟล์ไม่ถูกต้องหรือไฟล์เสียหาย" }
  return { ok: true, bytes, format: type.ext }
}

type FileType = { ext: string; mime: string; matches: (b: Uint8Array) => boolean }

async function saveFile(
  file: File,
  folder: string,
  types: readonly FileType[],
  maxBytes: number,
  typeError: string,
  prepare?: (bytes: Uint8Array, ext: string) => Promise<Uint8Array>,
): Promise<SaveImageResult> {
  if (!FOLDER_PATTERN.test(folder)) throw new Error(`โฟลเดอร์ไม่ถูกต้อง: ${folder}`)
  if (file.size === 0) return { ok: false, error: "ไฟล์ว่างเปล่า" }
  if (file.size > maxBytes) return { ok: false, error: `ไฟล์ต้องมีขนาดไม่เกิน ${Math.round(maxBytes / 1024 / 1024)} MB` }

  const original = new Uint8Array(await file.arrayBuffer())
  const type = types.find((t) => t.matches(original))
  if (!type) return { ok: false, error: typeError }
  const bytes = prepare ? await prepare(original, type.ext) : original

  const relativePath = `${folder}/${randomUUID()}.${type.ext}`
  const absolute = resolveUploadPath(relativePath)
  if (!absolute) throw new Error("path ไม่ถูกต้อง")

  await mkdir(path.dirname(absolute), { recursive: true })
  await writeFile(absolute, bytes)
  return { ok: true, path: relativePath, mimeType: type.mime, sizeBytes: bytes.byteLength }
}

/** ลบไฟล์ (ไม่มีไฟล์อยู่แล้ว = ไม่ error) */
export async function deleteUpload(relativePath: string | null | undefined) {
  if (!relativePath) return
  const absolute = resolveUploadPath(relativePath)
  if (absolute) await rm(absolute, { force: true })
}

/** อ่านไฟล์สำหรับส่งให้ browser (ไม่พบหรือ path ไม่ถูกต้อง = null) */
export async function readUpload(relativePath: string, expectedFolder?: string) {
  const absolute = resolveUploadPath(relativePath, expectedFolder)
  if (!absolute) return null
  const contentType = CONTENT_TYPES[path.extname(absolute).slice(1).toLowerCase()]
  if (!contentType) return null
  try {
    return { data: await readFile(/*turbopackIgnore: true*/ absolute), contentType }
  } catch {
    return null
  }
}

/** URL สำหรับแสดงไฟล์ในหน้าเว็บ (ผ่าน route ที่เช็คการล็อกอิน) */
export function uploadUrl(relativePath: string | null | undefined) {
  return relativePath ? `/files/${relativePath}` : null
}