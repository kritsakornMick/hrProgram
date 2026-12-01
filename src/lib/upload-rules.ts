/*
 * กติกาไฟล์ที่อัปโหลด ใช้ทั้งฝั่ง browser (เตือนก่อนส่ง) และฝั่ง server (src/lib/storage.ts ตรวจซ้ำจากเนื้อไฟล์จริง)
 */

/** ขนาดรูปสูงสุด (ต้องไม่เกิน serverActions.bodySizeLimit ใน next.config.ts) */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** ขนาดไฟล์แนบสูงสุดต่อไฟล์ หลังย่อรูปแล้ว (PDF ไม่ถูกย่อ จึงต้องไม่เกินเท่านี้ตั้งแต่ต้น) */
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

/** ชนิดรูปที่รับ */
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const

/** ค่าใส่ใน <input type="file" accept> */
export const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(",")

/** ไฟล์แนบเอกสาร: รูป หรือ PDF (สแกนเอกสาร) */
export const ATTACHMENT_ACCEPT = `${IMAGE_ACCEPT},application/pdf`

export function isImageType(type: string) {
  return (IMAGE_MIME_TYPES as readonly string[]).includes(type)
}

/** ตรวจรูปฝั่ง browser ก่อนส่ง (คืนข้อความ error หรือ null ถ้าผ่าน) */
export function checkImageFile(file: File): string | null {
  if (!isImageType(file.type)) return "รองรับเฉพาะรูป JPG, PNG หรือ WEBP"
  if (file.size > MAX_IMAGE_BYTES) return "รูปต้องมีขนาดไม่เกิน 5 MB"
  return null
}

/**
 * ตรวจไฟล์แนบฝั่ง browser ก่อนย่อ/ส่ง
 * รูปใหญ่เกิน 5 MB ยังรับได้ เพราะจะถูกย่อก่อนส่ง (เช็คขนาดอีกครั้งหลังย่อ) ส่วน PDF ต้องไม่เกิน 5 MB
 */
export function checkAttachmentFile(file: File, allowPdf: boolean): string | null {
  if (isImageType(file.type)) return file.size > 40 * 1024 * 1024 ? "รูปใหญ่เกินไป (เกิน 40 MB)" : null
  if (allowPdf && file.type === "application/pdf") {
    return file.size > MAX_ATTACHMENT_BYTES ? "ไฟล์ PDF ต้องไม่เกิน 5 MB (สแกนที่ความละเอียด 200 dpi หรือสแกนแบบขาวดำ)" : null
  }
  return allowPdf ? "รองรับเฉพาะรูป JPG, PNG, WEBP หรือไฟล์ PDF" : "รองรับเฉพาะรูป JPG, PNG หรือ WEBP"
}

/** 1536000 → "1.5 MB" */
export function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}
