import { z } from "zod"
import { optionalDate, optionalNationalId, optionalText, requiredDate, requiredText } from "@/lib/validators"
import type { DocumentParties } from "./types"

/*
 * กติกาตรวจข้อมูลหนังสือมอบอำนาจและตรวจประวัติ (#11) — ใช้ทั้งในฟอร์มและใน Server Action
 * ทุกช่องเป็น string (ช่องว่าง = "") แปลงเป็นตัวเลข/วันที่/null ตอนบันทึก (ดู data.ts)
 * ทุกช่องว่างบนหนังสือกรอกได้ในฟอร์ม ยกเว้นลายเซ็น
 * ข้อมูลผู้มอบอำนาจ (ชื่อ เลขบัตร ที่อยู่) และหน่วยงาน: ค่าเริ่มต้นดึงจากใบสมัครของการสัมภาษณ์ที่เลือก
 * แก้ในหนังสือได้ และเก็บแยกในหนังสือ (ไม่แก้ใบสมัคร)
 */

/** เลขบัตรจากใบสมัคร (ข้อมูลเก่าจาก Access อาจไม่ผ่านหลักตรวจสอบ) รับตัวเลข 13 หลัก */
const grantorNationalId = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{13}$/.test(v), "เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก")

export const backgroundCheckSchema = z.object({
  interviewId: z.string().regex(/^\d+$/, "กรุณาเลือกการสัมภาษณ์"),
  documentDate: requiredDate("วันที่ทำหนังสือ"),
  place: optionalText(),
  // ผู้มอบอำนาจ / ผู้ให้ความยินยอม
  grantorName: requiredText("ชื่อผู้มอบอำนาจ"),
  grantorNationalId,
  grantorIdIssuedBy: optionalText(),
  grantorIdExpiresAt: optionalDate,
  grantorAddressNo: optionalText(50),
  grantorMoo: optionalText(20),
  grantorRoad: optionalText(100),
  grantorSubdistrict: optionalText(100),
  grantorDistrict: optionalText(100),
  grantorProvince: optionalText(100),
  grantorPhone: optionalText(50),
  // ผู้รับมอบอำนาจ
  granteeName: requiredText("ชื่อผู้รับมอบอำนาจ"),
  granteeNationalId: optionalNationalId,
  granteeIdIssuedBy: optionalText(),
  granteeIdExpiresAt: optionalDate,
  effectiveDate: optionalDate,
  purpose: optionalText(500),
  // หนังสือยินยอม ข้อ 1
  consentToName: optionalText(),
  consentToAddress: optionalText(500),
})

export type BackgroundCheckInput = z.infer<typeof backgroundCheckSchema>
export type BackgroundCheckFormInput = z.input<typeof backgroundCheckSchema>

export const emptyBackgroundCheck: BackgroundCheckInput = {
  interviewId: "",
  documentDate: "",
  place: "",
  grantorName: "",
  grantorNationalId: "",
  grantorIdIssuedBy: "",
  grantorIdExpiresAt: "",
  grantorAddressNo: "",
  grantorMoo: "",
  grantorRoad: "",
  grantorSubdistrict: "",
  grantorDistrict: "",
  grantorProvince: "",
  grantorPhone: "",
  granteeName: "",
  granteeNationalId: "",
  granteeIdIssuedBy: "",
  granteeIdExpiresAt: "",
  effectiveDate: "",
  purpose: "",
  consentToName: "",
  consentToAddress: "",
}

/** ช่องที่ดึงจากใบสมัคร/การสัมภาษณ์ได้ (เติมให้เมื่อเลือกการสัมภาษณ์) */
export type PartyFields = Pick<
  BackgroundCheckInput,
  | "place"
  | "grantorName"
  | "grantorNationalId"
  | "grantorIdExpiresAt"
  | "grantorAddressNo"
  | "grantorMoo"
  | "grantorRoad"
  | "grantorSubdistrict"
  | "grantorDistrict"
  | "grantorProvince"
  | "grantorPhone"
  | "consentToName"
  | "consentToAddress"
>

/** ค่าของช่องผู้มอบอำนาจ/หน่วยงานจากใบสมัครของการสัมภาษณ์ */
export function partyFieldsFrom(parties: DocumentParties): PartyFields {
  const g = parties.grantor
  return {
    place: parties.place,
    grantorName: g.fullName,
    grantorNationalId: g.nationalId,
    grantorIdExpiresAt: g.idCardExpiresAt,
    grantorAddressNo: g.addressNo,
    grantorMoo: g.moo,
    grantorRoad: g.road,
    grantorSubdistrict: g.subdistrict,
    grantorDistrict: g.district,
    grantorProvince: g.province,
    grantorPhone: g.phone,
    consentToName: parties.customer?.name ?? "",
    consentToAddress: parties.customer?.address ?? "",
  }
}
