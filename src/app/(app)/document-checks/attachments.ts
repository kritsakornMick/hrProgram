import type { AttachmentKind } from "@/generated/prisma/enums"

/*
 * ช่องแนบไฟล์ 9 ช่องของแบบตรวจเอกสาร (ช่องแนบไฟล์ 8 ช่องใน Access + อื่นๆ) แหล่งเดียวที่ฟอร์มและ Server Action ใช้
 * เก็บได้ 1 ไฟล์ต่อช่อง แนบใหม่ = แทนไฟล์เดิม (ไฟล์เดิมถูกลบจาก disk ทันที ไม่เปลืองพื้นที่)
 *
 * imageMaxSide: ย่อรูปฝั่ง browser ให้ด้านยาวไม่เกินเท่านี้ก่อนส่ง (ดู src/lib/compress-image.ts)
 * - รูปถ่ายหน้าตรง 1200px พอสำหรับพิมพ์ติดเอกสารและดูบนจอ
 * - เอกสาร (บัตร ทะเบียนบ้าน วุฒิ ฯลฯ) 2000px ห้ามต่ำกว่านี้: ต้องอ่านตัวเลขเล็กๆ บนบัตรได้ชัด (ใช้เป็นหลักฐาน)
 */
export type AttachmentSlot = {
  no: number
  kind: AttachmentKind
  /** ช่องติ๊กในแบบตรวจที่คู่กัน (แนบไฟล์แล้วติ๊กให้อัตโนมัติ) */
  flag:
    | "hasPhoto"
    | "hasIdCard"
    | "hasHouseRegistration"
    | "hasEducationCert"
    | "hasCarLicense"
    | "hasMotorcycleLicense"
    | "hasDisabilityCard"
    | "hasMilitaryDoc"
    | "hasOther"
  label: string
  attachmentLabel: string
  /** รับ PDF ด้วยหรือไม่ (รูปถ่ายหน้าตรงรับเฉพาะรูป) */
  allowPdf: boolean
  imageMaxSide: number
}

export const ATTACHMENT_SLOTS: readonly AttachmentSlot[] = [
  { no: 1, kind: "PHOTO", flag: "hasPhoto", label: "รูปถ่าย", attachmentLabel: "แนบรูปถ่าย", allowPdf: false, imageMaxSide: 1200 },
  { no: 2, kind: "ID_CARD", flag: "hasIdCard", label: "บัตร ปชช", attachmentLabel: "แนบสำเนาบัตร", allowPdf: true, imageMaxSide: 2000 },
  { no: 3, kind: "HOUSE_REGISTRATION", flag: "hasHouseRegistration", label: "ทะเบียนบ้าน", attachmentLabel: "แนบทะเบียนบ้าน", allowPdf: true, imageMaxSide: 2000 },
  { no: 4, kind: "EDUCATION_CERT", flag: "hasEducationCert", label: "วุฒิการศึกษา", attachmentLabel: "แนบสำเนาวุฒิ", allowPdf: true, imageMaxSide: 2000 },
  { no: 5, kind: "CAR_LICENSE", flag: "hasCarLicense", label: "ใบขับขี่รถยนต์", attachmentLabel: "แนบใบขับขี่รถยนต์", allowPdf: true, imageMaxSide: 2000 },
  { no: 6, kind: "MOTORCYCLE_LICENSE", flag: "hasMotorcycleLicense", label: "ใบขับขี่มอเตอร์ไซต์", attachmentLabel: "แนบใบขับขี่มอเตอร์ไซต์", allowPdf: true, imageMaxSide: 2000 },
  { no: 7, kind: "DISABILITY_CARD", flag: "hasDisabilityCard", label: "บัตรคนพิการ", attachmentLabel: "แนบบัตรคนพิการ", allowPdf: true, imageMaxSide: 2000 },
  { no: 8, kind: "MILITARY_DOC", flag: "hasMilitaryDoc", label: "บัตรผ่านเกณฑ์ทหาร", attachmentLabel: "แนบเอกสารทหาร", allowPdf: true, imageMaxSide: 2000 },
  { no: 9, kind: "OTHER", flag: "hasOther", label: "อื่นๆ", attachmentLabel: "เอกสารเพิ่มเติม", allowPdf: true, imageMaxSide: 2000 },
]

export function findAttachmentSlot(kind: unknown): AttachmentSlot | undefined {
  return ATTACHMENT_SLOTS.find((s) => s.kind === kind)
}

/** ไฟล์ที่บันทึกไว้แล้วของแต่ละช่อง (ส่งจากหน้าแก้ไขไปฟอร์ม) */
export type ExistingAttachment = { url: string; name: string; mimeType: string; sizeBytes: number }
