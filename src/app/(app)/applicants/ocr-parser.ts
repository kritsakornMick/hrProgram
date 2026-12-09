import {
  CAR_LICENSE_TYPES,
  EDUCATION_LEVELS,
  LANGUAGES,
  MILITARY_STATUSES,
  NAME_TITLES,
  matchProvinceName,
} from "./options"
import { composeApplicantAddress } from "./compose"
import type { ApplicantFormInput } from "./schema"

export type ApplicantOcrFields = Partial<
  Pick<
    ApplicantFormInput,
    | "titleTh"
    | "firstNameTh"
    | "lastNameTh"
    | "firstNameEn"
    | "lastNameEn"
    | "nationalId"
    | "idCardIssuedAt"
    | "idCardExpiresAt"
    | "licenseIssuedAt"
    | "licenseExpiresAt"
    | "birthDate"
    | "ethnicity"
    | "nationality"
    | "religion"
    | "militaryStatus"
    | "addressNo"
    | "currentAddress"
    | "moo"
    | "subdistrict"
    | "district"
    | "province"
    | "maritalStatus"
    | "siblingsCount"
    | "birthOrder"
    | "childrenCount"
    | "fatherName"
    | "motherName"
    | "spouseName"
    | "spousePhone"
    | "livingWith"
    | "residencePhone"
    | "mobilePhone"
    | "homePhone"
    | "emergencyContactName"
    | "emergencyContactRelation"
    | "emergencyContactPhone"
    | "weightKg"
    | "heightCm"
    | "carLicenseType"
    | "hasCarLicense"
    | "hasMotorcycleLicense"
    | "educationLevel"
    | "lastInstitution"
    | "institutionProvince"
    | "gpa"
    | "major"
    | "graduationYear"
    | "languageSkills"
    | "lastEmployer"
    | "lastPosition"
    | "lastSalary"
    | "lastWorkDuration"
    | "leavingReason"
  >
>

export type ApplicantOcrResult = {
  fields: ApplicantOcrFields
  documents: { label: string; text: string }[]
}

export type ApplicantOcrDocumentText = {
  label: string
  text: string
  isIdCard?: boolean
  kind?: string
}

type ApplicantOcrTextField = Exclude<keyof ApplicantOcrFields, "hasCarLicense" | "hasMotorcycleLicense">

const HOUSE_REGISTRATION_PATTERN =
  /สำเนาทะเบียนบ้าน|ท\.?\s*ร\.?\s*14|เลขรหัสประจำบ้าน|รายการบุคคลในบ้าน|เจ้าบ้าน|ย้ายเข้า|ย้ายออก/u

const NON_ID_CARD_DOCUMENT_PATTERNS = [
  /ทะเบียนบ้าน|ท\.?\s*ร\.?\s*14|เลขรหัสประจำบ้าน|รายการบุคคลในบ้าน|เจ้าบ้าน|ย้ายเข้า|ย้ายออก/u,
  /ใบสำคัญแสดงการตรวจเลือก|สด\.?\s*43|สด\.?\s*9|ผ่านการเกณฑ์ทหาร|ยกเว้นการเกณฑ์ทหาร/u,
  /ใบอนุญาตขับ(?:ขี่)?รถ|driving\s+licen[cs]e/iu,
  /ใบปริญญา|ปริญญาบัตร|หนังสือรับรองวุฒิ|ระเบียนแสดงผลการเรียน|transcript|certificate\s+of\s+graduation/iu,
]

// เอกสารทะเบียนบ้านมีข้อมูลของหลายคน จึงดึงเฉพาะที่อยู่เท่านั้น ห้ามดึงข้อมูลบุคคล (บิดา มารดา คู่สมรส สัญชาติ ฯลฯ)
const HOUSE_REGISTRATION_ADDRESS_FIELDS = [
  "currentAddress",
  "addressNo",
  "moo",
  "subdistrict",
  "district",
  "province",
] as const

const CLEAR_ID_CARD_HEADER_PATTERNS = [
  /บัตรประจำตัวประชาชน/u,
  /\bthai\s+national\s+id\s+card\b/iu,
]

/**
 * นับเป็นบัตรประชาชนเฉพาะ:
 * 1) ไฟล์ที่อยู่ในช่องบัตรประชาชน (และไม่ใช่เอกสารอื่นชัดเจน)
 * 2) หรือไฟล์ในช่องรูปถ่าย/อื่นๆ ที่มีหัวบัตรชัดเจน ("บัตรประจำตัวประชาชน", "Thai National ID Card")
 * ไม่นับทะเบียนบ้าน วุฒิการศึกษา เอกสารทหาร หรือใบขับขี่
 */
export function looksLikeIdCardDocument(text: string, options?: { isIdCardSlot?: boolean }): boolean {
  const normalized = normalizeThaiDigits(text.normalize("NFC"))
  if (!normalized.trim()) return false
  if (NON_ID_CARD_DOCUMENT_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return false
  }
  const hasHeader = CLEAR_ID_CARD_HEADER_PATTERNS.some((pattern) => pattern.test(normalized))
  if (options?.isIdCardSlot) return true
  return hasHeader
}

function isHouseRegistrationDocument(document: ApplicantOcrDocumentText) {
  if (document.kind === "HOUSE_REGISTRATION") return true
  return HOUSE_REGISTRATION_PATTERN.test(normalizeThaiDigits(document.text.normalize("NFC")))
}

