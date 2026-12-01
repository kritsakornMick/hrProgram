import { z } from "zod"
import { toDateInput } from "@/lib/dates"
import { ageOn } from "@/lib/format"
import { SITE } from "@/lib/site"
import {
  optionalDateInput,
  optionalInteger,
  optionalNationalId,
  optionalPhone,
  optionalText,
  parseId,
  requiredDate,
  requiredText,
} from "@/lib/validators"
import type { GuaranteeContractParties } from "./types"

/*
 * กติกาตรวจข้อมูลสัญญาค้ำประกันบุคคลเข้าทำงาน — ใช้ทั้งในฟอร์มและใน Server Action
 * ทุกช่องว่างบนสัญญากรอกได้ในฟอร์ม ยกเว้นลายเซ็น
 * ผู้ค้ำประกัน: กรอกเอง · ผู้ถูกค้ำประกัน/บริษัท/ทำที่: ค่าเริ่มต้นดึงจากใบสมัครและการสัมภาษณ์ที่เลือก
 * แก้ในสัญญาได้ และเก็บแยกในสัญญา (ไม่แก้ใบสมัคร)
 */

/** เลขบัตรจากใบสมัคร (ข้อมูลเก่าจาก Access อาจไม่ผ่านหลักตรวจสอบ) รับตัวเลข 13 หลัก */
const employeeNationalId = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{13}$/.test(v), "เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก")

export const guaranteeContractSchema = z.object({
  interviewId: z
    .string()
    .trim()
    .min(1, "กรุณาเลือกการสัมภาษณ์")
    .refine((v) => parseId(v) !== null, "ข้อมูลการสัมภาษณ์ไม่ถูกต้อง"),
  contractNo: optionalText(50),
  contractDate: requiredDate("วันที่ทำสัญญาค้ำประกัน"),
  place: optionalText(),
  companyName: optionalText(),
  // ผู้ค้ำประกัน
  guarantorName: requiredText("ชื่อ-สกุล ผู้ค้ำประกัน", 200),
  guarantorAge: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 18 && Number(v) <= 120), "อายุต้องอยู่ระหว่าง 18-120 ปี"),
  guarantorNationalId: optionalNationalId,
  addressNo: optionalText(50),
  moo: optionalText(20),
  road: optionalText(100),
  subdistrict: optionalText(100),
  district: optionalText(100),
  province: optionalText(100),
  guarantorPhone: optionalPhone,
  // ผู้ถูกค้ำประกัน (พนักงาน)
  employeeName: requiredText("ชื่อผู้ถูกค้ำประกัน", 200),
  employeeAge: optionalInteger(150),
  employeeNationalId,
  employeeAddressNo: optionalText(50),
  employeeMoo: optionalText(20),
  employeeRoad: optionalText(100),
  employeeSubdistrict: optionalText(100),
  employeeDistrict: optionalText(100),
  employeeProvince: optionalText(100),
  employeePhone: optionalText(50),
  employeePosition: optionalText(),
  employeeStartDate: optionalDateInput,
})

export type GuaranteeContractInput = z.infer<typeof guaranteeContractSchema>
export type GuaranteeContractParsed = z.output<typeof guaranteeContractSchema>

export function createEmptyGuaranteeContract(defaultDate: string): GuaranteeContractInput {
  return {
    interviewId: "",
    contractNo: "",
    contractDate: defaultDate,
    place: "",
    companyName: "",
    guarantorName: "",
    guarantorAge: "",
    guarantorNationalId: "",
    addressNo: "",
    moo: "",
    road: "",
    subdistrict: "",
    district: "",
    province: "",
    guarantorPhone: "",
    employeeName: "",
    employeeAge: "",
    employeeNationalId: "",
    employeeAddressNo: "",
    employeeMoo: "",
    employeeRoad: "",
    employeeSubdistrict: "",
    employeeDistrict: "",
    employeeProvince: "",
    employeePhone: "",
    employeePosition: "",
    employeeStartDate: "",
  }
}

/** ช่องที่ดึงจากใบสมัคร/การสัมภาษณ์ได้ (เติมให้เมื่อเลือกการสัมภาษณ์) */
export type GuaranteePartyFields = Pick<
  GuaranteeContractInput,
  | "place"
  | "companyName"
  | "employeeName"
  | "employeeAge"
  | "employeeNationalId"
  | "employeeAddressNo"
  | "employeeMoo"
  | "employeeRoad"
  | "employeeSubdistrict"
  | "employeeDistrict"
  | "employeeProvince"
  | "employeePhone"
  | "employeePosition"
  | "employeeStartDate"
>

/** ค่าของช่องผู้ถูกค้ำประกัน/บริษัทจากการสัมภาษณ์ (อายุนับถึงวันที่ทำสัญญา) */
export function guaranteePartyFields(parties: GuaranteeContractParties, contractDate: string): GuaranteePartyFields {
  const a = parties.applicant
  const company = parties.company?.nameTh ?? SITE.companyName
  const age = ageOn(a.birthDate, contractDate || undefined)
  return {
    place: company,
    companyName: company,
    employeeName: a.fullName,
    employeeAge: age === null ? "" : String(age),
    employeeNationalId: a.nationalId ?? "",
    employeeAddressNo: a.addressNo ?? "",
    employeeMoo: a.moo ?? "",
    employeeRoad: a.road ?? "",
    employeeSubdistrict: a.subdistrict ?? "",
    employeeDistrict: a.district ?? "",
    employeeProvince: a.province ?? "",
    employeePhone: a.phone ?? "",
    employeePosition: a.position ?? "",
    employeeStartDate: toDateInput(a.startDate),
  }
}
