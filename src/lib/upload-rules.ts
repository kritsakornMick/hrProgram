/*
 * กติกาไฟล์ที่อัปโหลด ใช้ทั้งฝั่ง browser (เตือนก่อนส่ง) และฝั่ง server (src/lib/storage.ts ตรวจซ้ำจากเนื้อไฟล์จริง)
 */

/** ขนาดรูปสูงสุด (ต้องไม่เกิน serverActions.bodySizeLimit ใน next.config.ts) */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** ขนาดไฟล์แนบสูงสุดต่อไฟล์ หลังย่อรูปแล้ว (PDF ไม่ถูกย่อ จึงต้องไม่เกินเท่านี้ตั้งแต่ต้น) */
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

/** ขนาดไฟล์ TOR สูงสุดต่อไฟล์ (ก่อนย่อ) */
export const MAX_TOR_FILE_BYTES = 20 * 1024 * 1024
export const TOR_TYPE_ERROR = "รองรับเฉพาะไฟล์ PDF, DOCX หรือรูป JPG, PNG, WEBP, GIF, BMP"

/** ขนาดไฟล์รวมต่อคำขอของฟอร์มใบสมัคร หลังย่อรูปและก่อนรวม multipart overhead */
export const MAX_SUBMISSION_BYTES = 50 * 1024 * 1024
export const MAX_SUBMISSION_LABEL = `${MAX_SUBMISSION_BYTES / (1024 * 1024)} MB`
export const UPLOAD_REQUEST_ERROR =
  "ส่งข้อมูลไม่สำเร็จ ไฟล์อาจใหญ่เกินไปหรือการเชื่อมต่อขัดข้อง ข้อมูลที่กรอกยังอยู่ กรุณาลองใหม่"

export function getSubmissionFileBytes(formData?: FormData): number {
  let total = 0
  for (const value of formData?.values() ?? []) {
    if (typeof value !== "string") total += value.size
  }
  return total
}

export function checkSubmissionFileSize(formData?: FormData): string | null {
  return getSubmissionFileBytes(formData) > MAX_SUBMISSION_BYTES
    ? `ไฟล์แนบรวมต้องไม่เกิน ${MAX_SUBMISSION_LABEL} กรุณาลดขนาดหรือนำบางไฟล์ออกแล้วลองใหม่`
    : null
}

/** ชนิดรูปที่รับ */
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp"] as const

/** ค่าใส่ใน <input type="file" accept> */
export const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(",")

/** ไฟล์แนบเอกสารสำหรับหน้าหลังบ้าน (ต้องล็อกอิน): รูป, PDF หรือ DOCX */
export const ATTACHMENT_ACCEPT =
  `${IMAGE_ACCEPT},application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document`

/** ไฟล์แนบเอกสาร: รูป หรือ PDF เท่านั้น (ไม่อนุญาต DOCX จากหน้าสมัครงานสาธารณะ /apply) */
export const PUBLIC_ATTACHMENT_ACCEPT =
  `${IMAGE_ACCEPT},application/pdf`

/** ตรวจไฟล์แนบฝั่ง browser สำหรับหน้า /apply (ไม่อนุญาต DOCX) */
export function checkPublicAttachmentFile(file: File, allowPdf: boolean): string | null {
  if (isImageType(file.type)) return file.size > 40 * 1024 * 1024 ? "รูปใหญ่เกินไป (เกิน 40 MB)" : null
  if (allowPdf && file.type === "application/pdf") {
    return file.size > MAX_ATTACHMENT_BYTES ? "ไฟล์ PDF ต้องไม่เกิน 5 MB" : null
  }
  if (/\.docx$/i.test(file.name) || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return "ไม่อนุญาตให้อัปโหลดไฟล์ DOCX จากหน้าสมัครงานสาธารณะ กรุณาใช้ไฟล์ PDF หรือรูปภาพ"
  }
  return allowPdf
    ? "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF, BMP หรือ PDF"
    : "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF หรือ BMP"
}

/** ไฟล์บัตรประชาชน/เรซูเม่ของผู้สมัคร */
export const APPLICANT_DOCUMENT_ACCEPT = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".bmp",
  ".pdf",
  ".docx",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
].join(",")

export function isImageType(type: string) {
  return (IMAGE_MIME_TYPES as readonly string[]).includes(type)
}

/** ตรวจรูปฝั่ง browser ก่อนส่ง (คืนข้อความ error หรือ null ถ้าผ่าน) */
export function checkImageFile(file: File): string | null {
  if (!isImageType(file.type)) return "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF หรือ BMP"
  if (file.size > MAX_IMAGE_BYTES) return "รูปต้องมีขนาดไม่เกิน 5 MB"
  return null
}

/**
 * ตรวจไฟล์แนบฝั่ง browser ก่อนย่อ/ส่ง
 * รูปใหญ่เกิน 5 MB ยังรับได้ เพราะจะถูกย่อก่อนส่ง (เช็คขนาดอีกครั้งหลังย่อ) ส่วน PDF และ DOCX ต้องไม่เกิน 5 MB
 */
export function checkAttachmentFile(file: File, allowPdf: boolean): string | null {
  if (isImageType(file.type)) return file.size > 40 * 1024 * 1024 ? "รูปใหญ่เกินไป (เกิน 40 MB)" : null
  if (allowPdf && file.type === "application/pdf") {
    return file.size > MAX_ATTACHMENT_BYTES ? "ไฟล์ PDF ต้องไม่เกิน 5 MB (สแกนที่ความละเอียด 200 dpi หรือสแกนแบบขาวดำ)" : null
  }
  if (
    allowPdf &&
    (file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      /\.docx$/i.test(file.name))
  ) {
    return file.size > MAX_ATTACHMENT_BYTES ? "ไฟล์ DOCX ต้องไม่เกิน 5 MB" : null
  }
  return allowPdf
    ? "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF, BMP, PDF หรือ DOCX"
    : "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF หรือ BMP"
}

/** ตรวจไฟล์ TOR ฝั่ง browser ก่อนส่ง (server ตรวจซ้ำจากเนื้อไฟล์จริง) */
export function checkTorFile(file: File): string | null {
  const isDocument = file.type === "application/pdf" || /\.(pdf|docx)$/i.test(file.name)
  if (!isDocument && !isImageType(file.type)) return TOR_TYPE_ERROR
  if (file.size === 0) return "ไฟล์ว่างเปล่า"
  return file.size > MAX_TOR_FILE_BYTES ? "ไฟล์ต้องมีขนาดไม่เกิน 20 MB" : null
}

/** ตรวจขนาดและชนิดไฟล์บัตรประชาชน/เรซูเม่ก่อนส่ง (server ตรวจ signature ซ้ำ) */
export function checkApplicantDocumentFile(file: File): string | null {
  if (file.size === 0) return "ไฟล์ว่างเปล่า"
  if (file.size > MAX_ATTACHMENT_BYTES) return "ไฟล์ต้องมีขนาดไม่เกิน 5 MB"

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/bmp",
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ]
  const allowedExtension = /\.(jpe?g|png|webp|gif|bmp|pdf|docx)$/i.test(file.name)
  return allowedTypes.includes(file.type) || allowedExtension
    ? null
    : "รองรับเฉพาะไฟล์ JPG, PNG, WEBP, GIF, BMP, PDF หรือ DOCX"
}

/** 1536000 → "1.5 MB" */
export function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}