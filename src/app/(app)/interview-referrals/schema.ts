import { z } from "zod"
import { ageOn } from "@/lib/format"
import {
  optionalIdString,
  optionalInteger,
  optionalText,
  requiredDate,
  requiredIdString,
  requiredText,
} from "@/lib/validators"
import type { ReferralParties } from "./types"

/*
 * กติกาตรวจข้อมูลหนังสือส่งตัวพนักงานเพื่อสัมภาษณ์และทดสอบ (#9) — ใช้ทั้งในฟอร์มและใน Server Action
 * ทุกช่องเป็น string (ช่องว่าง = "") แปลงเป็นตัวเลข/วันที่/null ตอนบันทึก (ดู data.ts)
 * ทุกช่องว่างบนหนังสือกรอกได้ในฟอร์ม ยกเว้นลายเซ็น
 * ข้อมูลพนักงาน ตำแหน่ง หน่วยงาน บริษัท: ค่าเริ่มต้นดึงจากใบสมัครและการสัมภาษณ์ที่เลือก
 * แก้ในหนังสือได้ และเก็บแยกในหนังสือ (ไม่แก้ใบสมัคร)
 */

/** เลขบัตรจากใบสมัคร (ข้อมูลเก่าจาก Access อาจไม่ผ่านหลักตรวจสอบ) รับตัวเลข 13 หลัก */
const employeeNationalId = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{13}$/.test(v), "เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก")

/** ประเภทหนังสือ (ช่อง purpose) หนังสือที่ทำก่อนมีช่องนี้เป็น INTERVIEW (ค่าเริ่มต้นในฐานข้อมูล) */
export const REFERRAL_PURPOSES = ["INTERVIEW", "TEST", "TEST_AND_INTERVIEW"] as const
export type ReferralPurpose = (typeof REFERRAL_PURPOSES)[number]

export const REFERRAL_PURPOSE_LABELS: Record<ReferralPurpose, string> = {
  INTERVIEW: "เพื่อสัมภาษณ์",
  TEST: "เพื่อทดสอบ",
  TEST_AND_INTERVIEW: "เพื่อทดสอบและเพื่อสัมภาษณ์",
}

export const REFERRAL_PURPOSE_OPTIONS = REFERRAL_PURPOSES.map((value) => ({
  value,
  label: `หนังสือส่งตัว${REFERRAL_PURPOSE_LABELS[value]}`,
}))

/** ค่าในฐานข้อมูลเป็น string ธรรมดา: ค่าที่ไม่รู้จักถือเป็น INTERVIEW เพื่อให้หนังสือยังแสดงได้ */
export function normalizeReferralPurpose(value?: string | null): ReferralPurpose {
  if (value === "TEST" || value === "TEST_AND_INTERVIEW" || value === "INTERVIEW") return value
  return "INTERVIEW"
}

/** ช่องที่หนังสือส่งตัวทั้ง 2 แบบ (เข้าสัมภาษณ์ / เข้าปฏิบัติงาน) ใช้ร่วมกัน */
export const letterFieldsShape = {
  interviewId: requiredIdString("การสัมภาษณ์"),
  letterNo: optionalText(50),
  documentDate: requiredDate("วันที่ทำหนังสือ"),
  addressedTo: requiredText("เรียน (ผู้รับหนังสือ)", 200),
  issuedById: optionalIdString("กรุณาเลือกพนักงานจากรายการ"),
  companyName: optionalText(),
  position: optionalText(),
  customerName: optionalText(),
  employeeName: requiredText("ชื่อพนักงาน"),
  employeeAddress: optionalText(500),
  employeeNationalId,
  employeeAge: optionalInteger(150),
  educationLevel: optionalText(),
  employeePhone: optionalText(50),
}

export const referralSchema = z.object({
  ...letterFieldsShape,
  purpose: z.enum(REFERRAL_PURPOSES, { message: "กรุณาเลือกประเภทหนังสือ" }),
})

export type ReferralInput = z.infer<typeof referralSchema>

export const emptyReferral: ReferralInput = {
  interviewId: "",
  purpose: "INTERVIEW",
  letterNo: "",
  documentDate: "",
  addressedTo: "",
  issuedById: "",
  companyName: "",
  position: "",
  customerName: "",
  employeeName: "",
  employeeAddress: "",
  employeeNationalId: "",
  employeeAge: "",
  educationLevel: "",
  employeePhone: "",
}

/** ช่องที่ดึงจากใบสมัคร/การสัมภาษณ์ได้ (เติมให้เมื่อเลือกการสัมภาษณ์) */
export type ReferralPartyFields = Pick<
  ReferralInput,
  | "companyName"
  | "position"
  | "customerName"
  | "employeeName"
  | "employeeAddress"
  | "employeeNationalId"
  | "employeeAge"
  | "educationLevel"
  | "employeePhone"
>

/** ค่าของช่องพนักงาน/หน่วยงานจากการสัมภาษณ์ (อายุนับถึงวันที่ทำหนังสือ) */
export function referralPartyFields(parties: ReferralParties, documentDate: string): ReferralPartyFields {
  const e = parties.employee
  const age = ageOn(e.birthDate, documentDate || undefined)
  return {
    companyName: parties.company.name,
    position: parties.position,
    customerName: parties.customerName,
    employeeName: e.fullName,
    employeeAddress: e.address,
    employeeNationalId: e.nationalId,
    employeeAge: age === null ? "" : String(age),
    educationLevel: e.educationLevel,
    employeePhone: e.phone,
  }
}