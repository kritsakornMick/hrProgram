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
import { matchProvinceName, PROVINCES } from "./options"
import { emptyApplicant, type ApplicantInput } from "./schema"

type StoredAddress = Pick<Applicant, "currentAddress" | "addressNo" | "moo" | "road" | "subdistrict" | "district" | "province">

function displayedAddress(applicant: StoredAddress) {
  return applicant.currentAddress || composeApplicantAddress(applicant)
}

export function toApplicantAddress(value: string, previous?: StoredAddress): StoredAddress {
  const currentAddress = value.trim() || null
  // ใบสมัครเก่าอาจมีเฉพาะช่องแยก จึงเทียบกับที่อยู่เดียวกับที่แสดงในฟอร์ม
  const parts = previous && displayedAddress(previous).trim() === (currentAddress ?? "")
    ? previous
    : emptyToNull(splitApplicantAddress(value))
  const { addressNo, moo, road, subdistrict, district, province } = parts
  return { currentAddress, addressNo, moo, road, subdistrict, district, province }
}

/** แปลงข้อมูลจากฟอร์ม (string) เป็นข้อมูลสำหรับบันทึก (ตัวเลข/วันที่/null) */
export function toApplicantData(d: ApplicantInput, previousAddress?: StoredAddress) {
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

  return {
    ...emptyToNull(columns),
    ...toApplicantAddress(currentAddress, previousAddress),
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
    currentAddress: displayedAddress(applicant),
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

/** กรุงเทพฯ เขียนได้หลายแบบ (ไม่จับคำที่ขึ้นต้นด้วยกรุงเทพแต่เป็นชื่ออื่น เช่น ถนนกรุงเทพกรีฑา) */
const BANGKOK = "(?:กรุงเทพ(?:มหานคร|ฯ)?|กทม\\.?)(?![ก-๙-])"
const POSTAL_CODE = "[\\d๐-๙]{5}(?![\\d๐-๙])"
const BANGKOK_ANYWHERE = new RegExp(BANGKOK, "u")
const TRAILING_POSTAL_CODE = new RegExp(`(?<=[ก-๙A-Za-z.,\\s])[\\s,]*${POSTAL_CODE}$`, "u")
/** จังหวัดที่เขียนท้ายที่อยู่โดยไม่มีคำว่า จังหวัด/จ. เช่น "อ.เมือง เชียงใหม่" (ไม่นับชื่อที่มีคำนำหน้าอื่นอยู่แล้ว เช่น "อ. พระนครศรีอยุธยา") */
const TRAILING_PROVINCE = new RegExp(
  `(?<!ถนน|ถ\\.|ตำบล|ต\\.|แขวง|อำเภอ|อ\\.|เขต)[\\s,]+(${PROVINCES.join("|")})$`,
  "u",
)
/** จุดจบของชื่อแขวง/ตำบล และเขต/อำเภอ: คำนำหน้าส่วนถัดไป กรุงเทพฯ รหัสไปรษณีย์ หรือลูกน้ำ */
const AREA_END = `\\s*(?:อำเภอ|อ\\.|จังหวัด|จ\\.|${BANGKOK}|${POSTAL_CODE}|,|$)|\\s+เขต`
const SUBDISTRICT = new RegExp(`(?:ตำบล|ต\\.)\\s*(.+?)(?=${AREA_END})`, "u")
/** แขวงตามด้วยเขตเสมอ จึงรับแบบเขียนติดกันได้ เช่น "แขวงสีลมเขตบางรัก" */
const BANGKOK_SUBDISTRICT = new RegExp(`แขวง\\s*(.+?)(?=\\s*เขต|${AREA_END})`, "u")
const BANGKOK_DISTRICT = new RegExp(`เขต\\s*(.+?)(?=${AREA_END})`, "u")
const DISTRICT = new RegExp(`(?:อำเภอ|อ\\.)\\s*(.+?)(?=${AREA_END})`, "u")
const ROAD = new RegExp(
  `(?:ถนน|ถ\\.)\\s*(.+?)(?=\\s+(?:ตำบล|ต\\.|แขวง|อำเภอ|อ\\.|เขต|จังหวัด|จ\\.|${BANGKOK}|${POSTAL_CODE})|,|$)`,
  "u",
)

function splitApplicantAddress(value: string) {
  const address = value.normalize("NFC").replace(/\s+/g, " ").trim()
  // ตัดรหัสไปรษณีย์ แล้วตัดจังหวัดท้ายที่อยู่ ก่อนแยกส่วนที่เหลือ
  const withoutPostalCode = address.replace(TRAILING_POSTAL_CODE, "")
  const trailingProvince = withoutPostalCode.match(TRAILING_PROVINCE)?.[1]
  const areas = withoutPostalCode.replace(TRAILING_PROVINCE, "")
  const get = (pattern: RegExp, text = areas) => text.match(pattern)?.[1]?.trim() ?? ""
  const englishDistrict =
    address.match(/\b([A-Za-z][A-Za-z .'-]+?)\s+(?:district|amphoe|amphur)\b/iu)?.[1] ??
    address.match(/\b(?:district|amphoe|amphur)\s+(?:of\s+)?([^,]+)/iu)?.[1]
  const englishProvince =
    address.match(/\b(?:province|changwat)\s+(?:of\s+)?([^,]+)/iu)?.[1] ??
    address.match(/\b([A-Za-z][A-Za-z .'-]+?)\s+province\b/iu)?.[1]
  return {
    addressNo: get(/(?:บ้านเลขที่|เลขที่)\s*([\d๐-๙/.-]+)/u, address) || address.match(/^([\d๐-๙]+(?:\/[\d๐-๙]+)?)/u)?.[1] || "",
    moo: get(/(?:หมู่(?:ที่)?|(?<!กท)ม\.)\s*([\d๐-๙]+)/u),
    road: get(ROAD),
    subdistrict: get(BANGKOK_SUBDISTRICT) || get(SUBDISTRICT),
    district: get(DISTRICT) || get(BANGKOK_DISTRICT) || englishDistrict?.trim() || "",
    province:
      matchProvinceName(get(/(?:จังหวัด|จ\.)\s*([^\s,]+)/u, address)) ??
      trailingProvince ??
      (BANGKOK_ANYWHERE.test(address) ? "กรุงเทพมหานคร" : undefined) ??
      matchProvinceName(englishProvince) ??
      matchProvinceName(withoutPostalCode.split(",").at(-1)) ??
      "",
  }
}