export function parseApplicantOcrDocuments(documents: ApplicantOcrDocumentText[]): ApplicantOcrFields {
  const idCardTexts: string[] = []
  const houseRegistrationTexts: string[] = []
  const otherDocumentTexts: string[] = []

  for (const document of documents) {
    const isIdCardSlot = Boolean(document.isIdCard || document.kind === "ID_CARD")
    if (looksLikeIdCardDocument(document.text, { isIdCardSlot })) {
      idCardTexts.push(document.text)
    } else if (isHouseRegistrationDocument(document)) {
      houseRegistrationTexts.push(`${document.label}\n${document.text}`)
    } else {
      otherDocumentTexts.push(`${document.label}\n${document.text}`)
    }
  }

  // ทะเบียนบ้าน: เอาเฉพาะที่อยู่ ค่าจากบัตรหรือเอกสารอื่นที่ยืนยันแล้วมาก่อนเสมอ
  const houseRegistrationFields: ApplicantOcrFields = {}
  if (houseRegistrationTexts.length > 0) {
    const parsed = parseNonIdDocumentText(houseRegistrationTexts.join("\n\n"))
    for (const key of HOUSE_REGISTRATION_ADDRESS_FIELDS) {
      const value = parsed[key]
      if (value) Object.assign(houseRegistrationFields, { [key]: value })
    }
  }

  const fields: ApplicantOcrFields = {
    ...houseRegistrationFields,
    ...parseApplicantOcrTexts(idCardTexts.join("\n\n"), otherDocumentTexts.join("\n\n")),
  }
  if (documents.some((document) => document.kind === "CAR_LICENSE")) fields.hasCarLicense = true
  if (documents.some((document) => document.kind === "MOTORCYCLE_LICENSE")) fields.hasMotorcycleLicense = true
  return withComposedAddress(fields)
}

/**
 * เอกสารบางฉบับเขียนที่อยู่แยกบรรทัด (บ้านเลขที่/หมู่/ตำบล/อำเภอ/จังหวัด) โดยไม่มีบรรทัด "ที่อยู่"
 * ตอนบันทึก ระบบแยกช่องที่อยู่จาก currentAddress เท่านั้น (ดู toApplicantAddress ใน mapping.ts)
 * จึงต้องประกอบ currentAddress ให้ ไม่งั้นที่อยู่ที่อ่านได้จะหายตอนบันทึก
 * และผู้สมัครจะเห็นที่อยู่ในช่องที่อยู่และแก้ได้ก่อนส่ง
 */
export function withComposedAddress(fields: ApplicantOcrFields): ApplicantOcrFields {
  if (fields.currentAddress?.trim()) return fields
  const currentAddress = composeApplicantAddress({
    addressNo: fields.addressNo,
    moo: fields.moo,
    road: undefined,
    subdistrict: fields.subdistrict,
    district: fields.district,
    province: fields.province,
  })
  return currentAddress ? { ...fields, currentAddress } : fields
}

export function parseApplicantOcrTexts(idCardText: string, resumeText: string): ApplicantOcrFields {
  const hasVerifiedIdCard = idCardText.trim().length > 0 && looksLikeIdCardDocument(idCardText, { isIdCardSlot: true })
  const idCardFields = hasVerifiedIdCard ? parseIdCardText(idCardText) : {}
  const resumeFields = resumeText.trim().length > 0 ? parseNonIdDocumentText(resumeText) : {}

  // ห้ามดึงเลขบัตร ชื่อ หรือวันเกิดจากเอกสารที่ไม่ใช่บัตรประชาชนเด็ดขาด
  // (parseNonIdDocumentText ไม่ดึงฟิลด์เหล่านี้เลย ข้อมูลกลุ่มนี้มาจากบัตรที่ยืนยันแล้วเท่านั้น)
  return {
    ...resumeFields,
    ...idCardFields,
  }
}

function matchCarLicenseType(value: string | undefined) {
  if (!value) return undefined
  const normalized = value.replace(/\s+/g, "").toLowerCase()
  const exact = CAR_LICENSE_TYPES.find((type) => normalized.includes(type.replace(/\s+/g, "").toLowerCase()))
  if (exact) return exact
  if (/ชั่วคราว|temporary|2ปี/u.test(normalized)) return "รถยนต์ส่วนบุคคลชั่วคราว (2 ปี)"
  if (/ตลอดชีพ|lifetime/u.test(normalized)) return "รถยนต์ส่วนบุคคลตลอดชีพ"
  if (/สาธารณะ|public/u.test(normalized)) return "รถยนต์สาธารณะ"
  if (/รถยนต์|รถส่วนบุคคล|privatecar/u.test(normalized)) return "รถยนต์ส่วนบุคคล (5 ปี)"
  const code = value.match(/(?:ท|บ)\s*[.．]?\s*([1-4])/u)?.[1]
  return code ? CAR_LICENSE_TYPES.find((type) => type === `ท.${code}`) : undefined
}

function matchMilitaryStatus(value: string) {
  const normalized = value.replace(/\s+/g, "")
  if (/ไม่ต้องเกณฑ์|เพศหญิง/u.test(normalized)) return MILITARY_STATUSES[4]
  if (/ร\.?ด\.?|นักศึกษาวิชาทหาร/u.test(value)) return MILITARY_STATUSES[1]
  if (/ยกเว้น/u.test(normalized)) return MILITARY_STATUSES[2]
  if (/ผ่านการเกณฑ์|ปลดประจำการ/u.test(normalized)) return MILITARY_STATUSES[0]
  if (/ยังไม่ผ่าน|รอเกณฑ์|ตรวจเลือก/u.test(normalized)) return MILITARY_STATUSES[3]
  return cleanValue(value)
}

