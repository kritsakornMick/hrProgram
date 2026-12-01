import "server-only"
import { randomUUID } from "node:crypto"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { MAX_IMAGE_BYTES } from "./upload-rules"

/*
 * ที่เก็บไฟล์อัปโหลด (รูปพนักงาน ลายเซ็น และไฟล์แนบอื่นๆ ในอนาคต)
 *
 * - ตัวไฟล์อยู่บน disk ใต้ UPLOAD_DIR
 * - ในฐานข้อมูลเก็บแค่ path แบบสัมพัทธ์ เช่น "staff/12/3f9a….jpg"
 * - ห้ามวางไฟล์ใน public/ ให้เปิดผ่าน route /files/... ที่เช็คการล็อกอินเท่านั้น
 * - production ต้องตั้ง UPLOAD_DIR ไปยังพื้นที่ถาวรและสำรองข้อมูลร่วมกับฐานข้อมูล
 * - ถ้าไม่ตั้ง UPLOAD_DIR (หรือไม่ใช่ absolute path) ใน production ระบบจะ throw
 *   ตั้งแต่เริ่มทำงาน (ตรวจใน src/instrumentation.ts เรียก getUploadRoot)
 */

export function getUploadRoot(): string {
  const configuredDir = process.env.UPLOAD_DIR?.trim()

  if (configuredDir) {
    if (process.env.NODE_ENV === "production" && !path.isAbsolute(configuredDir)) {
      throw new Error("UPLOAD_DIR must be an absolute path in production")
    }
    return path.resolve(configuredDir)
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("UPLOAD_DIR is required in production")
  }

  return path.resolve(process.cwd(), "storage", "uploads")
}

/** ชนิดรูปที่รับ ตรวจจาก byte ของไฟล์จริง ไม่เชื่อนามสกุลหรือ type ที่ browser ส่งมา */
const IMAGE_TYPES = [
  {
    ext: "jpg",
    mime: "image/jpeg",
    matches: (bytes: Uint8Array) =>
      bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  {
    ext: "png",
    mime: "image/png",
    matches: (bytes: Uint8Array) =>
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
        (value, index) => bytes[index] === value,
      ),
  },
  {
    ext: "webp",
    mime: "image/webp",
    matches: (bytes: Uint8Array) =>
      ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP",
  },
] as const

const CONTENT_TYPES: Record<string, string> = Object.fromEntries(
  IMAGE_TYPES.map((type) => [type.ext, type.mime]),
)

function ascii(bytes: Uint8Array, from: number, to: number) {
  return String.fromCharCode(...bytes.subarray(from, to))
}

/** โฟลเดอร์ย่อยที่อนุญาต: ตัวพิมพ์เล็ก ตัวเลข ขีด คั่นด้วย / เช่น "staff/12" */
const FOLDER_PATTERN = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/

/**
 * แปลง path สัมพัทธ์เป็น path เต็มบน disk โดยต้องอยู่ใต้ upload root เท่านั้น
 * คืน null ถ้า path ไม่ถูกต้อง
 */
function resolveUploadPath(relativePath: string): string | null {
  if (!relativePath || relativePath.includes("\0") || path.isAbsolute(relativePath)) {
    return null
  }

  const uploadRoot = getUploadRoot()
  const absolute = path.resolve(uploadRoot, relativePath)

  return absolute.startsWith(uploadRoot + path.sep) ? absolute : null
}

export type SaveImageResult =
  | { ok: true; path: string; mimeType: string; sizeBytes: number }
  | { ok: false; error: string }

/**
 * บันทึกรูปลง disk แล้วคืน path สัมพัทธ์ไว้เก็บในฐานข้อมูล
 * ตรวจขนาดและชนิดจากเนื้อไฟล์จริง และตั้งชื่อไฟล์ใหม่แบบสุ่ม
 */
export async function saveImage(
  file: File,
  folder: string,
): Promise<SaveImageResult> {
  if (!FOLDER_PATTERN.test(folder)) {
    throw new Error(`โฟลเดอร์ไม่ถูกต้อง: ${folder}`)
  }
  if (file.size === 0) {
    return { ok: false, error: "ไฟล์รูปว่างเปล่า" }
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: "รูปต้องมีขนาดไม่เกิน 5 MB" }
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = IMAGE_TYPES.find((imageType) => imageType.matches(bytes))
  if (!type) {
    return { ok: false, error: "รองรับเฉพาะรูป JPG, PNG หรือ WEBP" }
  }

  const relativePath = `${folder}/${randomUUID()}.${type.ext}`
  const absolute = resolveUploadPath(relativePath)
  if (!absolute) {
    throw new Error("path ไม่ถูกต้อง")
  }

  await mkdir(path.dirname(absolute), { recursive: true })
  await writeFile(absolute, bytes)

  return {
    ok: true,
    path: relativePath,
    mimeType: type.mime,
    sizeBytes: bytes.byteLength,
  }
}

/** ลบไฟล์ (ไม่มีไฟล์อยู่แล้ว = ไม่ error) */
export async function deleteUpload(
  relativePath: string | null | undefined,
): Promise<void> {
  if (!relativePath) return

  const absolute = resolveUploadPath(relativePath)
  if (absolute) {
    await rm(absolute, { force: true })
  }
}

/** อ่านไฟล์สำหรับส่งให้ browser (ไม่พบหรือ path ไม่ถูกต้อง = null) */
export async function readUpload(
  relativePath: string,
): Promise<{ data: Buffer; contentType: string } | null> {
  const absolute = resolveUploadPath(relativePath)
  if (!absolute) return null

  const contentType = CONTENT_TYPES[
    path.extname(absolute).slice(1).toLowerCase()
  ]
  if (!contentType) return null

  try {
    return { data: await readFile(absolute), contentType }
  } catch {
    return null
  }
}

/** URL สำหรับแสดงไฟล์ในหน้าเว็บ (ผ่าน route ที่เช็คการล็อกอิน) */
export function uploadUrl(
  relativePath: string | null | undefined,
): string | null {
  return relativePath ? `/files/${relativePath}` : null
}