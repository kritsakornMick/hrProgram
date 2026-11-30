/*
 * กติการูปที่อัปโหลด ใช้ทั้งฝั่ง browser (เตือนก่อนส่ง) และฝั่ง server (src/lib/storage.ts ตรวจซ้ำจากเนื้อไฟล์จริง)
 */

/** ขนาดรูปสูงสุด (ต้องไม่เกิน serverActions.bodySizeLimit ใน next.config.ts) */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** ชนิดรูปที่รับ */
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const

/** ค่าใส่ใน <input type="file" accept> */
export const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(",")

/** ตรวจรูปฝั่ง browser ก่อนส่ง (คืนข้อความ error หรือ null ถ้าผ่าน) */
export function checkImageFile(file: File): string | null {
  if (!(IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) return "รองรับเฉพาะรูป JPG, PNG หรือ WEBP"
  if (file.size > MAX_IMAGE_BYTES) return "รูปต้องมีขนาดไม่เกิน 5 MB"
  return null
}