function parseIdCardText(text: string): ApplicantOcrFields {
  const fields: ApplicantOcrFields = {}
  const nationalId = extractNationalId(text)
  if (nationalId) fields.nationalId = nationalId

  const thaiName = findLabeledValue(
    text,
    /^(?:ชื่อตัวและชื่อสกุล|ชื่อ-นามสกุล|ชื่อ-สกุล|ชื่อสกุล|ชื่อผู้สมัคร)\s*[:：]?\s*(.*)$/u,
  )
  if (thaiName) Object.assign(fields, splitThaiName(thaiName))

  const englishFirstName = findLabeledValue(text, /^(?:first name|given name)\s*[:：]?\s*(.*)$/i)
  const englishLastName = findLabeledValue(text, /^(?:last name|surname|family name)\s*[:：]?\s*(.*)$/i)
  const englishFullName = findLabeledValue(text, /^(?:english full name|full name|english name|name)\s*[:：]?\s*(.*)$/i)
  const englishNameParts = splitEnglishName(englishFullName)
  if (englishFirstName) fields.firstNameEn = stripEnglishTitle(englishFirstName)
  else if (englishNameParts.first) fields.firstNameEn = englishNameParts.first
  if (englishLastName) fields.lastNameEn = englishLastName
  else if (englishNameParts.last) fields.lastNameEn = englishNameParts.last
  if (englishNameParts.titleTh && !fields.titleTh) fields.titleTh = englishNameParts.titleTh

  setDateField(fields, "birthDate", findLabeledValue(text, /^(?:วันเกิด|เกิดวันที่|date of birth|dob)\s*[:：]?\s*(.*)$/iu))
  setDateField(fields, "idCardIssuedAt", findLabeledValue(text, /^(?:วันออกบัตร|วันที่ออกบัตร|date of issue)\s*[:：]?\s*(.*)$/iu))
  setDateField(fields, "idCardExpiresAt", findLabeledValue(text, /^(?:วันบัตรหมดอายุ|วันหมดอายุ|date of expiry|date of expiration)\s*[:：]?\s*(.*)$/iu))
  setTextField(fields, "nationality", translateNationality(findLabeledValue(text, /^(?:สัญชาติ|nationality)\s*[:：]?\s*(.*)$/iu)))

  const address = findLabeledValue(text, /^(?:ที่อยู่ปัจจุบัน|ที่อยู่ตามทะเบียนบ้าน|ที่อยู่|address)\s*[:：]?\s*(.*)$/iu)
  if (address) {
    fields.currentAddress = translateAddressLabels(address)
    Object.assign(fields, parseAddress(address))
  }
  return fields
}

