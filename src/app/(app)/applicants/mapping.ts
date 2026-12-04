import type { Applicant, Prisma } from "@/generated/prisma/client"
import { parseDateInput, todayDate, toDateInput } from "@/lib/dates"
import { emptyToNull, toDecimal, toInt } from "@/lib/validators"
import {
  composeFullNameEn,
  composeFullNameTh,
  composeApplicantAddress,
  composeLanguageDetail,
  splitFullNameEn,
  splitFullNameTh,
  splitLanguageDetail,
} from "./compose"
import { matchProvinceName } from "./options"
import { emptyApplicant, type ApplicantInput } from "./schema"

/** แปลงข้อมูลจากฟอร์ม (string) เป็นข้อมูลสำหรับบันทึก (ตัวเลข/วันที่/null) */
export function toApplicantData(d: ApplicantInput) {
  // ช่องที่มีเฉพาะในฟอร์ม แยกออกมารวมเป็นช่องเดียวก่อนบันทึก
  const {
    titleTh,
    firstNameTh,
    lastNameTh,
    firstNameEn,
    lastNameEn,
    speakLevel,
    readLevel,
    writeLevel,
    languageDetailRaw,
    currentAddress,
    signatureDate,
    ...columns
  } = d
  const parsedAddress = splitApplicantAddress(currentAddress)
  const pickAddress = (typed: string, parsed: string) => typed.trim() || parsed || null

  return {
    ...emptyToNull(columns),
    currentAddress: currentAddress.trim() || null,
    addressNo: pickAddress(d.addressNo, parsedAddress.addressNo),
    moo: pickAddress(d.moo, parsedAddress.moo),
    road: parsedAddress.road || null,
    subdistrict: pickAddress(d.subdistrict, parsedAddress.subdistrict),
    district: pickAddress(d.district, parsedAddress.district),
    province: pickAddress(d.province, parsedAddress.province),
    fullNameTh: composeFullNameTh(titleTh, firstNameTh, lastNameTh),
    fullNameEn: composeFullNameEn(titleTh, firstNameEn, lastNameEn) || null,
    languageDetail:
      composeLanguageDetail({ speak: speakLevel, read: readLevel, write: writeLevel }, languageDetailRaw) || null,
    appliedAt: parseDateInput(d.appliedAt) ?? todayDate(),
    expectedSalary: toDecimal(d.expectedSalary),
    idCardIssuedAt: parseDateInput(d.idCardIssuedAt),
    idCardExpiresAt: parseDateInput(d.idCardExpiresAt),
    birthDate: parseDateInput(d.birthDate),
    signatureDate: parseDateInput(signatureDate),
    weightKg: toDecimal(d.weightKg),
    heightCm: toDecimal(d.heightCm),
    siblingsCount: toInt(d.siblingsCount),
    birthOrder: toInt(d.birthOrder),
    childrenCount: toInt(d.childrenCount),
    // ไม่ได้ติ๊กตั้งครรภ์ / เคยต้องโทษ / มีใบขับขี่รถยนต์ = ล้างช่องรายละเอียด
    pregnancyMonths: d.isPregnant ? toInt(d.pregnancyMonths) : null,
    criminalRecordDetail: d.hasCriminalRecord ? d.criminalRecordDetail || null : null,
    carLicenseType: d.hasCarLicense ? d.carLicenseType || null : null,
    gpa: toDecimal(d.gpa),
    thaiTypingWpm: toInt(d.thaiTypingWpm),
    englishTypingWpm: toInt(d.englishTypingWpm),
    licenseIssuedAt: parseDateInput(d.licenseIssuedAt),
    licenseExpiresAt: parseDateInput(d.licenseExpiresAt),
    lastSalary: toDecimal(d.lastSalary),
  } satisfies Prisma.ApplicantUncheckedCreateInput
}

/**
 * แปลงข้อมูลจากฐานข้อมูลเป็นค่าในฟอร์ม (ทุกช่องเป็น string ยกเว้นช่องติ๊ก)
 * null → "", Date → YYYY-MM-DD, ตัวเลข/Decimal → string
 */
export function toApplicantInput(applicant: Applicant): ApplicantInput {
  const row: Record<string, unknown> = applicant
  const fromColumns = Object.fromEntries(
    Object.keys(emptyApplicant).map((key) => {
      const value = row[key]
      if (typeof value === "boolean") return [key, value]
      if (value instanceof Date) return [key, toDateInput(value)]
      if (value === null || value === undefined) return [key, ""]
      return [key, String(value)]
    }),
  ) as ApplicantInput

  const th = splitFullNameTh(applicant.fullNameTh)
  const en = splitFullNameEn(applicant.fullNameEn)
  const lang = splitLanguageDetail(applicant.languageDetail)
  return {
    ...fromColumns,
    currentAddress: applicant.currentAddress || composeApplicantAddress(applicant),
    titleTh: th.title,
    firstNameTh: th.first,
    lastNameTh: th.last,
    firstNameEn: en.first,
    lastNameEn: en.last,
    speakLevel: lang.speak,
    readLevel: lang.read,
    writeLevel: lang.write,
    languageDetailRaw: lang.raw,
  }
}

function splitApplicantAddress(value: string) {
  const address = value.normalize("NFC").replace(/\s+/g, " ").trim()
  const get = (pattern: RegExp) => address.match(pattern)?.[1]?.trim() ?? ""
  const englishDistrict =
    address.match(/\b([A-Za-z][A-Za-z .'-]+?)\s+(?:district|amphoe|amphur)\b/iu)?.[1] ??
    address.match(/\b(?:district|amphoe|amphur)\s+(?:of\s+)?([^,]+)/iu)?.[1]
  const englishProvince =
    address.match(/\b(?:province|changwat)\s+(?:of\s+)?([^,]+)/iu)?.[1] ??
    address.match(/\b([A-Za-z][A-Za-z .'-]+?)\s+province\b/iu)?.[1]
  return {
    addressNo: get(/(?:บ้านเลขที่|เลขที่)\s*([\d๐-๙/.-]+)/u) || address.match(/^([\d๐-๙]+(?:\/[\d๐-๙]+)?)/u)?.[1] || "",
    moo: get(/(?:หมู่(?:ที่)?|ม\.)\s*([\d๐-๙]+)/u),
    road: get(/(?:ถนน|ถ\.)\s*(.+?)(?=\s+(?:ตำบล|ต\.|แขวง|อำเภอ|อ\.|เขต|จังหวัด|จ\.)|$)/u),
    subdistrict: get(/(?:ตำบล|ต\.|แขวง)\s*(.+?)(?=\s+(?:อำเภอ|อ\.|เขต|จังหวัด|จ\.)|,|$)/u),
    district: get(/(?:อำเภอ|อ\.|เขต)\s*(.+?)(?=\s+(?:จังหวัด|จ\.)|,|$)/u) || englishDistrict?.trim() || "",
    province:
      matchProvinceName(get(/(?:จังหวัด|จ\.)\s*([^\s,]+)/u) || get(/(กรุงเทพมหานคร|กรุงเทพฯ?)/u)) ??
      matchProvinceName(englishProvince) ??
      "",
  }
}
