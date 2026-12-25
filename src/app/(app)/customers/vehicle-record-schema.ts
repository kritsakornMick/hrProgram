import { z } from "zod"
import { todayInputValue } from "@/lib/dates"
import { checkAttachmentFile } from "@/lib/upload-rules"
import { optionalText, requiredDate, requiredText } from "@/lib/validators"

/** สำเนาทะเบียนต่อรถ 1 คัน (หน้า-หลัง หรือหลายหน้า) */
export const MAX_REGISTRATION_FILES = 5
/** รูปความเสียหายต่ออุบัติเหตุ 1 ครั้ง */
export const MAX_ACCIDENT_PHOTOS = 10

/** ด้านยาวของรูปหลังย่อ: ทะเบียนต้องอ่านตัวหนังสือเล็กได้ ส่วนรูปความเสียหายดูบนจอและพิมพ์พอ */
export const REGISTRATION_IMAGE_MAX_SIDE = 2000
export const ACCIDENT_IMAGE_MAX_SIDE = 1600

export const vehicleAccidentSchema = z.object({
  occurredAt: requiredDate("วันที่เกิดเหตุ").refine(
    (value) => value <= todayInputValue(),
    "วันที่เกิดเหตุต้องไม่อยู่ในอนาคต",
  ),
  location: optionalText(255),
  driverName: optionalText(150),
  description: requiredText("รายละเอียดเหตุการณ์และความเสียหาย", 2000),
})

export type VehicleAccidentInput = z.infer<typeof vehicleAccidentSchema>

/** รหัสรูปเดิมที่ผู้ใช้กดลบในฟอร์มแก้ไขอุบัติเหตุ */
export const removedPhotoIdsSchema = z.array(z.number().int().positive()).max(MAX_ACCIDENT_PHOTOS)

/** ตรวจสำเนาทะเบียนฝั่ง browser ก่อนส่ง (รับรูปหรือ PDF ไม่รับ DOCX) */
export function checkRegistrationFile(file: File): string | null {
  const isDocx = /\.docx$/i.test(file.name) || file.type.includes("wordprocessingml")
  if (isDocx) return "รองรับเฉพาะรูป JPG, PNG, WEBP, GIF, BMP หรือ PDF"
  return checkAttachmentFile(file, true)?.replace(", PDF หรือ DOCX", " หรือ PDF") ?? null
}

export type VehicleFileItem = {
  id: number
  url: string
  name: string
  mimeType: string
  sizeBytes: number
}

export type VehicleAccidentItem = VehicleAccidentInput & {
  id: number
  photos: VehicleFileItem[]
}

export type VehicleRecordItem = {
  id: number
  /** ทะเบียนและจังหวัด เช่น "1กข 1234 กรุงเทพมหานคร" */
  plate: string
  /** ยี่ห้อ รุ่น สี */
  detail: string
  registrationFiles: VehicleFileItem[]
  accidents: VehicleAccidentItem[]
}