function parseNonIdDocumentText(text: string): ApplicantOcrFields {
  const fields: ApplicantOcrFields = {}
  const lines = normalizeTextLines(text)

  const licenseType = findLabeledValue(
    text,
    /^(?:ชนิดใบขับขี่รถยนต์|ประเภทใบอนุญาตขับรถยนต์|ชนิดใบอนุญาตขับรถ|ประเภทใบขับขี่|license type|license class)\s*[:：]?\s*(.*)$/iu,
  )
  const matchedLicenseType = matchCarLicenseType(licenseType)
  if (matchedLicenseType) fields.carLicenseType = matchedLicenseType
  setDateField(
    fields,
    "licenseIssuedAt",
    findLabeledValue(
      text,
      /^(?:วันที่ออกใบอนุญาต|วันออกใบอนุญาต|วันที่ออกใบขับขี่|วันออกใบขับขี่|license issue date)\s*[:：]?\s*(.*)$/iu,
    ),
  )
  setDateField(
    fields,
    "licenseExpiresAt",
    findLabeledValue(
      text,
      /^(?:วันหมดอายุใบอนุญาต|วันหมดอายุใบขับขี่|วันสิ้นอายุใบอนุญาต|license expiry date|license expiration date)\s*[:：]?\s*(.*)$/iu,
    ),
  )
  const militaryStatus = findLabeledValue(
    text,
    /^(?:สถานภาพทางทหาร|สถานะทางทหาร|สถานะการเกณฑ์ทหาร|military status)\s*[:：]?\s*(.*)$/iu,
  )
  if (militaryStatus) fields.militaryStatus = matchMilitaryStatus(militaryStatus)

  const phoneLine = findLabeledValue(
    text,
    /^(?:โทรศัพท์มือถือ|เบอร์มือถือ|มือถือ|เบอร์โทรศัพท์|เบอร์โทร|โทรศัพท์|โทร|mobile|cell(?:phone)?|contact number|phone number|phone|telephone|tel)\s*[:：]?\s*(.*)$/iu,
  )
  const phone = normalizePhone(phoneLine)
  if (phone) {
    if (/มือถือ|mobile|cell/i.test(phoneLine ?? "") || phone.length === 10) fields.mobilePhone = phone
    else fields.homePhone = phone
  }

  setTextField(fields, "ethnicity", translateNationality(findLabeledValue(text, /^(?:เชื้อชาติ|ethnicity|race)\s*[:：]?\s*(.*)$/iu)))
  setTextField(fields, "nationality", translateNationality(findLabeledValue(text, /^(?:สัญชาติ|nationality)\s*[:：]?\s*(.*)$/iu)))
  setTextField(fields, "religion", translateReligion(findLabeledValue(text, /^(?:ศาสนา|religion)\s*[:：]?\s*(.*)$/iu)))
  setTextField(
    fields,
    "maritalStatus",
    translateMaritalStatus(findLabeledValue(text, /^(?:สถานภาพสมรส|สถานภาพ|marital status|marital)\s*[:：]?\s*(.*)$/iu)),
  )

  setTextField(fields, "fatherName", findLabeledValue(text, /^(?:ชื่อบิดา|บิดา|father(?:'s)? name|father)\s*[:：]?\s*(.*)$/iu))
  setTextField(fields, "motherName", findLabeledValue(text, /^(?:ชื่อมารดา|มารดา|mother(?:'s)? name|mother)\s*[:：]?\s*(.*)$/iu))
  setTextField(fields, "spouseName", findLabeledValue(text, /^(?:ชื่อคู่สมรส|คู่สมรส|spouse(?:'s)? name|spouse name)\s*[:：]?\s*(.*)$/iu))
  const spousePhone = normalizePhone(
    findLabeledValue(text, /^(?:โทรศัพท์คู่สมรส|เบอร์คู่สมรส|spouse phone|spouse contact)\s*[:：]?\s*(.*)$/iu),
  )
  if (spousePhone) fields.spousePhone = spousePhone
  setTextField(
    fields,
    "livingWith",
    translateLivingWith(findLabeledValue(text, /^(?:ปัจจุบันพักอยู่กับ|พักอาศัยอยู่กับ|living with|residing with)\s*[:：]?\s*(.*)$/iu)),
  )
  const residencePhone = normalizePhone(
    findLabeledValue(text, /^(?:โทรศัพท์ที่พัก|เบอร์ที่พัก|residence phone)\s*[:：]?\s*(.*)$/iu),
  )
  if (residencePhone) fields.residencePhone = residencePhone
  const homePhone = normalizePhone(findLabeledValue(text, /^(?:โทรศัพท์บ้าน|home phone|landline)\s*[:：]?\s*(.*)$/iu))
  if (homePhone) fields.homePhone = homePhone
  setCountField(fields, "siblingsCount", findLabeledValue(text, /^(?:จำนวนพี่น้อง|พี่น้องทั้งหมด|number of siblings|siblings)\s*[:：]?\s*(.*)$/iu))
  setCountField(fields, "birthOrder", findLabeledValue(text, /^(?:เป็นคนที่|ลำดับที่ในพี่น้อง|birth order|birth position)\s*[:：]?\s*(.*)$/iu))
  setCountField(fields, "childrenCount", findLabeledValue(text, /^(?:จำนวนบุตร|จำนวนลูก|number of children|children)\s*[:：]?\s*(.*)$/iu))

  setTextField(
    fields,
    "emergencyContactName",
    findLabeledValue(text, /^(?:ผู้ติดต่อฉุกเฉิน|ชื่อผู้ติดต่อกรณีฉุกเฉิน|emergency contact name|emergency contact)\s*[:：]?\s*(.*)$/iu),
  )
  setTextField(
    fields,
    "emergencyContactRelation",
    translateEmergencyRelation(findLabeledValue(text, /^(?:ความสัมพันธ์|ความสัมพันธ์ผู้ติดต่อฉุกเฉิน|emergency contact relationship|relationship)\s*[:：]?\s*(.*)$/iu)),
  )
  const emergencyPhone = normalizePhone(
    findLabeledValue(text, /^(?:โทรศัพท์ผู้ติดต่อฉุกเฉิน|เบอร์ฉุกเฉิน|emergency contact phone|emergency phone)\s*[:：]?\s*(.*)$/iu),
  )
  if (emergencyPhone) fields.emergencyContactPhone = emergencyPhone

  const address = findLabeledValue(text, /^(?:ที่อยู่ปัจจุบัน|ที่อยู่ตามทะเบียนบ้าน|ที่อยู่|address)\s*[:：]?\s*(.*)$/iu)
  if (address) {
    fields.currentAddress = translateAddressLabels(address)
    Object.assign(fields, parseAddress(address))
  }

  setTextField(fields, "addressNo", findLabeledValue(text, /^(?:เลขที่อยู่|เลขที่|บ้านเลขที่|house no\.?)\s*[:：]?\s*(.*)$/iu))
  setTextField(fields, "moo", findLabeledValue(text, /^(?:หมู่ที่|หมู่|moo)\s*[:：]?\s*(.*)$/iu))
  setTextField(fields, "subdistrict", findLabeledValue(text, /^(?:ตำบล|แขวง|subdistrict|sub-district)\s*[:：]?\s*(.*)$/iu))
  setTextField(fields, "district", findLabeledValue(text, /^(?:อำเภอ|เขต|district)\s*[:：]?\s*(.*)$/iu))

  const province = findLabeledValue(text, /^(?:จังหวัด|province)\s*[:：]?\s*(.*)$/iu)
  const matchedProvince = matchProvinceName(stripAddressPrefix(province))
  if (matchedProvince) fields.province = matchedProvince

  const degreeLine = lines.find((line) => /\b(?:bachelor|master|doctor(?:ate|al)?|associate)\b/iu.test(line))
  const educationLevel =
    findLabeledValue(text, /^(?:ระดับการศึกษา|วุฒิการศึกษา|education level|degree)\s*[:：]?\s*(.*)$/iu) ??
    degreeLine
  const matchedEducation = matchEducationLevel(educationLevel)
  if (matchedEducation) fields.educationLevel = matchedEducation

  const institution =
    findLabeledValue(text, /^(?:ชื่อสถานศึกษา|สถานศึกษา|มหาวิทยาลัย|โรงเรียน|institution|university|school)\s*[:：]?\s*(.*)$/iu) ??
    inferInstitution(lines)
  setTextField(fields, "lastInstitution", institution)
  const institutionProvince = findLabeledValue(text, /^(?:จังหวัดที่ตั้งสถานศึกษา|institution province)\s*[:：]?\s*(.*)$/iu)
  const matchedInstitutionProvince = matchProvinceName(institutionProvince) ?? inferInstitutionProvince(institution)
  if (matchedInstitutionProvince) fields.institutionProvince = matchedInstitutionProvince
  setTextField(
    fields,
    "major",
    translateMajor(
      findLabeledValue(text, /^(?:สาขาวิชา|วิชาเอก|major|field of study)\s*[:：]?\s*(.*)$/iu) ??
        inferMajorFromDegree(degreeLine),
    ),
  )
  setTextField(
    fields,
    "languageSkills",
    matchLanguage(findLabeledValue(text, /^(?:ความสามารถด้านภาษา|ภาษา|languages?|language skills?)\s*[:：]?\s*(.*)$/iu)),
  )

  const gpaLine = findLabeledValue(text, /^(?:เกรดเฉลี่ย|gpa)\s*[:：]?\s*(.*)$/iu)
  const gpa =
    text.match(/\b(?:current\s+)?gpa\s*[:：=]?\s*([0-4](?:\.\d{1,2})?)/iu)?.[1] ??
    gpaLine?.replace(/,/g, "").match(/(?:^|\s)([0-4](?:\.\d{1,2})?)(?:\s|$)/)?.[1]
  if (gpa) fields.gpa = gpa

  const graduationYearValue = findLabeledValue(
    text,
    /^(?:ปีที่สำเร็จการศึกษา|ปีที่จบการศึกษา|ปีจบ|graduation year|year of graduation|year graduated|expected graduation)\s*[:：]?\s*(.*)$/iu,
  )
  const graduationYear =
    graduationYearValue?.match(/\b(?:19|20|25)\d{2}\b/)?.[0] ??
    text.match(/\b(?:expected\s+graduation|graduation year|year of graduation|year graduated)\b[^0-9]{0,24}((?:19|20|25)\d{2})/iu)?.[1]
  if (graduationYear) {
    const year = Number(graduationYear)
    fields.graduationYear = String(year > 2400 ? year : year + 543)
  }

  setTextField(
    fields,
    "lastEmployer",
    findLabeledValue(text, /^(?:บริษัทล่าสุด|นายจ้างล่าสุด|สถานที่ทำงานล่าสุด|บริษัท|employer|company)\s*[:：]?\s*(.*)$/iu),
  )
  setTextField(
    fields,
    "lastPosition",
    translateJobTitle(findLabeledValue(text, /^(?:ตำแหน่งงานล่าสุด|ตำแหน่งงาน|ตำแหน่ง|job title|position|role)\s*[:：]?\s*(.*)$/iu)),
  )
  const salary = findLabeledValue(text, /^(?:เงินเดือนล่าสุด|เงินเดือน|salary)\s*[:：]?\s*(.*)$/iu)
    ?.replace(/,/g, "")
    .match(/\d+(?:\.\d{1,2})?/)?.[0]
  if (salary && Number(salary) >= 0) fields.lastSalary = salary
  setTextField(
    fields,
    "lastWorkDuration",
    findLabeledValue(text, /^(?:ระยะเวลาทำงาน|อายุงาน|work duration|duration)\s*[:：]?\s*(.*)$/iu),
  )
  const weight = findLabeledValue(text, /^(?:น้ำหนัก|weight)\s*[:：]?\s*(.*)$/iu)?.match(/\d+(?:\.\d{1})?/)?.[0]
  if (weight && Number(weight) >= 20 && Number(weight) <= 300) fields.weightKg = weight
  const height = findLabeledValue(text, /^(?:ส่วนสูง|height)\s*[:：]?\s*(.*)$/iu)?.match(/\d+(?:\.\d{1})?/)?.[0]
  if (height && Number(height) >= 100 && Number(height) <= 250) fields.heightCm = height
  setTextField(
    fields,
    "leavingReason",
    translateLeavingReason(findLabeledValue(text, /^(?:สาเหตุที่ออก|เหตุผลที่ลาออก|reason for leaving)\s*[:：]?\s*(.*)$/iu)),
  )

  return fields
}

function normalizeTextLines(text: string) {
  return normalizeThaiDigits(text.normalize("NFC"))
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
}

function inferInstitution(lines: string[]) {
  return lines.find(
    (line) => line.length <= 180 && /\b(?:university|college|institute|polytechnic)\b/iu.test(line),
  )
}

function inferInstitutionProvince(institution: string | undefined) {
  if (!institution) return undefined
  const location = institution
    .split(",")
    .slice(1)
    .join(",")
    .replace(/\s+(?:campus|branch)\b.*$/iu, "")
    .replace(/\s*\([^)]*\)\s*$/u, "")
    .trim()
  return matchProvinceName(location)
}

function inferMajorFromDegree(line: string | undefined) {
  return line?.match(
    /\b(?:bachelor|master|doctor(?:ate|al)?|associate)(?:'s)?(?:\s+of\s+[^|,;]+?)?\s+in\s+(.+?)(?=\s*(?:\||;|,|\bexpected\s+graduation\b|\bcurrent\s+gpa\b|$))/iu,
  )?.[1]?.trim()
}

function findLabeledValue(text: string, label: RegExp): string | undefined {
  const lines = normalizeTextLines(text)

  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(label)
    if (!match) continue
    const inline = cleanValue(match[1] ?? "")
    if (inline) return inline
    const next = lines.slice(index + 1).find(Boolean)
    if (next && !isLikelyLabel(next)) return cleanValue(next)
  }
  return undefined
}

function isLikelyLabel(line: string) {
  return /^(?:เลขประจำตัว|ชื่อตัวและชื่อสกุล|ชื่อ-นามสกุล|ชื่อ-สกุล|ชื่อสกุล|ชื่อผู้สมัคร|ชื่อ|วันเกิด|เกิดวันที่|วันออกบัตร|วันที่ออกบัตร|วันบัตรหมดอายุ|วันหมดอายุ|วันที่ออกใบอนุญาต|วันที่ออกใบขับขี่|วันออกใบขับขี่|วันหมดอายุใบอนุญาต|วันหมดอายุใบขับขี่|ชนิดใบขับขี่|ประเภทใบอนุญาตขับรถ|สถานภาพทางทหาร|สถานะทางทหาร|ที่อยู่ปัจจุบัน|ที่อยู่ตามทะเบียนบ้าน|ที่อยู่|address|(?:english\s+)?(?:full\s+)?name|applicant name|candidate name|first name|given name|last name|surname|family name|date of birth|dob|date of issue|date of expiry|date of expiration|nationality|ethnicity|race|religion|marital status|military status|license type|license class|father|mother|spouse|living with|residing with|mobile|phone|telephone|tel|contact number|home phone|residence phone|emergency contact|number of siblings|siblings|number of children|children|ตำบล|แขวง|อำเภอ|เขต|จังหวัด|ระดับการศึกษา|วุฒิการศึกษา|education level|degree|ชื่อสถานศึกษา|สถานศึกษา|institution|university|school|สาขาวิชา|major|gpa|เงินเดือน|salary)/iu.test(line)
}

function cleanValue(value: string) {
  return value.replace(/^[\s:：|–-]+|[\s|]+$/g, "").trim()
}

function normalizeThaiDigits(value: string) {
  return value.replace(/[๐-๙]/g, (digit) => String("๐๑๒๓๔๕๖๗๘๙".indexOf(digit)))
}

function extractNationalId(text: string): string | undefined {
  const normalized = normalizeThaiDigits(text.normalize("NFC"))
  const labeled = normalized.match(
    /(?:เลขประจำตัวประชาชน|เลขประจำตัว|บัตรประชาชน|identification\s*(?:no\.?|number)?|id\s*(?:no\.?|number)?)\D{0,24}((?:\d[\s-]*){13})/iu,
  )
  const candidates = [
    ...(labeled ? [labeled[1]] : []),
    ...[...normalized.matchAll(/(?:^|\D)((?:\d[\s-]*){13})(?!\d)/gu)].map((match) => match[1]),
  ]
  for (const candidate of candidates) {
    const digits = candidate.replace(/\D/g, "")
    if (isValidThaiNationalId(digits)) return digits
  }
  return undefined
}

function isValidThaiNationalId(value: string) {
  if (!/^[1-8]\d{12}$/.test(value)) return false
  const sum = [...value.slice(0, 12)].reduce((total, digit, index) => total + Number(digit) * (13 - index), 0)
  return (11 - (sum % 11)) % 10 === Number(value[12])
}

function splitThaiName(value: string): Pick<ApplicantOcrFields, "titleTh" | "firstNameTh" | "lastNameTh"> {
  const name = cleanValue(value).replace(/\s+/g, " ")
  const title = NAME_TITLES.find((item) => name.startsWith(item.th))
  const withoutTitle = title ? name.slice(title.th.length).trim() : name
  const [firstNameTh = "", ...lastNameParts] = withoutTitle.split(/\s+/)
  return {
    ...(title ? { titleTh: title.th } : {}),
    ...(firstNameTh ? { firstNameTh } : {}),
    ...(lastNameParts.length ? { lastNameTh: lastNameParts.join(" ") } : {}),
  }
}

function splitEnglishName(value: string | undefined) {
  const rawName = (value ?? "").replace(/\s+/g, " ").trim()
  const titleMatch = /^(mr|mrs|miss|ms)\.?\s+/i.exec(rawName)
  const titleTh =
    titleMatch?.[1].toLowerCase() === "ms"
      ? "นางสาว"
      : NAME_TITLES.find((title) => title.en.toLowerCase().replace(/\.$/, "") === titleMatch?.[1].toLowerCase())?.th
  const name = stripEnglishTitle(rawName).replace(/\s+/g, " ").trim()
  const [first = "", ...lastParts] = name.split(/\s+/)
  return { titleTh, first, last: lastParts.join(" ") }
}

function stripEnglishTitle(value: string | undefined) {
  return (value ?? "").replace(/^(?:mr|mrs|miss|ms)\.?\s+/i, "").trim()
}

function setDateField<
  K extends "birthDate" | "idCardIssuedAt" | "idCardExpiresAt" | "licenseIssuedAt" | "licenseExpiresAt",
>(
  fields: ApplicantOcrFields,
  key: K,
  value: string | undefined,
) {
  const date = value ? parseDate(value) : undefined
  if (date) fields[key] = date
}

function parseDate(value: string): string | undefined {
  const text = normalizeThaiDigits(value.normalize("NFC"))
    .replace(/พ\.?\s*ศ\.?|ค\.?\s*ศ\.?/giu, " ")
    .replace(/\s+/g, " ")
    .trim()

  const numeric = text.match(/(\d{1,4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{2,4})/)
  if (numeric) {
    const [first, second, third] = numeric.slice(1).map(Number)
    const yearFirst = first > 31
    return makeIsoDate(yearFirst ? first : third, yearFirst ? second : second, yearFirst ? third : first)
  }

  const monthFirst = text.match(/([A-Za-z.]+)\s+(\d{1,2})(?:st|nd|rd|th)?[,]?\s+(\d{2,4})/iu)
  if (monthFirst) {
    const month = monthNumber(monthFirst[1])
    return month ? makeIsoDate(Number(monthFirst[3]), month, Number(monthFirst[2])) : undefined
  }

  const named = text.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([ก-๙A-Za-z.]+)\s+(\d{2,4})/iu)
  if (!named) return undefined
  const month = monthNumber(named[2])
  return month ? makeIsoDate(Number(named[3]), month, Number(named[1])) : undefined
}

function monthNumber(value: string) {
  const month = value.toLowerCase().replace(/\./g, "")
  const thaiMonths = [
    ["มกราคม", "01"], ["มกร", "01"], ["ม.ค", "01"],
    ["กุมภาพันธ์", "02"], ["กุมภา", "02"], ["ก.พ", "02"],
    ["มีนาคม", "03"], ["มี.ค", "03"],
    ["เมษายน", "04"], ["เม.ย", "04"],
    ["พฤษภาคม", "05"], ["พ.ค", "05"],
    ["มิถุนายน", "06"], ["มิ.ย", "06"],
    ["กรกฎาคม", "07"], ["ก.ค", "07"],
    ["สิงหาคม", "08"], ["ส.ค", "08"],
    ["กันยายน", "09"], ["ก.ย", "09"],
    ["ตุลาคม", "10"], ["ต.ค", "10"],
    ["พฤศจิกายน", "11"], ["พ.ย", "11"],
    ["ธันวาคม", "12"], ["ธ.ค", "12"],
  ] as const
  const thai = thaiMonths.find(([name]) => month.includes(name.replace(/\./g, "")))
  if (thai) return Number(thai[1])

  const englishMonths = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
  const englishIndex = englishMonths.findIndex((name) => month.startsWith(name))
  return englishIndex >= 0 ? englishIndex + 1 : undefined
}

function makeIsoDate(rawYear: number, month: number, day: number) {
  const year = rawYear > 2400 ? rawYear - 543 : rawYear < 100 ? rawYear + 2000 : rawYear
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return undefined
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function parseAddress(address: string): Partial<ApplicantOcrFields> {
  const result: Partial<ApplicantOcrFields> = {}
  const matchers = [
    ["addressNo", /(?:บ้านเลขที่|เลขที่)\s*([\d/.-]+)/u],
    ["moo", /(?:หมู่(?:ที่)?|ม\.)\s*([\d๐-๙]+)/u],
    ["subdistrict", /(?:ตำบล|ต\.|แขวง)\s*([^\s,]+)/u],
    ["district", /(?:อำเภอ|อ\.|เขต)\s*([^\s,]+)/u],
  ] as const
  for (const [field, pattern] of matchers) {
    const value = address.match(pattern)?.[1]
    if (value) result[field] = normalizeThaiDigits(value)
  }
  const englishDistrict =
    address.match(/\b([A-Za-z][A-Za-z .'-]+?)\s+(?:district|amphoe|amphur)\b/iu)?.[1] ??
    address.match(/\b(?:district|amphoe|amphur)\s+(?:of\s+)?([^,]+)/iu)?.[1]
  if (englishDistrict) result.district = englishDistrict.trim()

  const province =
    address.match(/(?:จังหวัด|จ\.)\s*([^\s,]+)/u)?.[1] ??
    address.match(/\b(?:province|changwat)\s+(?:of\s+)?([^,]+)/iu)?.[1] ??
    address.match(/\b([A-Za-z][A-Za-z .'-]+?)\s+province\b/iu)?.[1]
  const matchedProvince = matchProvinceName(stripAddressPrefix(province))
  if (matchedProvince) result.province = matchedProvince
  return result
}

function stripAddressPrefix(value: string | undefined) {
  return (value ?? "").replace(/^(?:จังหวัด|จ\.)\s*/u, "").trim()
}

function normalizePhone(value: string | undefined) {
  if (!value) return undefined
  let digits = normalizeThaiDigits(value).replace(/[Oo]/g, "0").replace(/\D/g, "")
  if (digits.startsWith("66") && digits.length === 11) digits = `0${digits.slice(2)}`
  return /^0\d{8,9}$/.test(digits) ? digits : undefined
}

function matchEducationLevel(value: string | undefined) {
  if (!value) return undefined
  const normalized = value.toLowerCase()
  const aliases: [RegExp, (typeof EDUCATION_LEVELS)[number]][] = [
    [/ปริญญาเอก|ph\.?d|doctor(?:ate|al)|doctor of philosophy/i, "ปริญญาเอก"],
    [/ปริญญาโท|master/i, "ปริญญาโท"],
    [/ปริญญาตรี|bachelor/i, "ปริญญาตรี"],
    [/ปวส|higher vocational|vocational diploma/i, "ปวส."],
    [/อนุปริญญา|associate/i, "อนุปริญญา"],
    [/ปวช|vocational certificate|vocational education/i, "ปวช."],
    [/ม\.?\s*6|มัธยมศึกษาตอนปลาย|senior high|high school|secondary school/i, "ม.6"],
    [/ม\.?\s*3|มัธยมศึกษาตอนต้น|junior high|lower secondary/i, "ม.3"],
    [/ป\.?\s*6|ประถมศึกษา|elementary|primary school/i, "ป.6"],
  ]
  const alias = aliases.find(([pattern]) => pattern.test(normalized))
  if (alias) return alias[1]
  return matchOption(value, EDUCATION_LEVELS)
}

function matchLanguage(value: string | undefined) {
  if (!value) return undefined
  const aliases: [RegExp, (typeof LANGUAGES)[number]][] = [
    [/\benglish\b|\beng\b/iu, "อังกฤษ"],
    [/\bthai\b/iu, "ไทย"],
    [/\bchinese\b/iu, "จีน"],
    [/\bjapanese\b/iu, "ญี่ปุ่น"],
    [/\bkorean\b/iu, "เกาหลี"],
    [/\bburmese\b|\bmyanmar\b/iu, "เมียนมา"],
    [/\blao\b|\blaotian\b/iu, "ลาว"],
    [/\bkhmer\b|\bcambodian\b/iu, "กัมพูชา"],
  ]
  return aliases.find(([pattern]) => pattern.test(value))?.[1] ?? matchOption(value, LANGUAGES) ?? cleanValue(value)
}

function translateNationality(value: string | undefined) {
  return translateKnownValue(value, {
    thai: "ไทย",
    thailand: "ไทย",
    "thai national": "ไทย",
    lao: "ลาว",
    laotian: "ลาว",
    laos: "ลาว",
    burmese: "เมียนมา",
    myanmar: "เมียนมา",
    cambodian: "กัมพูชา",
    cambodia: "กัมพูชา",
    khmer: "กัมพูชา",
    vietnamese: "เวียดนาม",
    vietnam: "เวียดนาม",
    chinese: "จีน",
    china: "จีน",
    other: "อื่นๆ",
  })
}

function translateReligion(value: string | undefined) {
  return translateKnownValue(value, {
    buddhist: "พุทธ",
    buddhism: "พุทธ",
    christian: "คริสต์",
    christianity: "คริสต์",
    muslim: "อิสลาม",
    islam: "อิสลาม",
    hindu: "ฮินดู",
    hinduism: "ฮินดู",
    sikh: "ซิกข์",
    sikhism: "ซิกข์",
    none: "ไม่นับถือศาสนา",
    "no religion": "ไม่นับถือศาสนา",
    atheist: "ไม่นับถือศาสนา",
    other: "อื่นๆ",
  })
}

function translateMaritalStatus(value: string | undefined) {
  return translateKnownValue(value, {
    single: "โสด",
    unmarried: "โสด",
    married: "สมรส",
    divorced: "หย่าร้าง",
    widowed: "หม้าย",
    widow: "หม้าย",
    widower: "หม้าย",
    separated: "แยกกันอยู่",
  })
}

function translateLivingWith(value: string | undefined) {
  return translateKnownValue(value, {
    parents: "บิดามารดา",
    "father and mother": "บิดามารดา",
    spouse: "คู่สมรส",
    husband: "คู่สมรส",
    wife: "คู่สมรส",
    alone: "อยู่คนเดียว",
    relatives: "ญาติ",
    relative: "ญาติ",
  })
}

function translateEmergencyRelation(value: string | undefined) {
  return translateKnownValue(value, {
    father: "บิดา",
    mother: "มารดา",
    brother: "พี่",
    sister: "พี่",
    sibling: "พี่น้อง",
    spouse: "คู่สมรส",
    husband: "คู่สมรส",
    wife: "คู่สมรส",
    child: "บุตร",
    son: "บุตร",
    daughter: "บุตร",
    relative: "ญาติ",
    friend: "เพื่อน",
    other: "อื่นๆ",
  })
}

function translateMajor(value: string | undefined) {
  return translateKnownValue(value, {
    "computer science": "วิทยาการคอมพิวเตอร์",
    "information technology": "เทคโนโลยีสารสนเทศ",
    "computer engineering": "วิศวกรรมคอมพิวเตอร์",
    "business administration": "บริหารธุรกิจ",
    accounting: "บัญชี",
    marketing: "การตลาด",
    "human resources": "ทรัพยากรบุคคล",
    "logistics management": "การจัดการโลจิสติกส์",
    "supply chain management": "การจัดการห่วงโซ่อุปทาน",
    "electrical engineering": "วิศวกรรมไฟฟ้า",
    "mechanical engineering": "วิศวกรรมเครื่องกล",
    "civil engineering": "วิศวกรรมโยธา",
    "communication arts": "นิเทศศาสตร์",
    "english language": "ภาษาอังกฤษ",
    "public administration": "รัฐประศาสนศาสตร์",
  })
}

function translateJobTitle(value: string | undefined) {
  return translateKnownValue(value, {
    "software developer": "นักพัฒนาซอฟต์แวร์",
    "software engineer": "วิศวกรซอฟต์แวร์",
    "cybersecurity analyst": "นักวิเคราะห์ความมั่นคงปลอดภัยไซเบอร์",
    "security analyst": "นักวิเคราะห์ความปลอดภัย",
    "it support": "เจ้าหน้าที่สนับสนุนไอที",
    "project manager": "ผู้จัดการโครงการ",
    "business analyst": "นักวิเคราะห์ธุรกิจ",
    accountant: "นักบัญชี",
    driver: "พนักงานขับรถ",
    "delivery driver": "พนักงานขับรถ",
    "warehouse worker": "พนักงานคลังสินค้า",
    "warehouse staff": "พนักงานคลังสินค้า",
    administrator: "ธุรการ",
    housekeeper: "แม่บ้าน",
  })
}

function translateLeavingReason(value: string | undefined) {
  return translateKnownValue(value, {
    "contract ended": "หมดสัญญาจ้าง",
    "seeking career advancement": "ต้องการความก้าวหน้า",
    "career advancement": "ต้องการความก้าวหน้า",
    "better compensation": "ค่าตอบแทนไม่เหมาะสม",
    relocation: "ย้ายที่อยู่",
    "health reasons": "ปัญหาสุขภาพ",
    "family reasons": "ปัญหาครอบครัว",
    "company closed": "บริษัทเลิกกิจการ/เลิกจ้าง",
    "further studies": "ศึกษาต่อ",
    "currently employed": "ยังทำงานอยู่",
  })
}

function translateAddressLabels(value: string) {
  return value
    .replace(/\b(?:house no\.?|house number)\s*([\w/-]+)/giu, "บ้านเลขที่ $1")
    .replace(/\bmoo\.?\s*(\d+)/giu, "หมู่ $1")
    .replace(/\b(?:road|rd\.?)\s+(.+?)(?=,\s*|\s+(?:tambon|tambol|subdistrict|sub-district|district|amphoe|amphur|province)\b|$)/giu, "ถนน $1")
    .replace(/\b(?:tambon|tambol|subdistrict|sub-district)\s+(.+?)(?=,\s*|\s+(?:district|amphoe|amphur|province)\b|$)/giu, "ตำบล $1")
    .replace(/\b(?:district|amphoe|amphur)\s+of\s+([^,]+)/giu, "อำเภอ $1")
    .replace(/\b([A-Za-z][A-Za-z .'-]+?)\s+(?:district|amphoe|amphur)\b/giu, "อำเภอ $1")
    .replace(/\bprovince\s+of\s+([^,]+)/giu, (_match, name: string) => `จังหวัด${matchProvinceName(name) ?? name.trim()}`)
    .replace(/\b([A-Za-z][A-Za-z .'-]+?)\s+province\b/giu, (_match, name: string) => `จังหวัด${matchProvinceName(name) ?? name.trim()}`)
}

function translateKnownValue(value: string | undefined, aliases: Record<string, string>) {
  if (!value) return undefined
  const normalized = value.toLocaleLowerCase().replace(/[^a-z0-9 ]/gu, "").replace(/\s+/g, " ").trim()
  return aliases[normalized] ?? cleanValue(value)
}

function setCountField<K extends "siblingsCount" | "birthOrder" | "childrenCount">(
  fields: ApplicantOcrFields,
  key: K,
  value: string | undefined,
) {
  const count = value ? normalizeThaiDigits(value).match(/^\s*(\d+)\b/u)?.[1] : undefined
  if (count && Number(count) <= 50) fields[key] = count
}

function matchOption<T extends string>(value: string | undefined, options: readonly T[]): T | undefined {
  if (!value) return undefined
  const normalized = value.replace(/\s+/g, "").toLocaleLowerCase()
  return options.find((option) => option.replace(/\s+/g, "").toLocaleLowerCase() === normalized)
}

function setTextField(fields: ApplicantOcrFields, key: ApplicantOcrTextField, value: string | undefined) {
  if (value?.trim()) Object.assign(fields, { [key]: cleanValue(value) })
}