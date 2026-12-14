import { AssignmentDocument } from "@/app/(app)/assignment-letters/assignment-document"
import { type AssignmentInput, emptyAssignment } from "@/app/(app)/assignment-letters/schema"
import { EmploymentContractDocument } from "@/app/(app)/employment-contracts/employment-contract-document"
import { GuaranteeContractDocument } from "@/app/(app)/guarantee-contracts/guarantee-contract-document"
import { createEmptyGuaranteeContract, type GuaranteeContractInput } from "@/app/(app)/guarantee-contracts/schema"
import type { GuaranteeContractParties } from "@/app/(app)/guarantee-contracts/types"
import type { LetterIssuer } from "@/app/(app)/interview-referrals/placement-letter"
import { ReferralDocument } from "@/app/(app)/interview-referrals/referral-document"
import { emptyReferral, type ReferralInput } from "@/app/(app)/interview-referrals/schema"
import type { ReferralParties } from "@/app/(app)/interview-referrals/types"
import { type AllowanceText, allowancesText, wageUnitShort, wageUnitText } from "@/app/(app)/interviews/wage"
import { A4Frame, A4Sheet, Blank, DocTitle, Signature } from "@/components/document/a4-sheet"
import { DraftNotice } from "@/components/document/draft-notice"
import type { SignatureMode } from "@/components/document/signature-mode"
import { formatThaiDate, formatThaiDateFull, toDateInput } from "@/lib/dates"
import { formatNationalId } from "@/lib/format"
import type { DOCUMENT_TYPES } from "@/lib/menu"
import { SITE } from "@/lib/site"
import { ApplicantApplicationDocument, type ApplicationHeaderBrand } from "./applicant-application-document"

export type DocumentTypeName = (typeof DOCUMENT_TYPES)[number]

/**
 * พนักงานผู้ลงนามฝั่งบริษัทของเอกสาร ใช้ตัดสินว่าเอกสารนี้ใส่ลายเซ็นอิเล็กทรอนิกส์ได้ไหม
 * - กลุ่มที่ 1 (supported: true) = คนที่ลงนามเป็นพนักงานคนเดียวกับที่บันทึกไว้ในระบบจริง
 *   หนังสือส่งตัว 2 แบบ = ผู้ทำหนังสือ · เอกสารแนบใบสมัคร / หนังสือยินยอม PDPA = ผู้ตรวจรับเอกสาร
 * - กลุ่มที่ 2 (supported: false) = ลงนามสดเท่านั้น ได้แก่ สัญญา และเอกสารที่ผู้ลงนามในระบบไม่ตรงกับบทบาทบนกระดาษ
 *   เช่น หนังสือรับเข้าทดลองงาน (ช่อง "ผู้จัดการฝ่ายทรัพยากรบุคคล" แต่ระบบมีแค่ผู้สัมภาษณ์)
 *   และบันทึกข้อตกลงรักษาความลับ (ข้อความยังไม่ใช่ฉบับจริง ดู TODO(HR) ด้านล่าง)
 *   ห้ามย้ายเข้ากลุ่ม 1 จนกว่าจะมีข้อมูลผู้ลงนามที่ถูกต้อง: ใส่ลายเซ็นของคนอื่นในช่องที่ไม่ใช่ของเขาไม่ได้
 */
export function getDocumentSignerStaff(
  applicant: FullApplicantDocumentData,
  docType: DocumentTypeName,
): {
  supported: boolean
  staffId: number | null
  staffName: string | null
  signatureUrl: string | null
} {
  const docCheck = applicant.latestDocCheck
  const interview = applicant.latestInterview

  switch (docType) {
    case "หนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบ": {
      const issuer = interview?.interviewReferralDoc?.issuer
      return {
        supported: true,
        staffId: issuer?.id ?? null,
        staffName: issuer?.name ?? null,
        signatureUrl: issuer?.signatureUrl ?? null,
      }
    }
    case "หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน": {
      const issuer = interview?.assignmentLetterDoc?.issuer
      return {
        supported: true,
        staffId: issuer?.id ?? null,
        staffName: issuer?.name ?? null,
        signatureUrl: issuer?.signatureUrl ?? null,
      }
    }
    case "เอกสารแนบใบสมัคร":
    case "หนังสือยินยอมในการเก็บรวบรวมใช้ และ เปิดเผยข้อมูลส่วนบุคคลของผู้สมัครงาน":
      return {
        supported: true,
        staffId: docCheck?.checkedById ?? null,
        staffName: docCheck?.checkedByName ?? null,
        signatureUrl: docCheck?.checkedBySignatureUrl ?? null,
      }
    default:
      return {
        supported: false,
        staffId: null,
        staffName: null,
        signatureUrl: null,
      }
  }
}

export type FullApplicantDocumentData = {
  id: number
  appliedAt: Date
  position: string | null
  expectedSalary: string | null
  fullNameTh: string
  fullNameEn: string | null
  applicantPhotoUrl: string | null
  nationalId: string | null
  idCardIssuedAt: Date | null
  idCardExpiresAt: Date | null
  birthDate: Date | null
  weightKg: string | null
  heightCm: string | null
  ethnicity: string | null
  nationality: string | null
  religion: string | null
  currentAddress: string | null
  addressNo: string | null
  moo: string | null
  road: string | null
  subdistrict: string | null
  district: string | null
  province: string | null
  homePhone: string | null
  mobilePhone: string | null
  livingWith: string | null
  residencePhone: string | null
  fatherName: string | null
  fatherOccupation: string | null
  motherName: string | null
  motherOccupation: string | null
  siblingsCount: number | null
  birthOrder: number | null
  maritalStatus: string | null
  spouseName: string | null
  spousePhone: string | null
  childrenCount: number | null
  isPregnant: boolean
  pregnancyMonths: number | null
  militaryStatus: string | null
  educationLevel: string | null
  lastInstitution: string | null
  institutionProvince: string | null
  major: string | null
  gpa: string | null
  graduationYear: string | null
  languageSkills: string | null
  languageDetail: string | null
  thaiTypingWpm: number | null
  englishTypingWpm: number | null
  canUseWord: boolean
  canUseExcel: boolean
  canUsePowerpoint: boolean
  otherComputerSkills: string | null
  otherSkills: string | null
  hasMotorcycleLicense: boolean
  hasCarLicense: boolean
  carLicenseType: string | null
  licenseIssuedAt: Date | null
  licenseExpiresAt: Date | null
  lastEmployer: string | null
  lastPosition: string | null
  lastSalary: string | null
  lastWorkDuration: string | null
  leavingReason: string | null
  jobSource: string | null
  emergencyContactName: string | null
  emergencyContactRelation: string | null
  emergencyContactPhone: string | null
  hasCriminalRecord: boolean
  criminalRecordDetail: string | null
  consentCriminalCheck: string | null
  consentHealthCheck: string | null
  consentIdentity: string | null
  consentReference: string | null
  applicantSignature: string | null
  signatureDate: Date | null
  latestDocCheck: {
    id: number
    checkedAt: Date | null
    hasPhoto: boolean
    hasIdCard: boolean
    hasHouseRegistration: boolean
    hasEducationCert: boolean
    hasCarLicense: boolean
    carLicenseType: string | null
    hasMotorcycleLicense: boolean
    hasDisabilityCard: boolean
    hasMilitaryDoc: boolean
    hasOther: boolean
    isComplete: boolean
    comment: string | null
    checkedById: number | null
    checkedByName: string | null
    checkedBySignatureUrl: string | null
  } | null
  latestInterview: {
    id: number
    interviewedAt: Date | null
    result: string | null
    employmentStatus: string | null
    wageRate: string | null
    /** ประเภทค่าจ้าง (รายวัน / รายเดือน) */
    wageType: string | null
    /** เงินได้อื่น ๆ */
    allowances: AllowanceText[]
    position: string | null
    startDate: Date | null
    probationStartDate: Date | null
    probationEndDate: Date | null
    probationDays: number | null
    bankName: string | null
    bankAccountNo: string | null
    customerName: string | null
    customerJobName: string | null
    customerAddress: string | null
    companyNameTh: string | null
    companyAddress: string | null
    companyPhone: string | null
    companyTaxId: string | null
    interviewerName: string | null
    employmentContract: { id: number; contractDate: Date | null } | null
    interviewReferralDoc: {
      no: number | null
      values: ReferralInput
      parties: ReferralParties | null
      issuer: LetterIssuer | null
    } | null
    assignmentLetterDoc: {
      no: number | null
      values: AssignmentInput
      parties: ReferralParties | null
      issuer: LetterIssuer | null
    } | null
    guaranteeContractDoc: {
      no: number | null
      values: GuaranteeContractInput
      parties: GuaranteeContractParties | null
    } | null
  } | null
  defaultCompany: {
    nameTh: string
    address: string | null
    phone: string | null
    taxId: string | null
  } | null
}

/** ที่อยู่บรรทัดเดียว (ไม่มีข้อมูล = "") */
function formatAddressLine(addr: Parameters<typeof formatAddress>[0]) {
  const text = formatAddress(addr)
  return text.startsWith(".") ? "" : text
}

function formatAddress(addr: {
  addressNo: string | null
  moo: string | null
  road: string | null
  subdistrict: string | null
  district: string | null
  province: string | null
}) {
  const parts = [
    addr.addressNo && `บ้านเลขที่ ${addr.addressNo}`,
    addr.moo && `หมู่ ${addr.moo}`,
    addr.road && `ถนน${addr.road}`,
    addr.subdistrict && withPrefix(addr.subdistrict, /^(ตำบล|แขวง|ต\.)/, "ตำบล/แขวง "),
    addr.district && withPrefix(addr.district, /^(อำเภอ|เขต|อ\.)/, "อำเภอ/เขต "),
    addr.province && withPrefix(addr.province, /^(จังหวัด|จ\.|กรุงเทพ)/, "จังหวัด"),
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(" ") : "...................................................................."
}

/** ใส่คำนำหน้า (ตำบล/อำเภอ/จังหวัด) เฉพาะเมื่อข้อมูลยังไม่มีคำนี้ จะได้ไม่ซ้ำ เช่น "ตำบลตำบล..." */
function withPrefix(value: string, already: RegExp, prefix: string) {
  return already.test(value) ? value : `${prefix}${value}`
}

function formatMoney(val: string | null) {
  if (!val) return "-"
  const num = Number(val)
  return Number.isFinite(num) ? num.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : val
}

type SignatureSlot = {
  role: string
  name?: string | null
  signatureUrl?: string | null
  signatureNote?: string | null
}

/** ลงชื่อ 2 ช่องซ้าย-ขวา แบบเดียวกับเอกสารฉบับอื่น (ลงชื่อ ....... บทบาท / (ชื่อ) / วันที่) */
function SignaturePair({ left, right }: { left: SignatureSlot; right: SignatureSlot }) {
  return (
    <div className="mt-[2.5em] grid grid-cols-2 gap-x-[2em]">
      {[left, right].map((s, i) => (
        <div key={i}>
          <Signature role={s.role} name={s.name} signatureUrl={s.signatureUrl} signatureNote={s.signatureNote} />
          <p className="text-center">
            วันที่
            <Blank width={9} />
          </p>
        </div>
      ))}
    </div>
  )
}

/** ช่องทำเครื่องหมายในเอกสาร */
function Check({ checked, children }: { checked: boolean | undefined; children: React.ReactNode }) {
  return (
    <p>
      <span className="mr-[0.4em] inline-block w-[1em] text-center">{checked ? "☑" : "☐"}</span>
      {children}
    </p>
  )
}

function MissingRecordBanner({ message, isPrint }: { message: string; isPrint: boolean }) {
  if (isPrint) return null
  return (
    <div className="mb-[1em] rounded-lg border border-brand-orange/40 bg-tint-orange px-[1em] py-[0.6em] text-[0.75em] text-brand-orange print:hidden">
      หมายเหตุ: {message} (ระบบแสดงแบบฟอร์มเปล่าในส่วนที่ยังไม่มีข้อมูล)
    </div>
  )
}

/**
 * เอกสารที่ข้อความยังเขียนขึ้นเอง รอ HR ยืนยัน (ดู TODO(HR) ในแต่ละส่วน) แสดงแถบเตือนเหนือกระดาษ (ไม่พิมพ์ออก)
 * เอกสารอื่นทั้งหมด HR ยืนยันข้อความแล้ว จึงเอาแถบออก (PR #77) เหลือ 2 ฉบับนี้ที่ยังไม่ใช่ข้อความจริง
 * ยืนยันฉบับไหนแล้วให้ลบออกจากรายการนี้
 */
const DRAFT_NOTICES: Partial<Record<DocumentTypeName, string>> = {
  หนังสือให้ความยินยอม: "ข้อความยินยอมให้หักค่าจ้างเขียนขึ้นชั่วคราว ต้องเทียบกับหนังสือจริงที่พิมพ์จาก Access",
  บันทึกข้อตกลงว่าด้วยการรักษาข้อมูลเป็นความลับ:
    "ตอนนี้ยังเป็นข้อความหนังสือแจ้งการเก็บข้อมูลส่วนบุคคล (PDPA) ชั่วคราว รอข้อความบันทึกข้อตกลงรักษาความลับฉบับจริงจาก HR",
}

export function DocumentPreviewSheet({
  applicant,
  docType,
  mode = "preview",
  headerBrand = "speedy",
  signatureMode = "wet",
}: {
  applicant: FullApplicantDocumentData
  docType: DocumentTypeName
  mode?: "preview" | "print"
  headerBrand?: ApplicationHeaderBrand
  signatureMode?: SignatureMode
}) {
  const isPrint = mode === "print"
  const sheetSize = isPrint ? "actual" : "fit"
  const frameClassName = "mx-auto w-full max-w-[210mm]"

  const interview = applicant.latestInterview
  const signer = getDocumentSignerStaff(applicant, docType)
  const activeSignatureUrl =
    signatureMode === "electronic" && signer.supported && signer.signatureUrl ? signer.signatureUrl : null
  const activeSignatureNote = activeSignatureUrl ? `ลายมือชื่ออิเล็กทรอนิกส์ ใช้เพื่อ${docType}เท่านั้น` : null

  // 1. ใช้ Component หนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบจากหน้า /interview-referrals โดยตรง
  if (docType === "หนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบ") {
    const refDoc = interview?.interviewReferralDoc
    const referralDocument = (
      <ReferralDocument
        no={refDoc?.no ?? null}
        values={refDoc?.values ?? emptyReferral}
        parties={refDoc?.parties ?? null}
        issuer={refDoc?.issuer ?? null}
        signatureUrl={activeSignatureUrl}
        size={sheetSize}
        isPrint={isPrint}
      />
    )

    return (
      <>
        {!refDoc?.no && !isPrint && (
          <div className="mx-auto max-w-[210mm]">
            <MissingRecordBanner message="ยังไม่มีบันทึกหนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบ" isPrint={false} />
          </div>
        )}
        {isPrint ? referralDocument : <A4Frame className={frameClassName}>{referralDocument}</A4Frame>}
      </>
    )
  }

  // 2. ใช้ Component หนังสือส่งตัวเพื่อเข้าปฏิบัติงานจากหน้า /assignment-letters โดยตรง
  if (docType === "หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน") {
    const asgDoc = interview?.assignmentLetterDoc
    const assignmentDocument = (
      <AssignmentDocument
        no={asgDoc?.no ?? null}
        values={asgDoc?.values ?? emptyAssignment}
        parties={asgDoc?.parties ?? null}
        issuer={asgDoc?.issuer ?? null}
        signatureUrl={activeSignatureUrl}
        size={sheetSize}
        isPrint={isPrint}
      />
    )

    return (
      <>
        {!asgDoc?.no && !isPrint && (
          <div className="mx-auto max-w-[210mm]">
            <MissingRecordBanner message="ยังไม่มีบันทึกหนังสือส่งตัวเพื่อเข้าปฏิบัติงาน" isPrint={false} />
          </div>
        )}
        {isPrint ? assignmentDocument : <A4Frame className={frameClassName}>{assignmentDocument}</A4Frame>}
      </>
    )
  }

  // 3. ใช้ Component สัญญาค้ำประกันจากหน้า /guarantee-contracts โดยตรง (กลุ่มที่ 2: ลงนามสดเท่านั้น)
  if (docType === "สัญญาค้ำประกันบุคคลเข้าทำงาน") {
    const gcDoc = interview?.guaranteeContractDoc
    const guaranteeDocument = (
      <GuaranteeContractDocument
        no={gcDoc?.no ?? null}
        values={gcDoc?.values ?? createEmptyGuaranteeContract("")}
        size={sheetSize}
        isPrint={isPrint}
      />
    )

    return (
      <>
        {!gcDoc?.no && !isPrint && (
          <div className="mx-auto max-w-[210mm]">
            <MissingRecordBanner message="ยังไม่มีบันทึกข้อมูลสัญญาค้ำประกันบุคคลเข้าทำงาน" isPrint={false} />
          </div>
        )}
        {isPrint ? guaranteeDocument : <A4Frame className={frameClassName}>{guaranteeDocument}</A4Frame>}
      </>
    )
  }

  // 4. สัญญาจ้างงาน ตามแบบฟอร์มของ Access (กลุ่มที่ 2: ลงนามสดเท่านั้น)
  if (docType === "สัญญาจ้างงาน") {
    const contractDocument = (
      <EmploymentContractDocument
        data={{
          contractDate: interview?.employmentContract?.contractDate ?? null,
          company: {
            name: interview?.companyNameTh || applicant.defaultCompany?.nameTh || SITE.companyName,
            address: interview?.companyAddress || applicant.defaultCompany?.address || null,
          },
          employee: {
            fullName: applicant.fullNameTh,
            nationalId: applicant.nationalId,
            birthDate: toDateInput(applicant.birthDate) || null,
            address: formatAddressLine(applicant),
          },
          position: interview?.position || applicant.position,
          workplace: interview?.customerName ?? null,
          wageRate: interview?.wageRate ?? null,
          wageType: interview?.wageType ?? null,
          allowances: interview?.allowances ?? [],
          probationDays: interview?.probationDays ?? null,
          probationStartDate: interview?.probationStartDate ?? interview?.startDate ?? null,
        }}
        size={sheetSize}
        isPrint={isPrint}
      />
    )

    return (
      <>
        {!interview?.employmentContract && !isPrint && (
          <div className="mx-auto max-w-[210mm]">
            <MissingRecordBanner message="ยังไม่มีบันทึกสัญญาจ้างงาน (เมนู บันทึกข้อมูล > สัญญาจ้างงาน)" isPrint={false} />
          </div>
        )}
        {isPrint ? contractDocument : <A4Frame className={frameClassName}>{contractDocument}</A4Frame>}
      </>
    )
  }

  // เอกสารแนบท้ายใบสมัครที่เหลือ: รูปแบบเดียวกับเอกสารฉบับอื่น (หัวเรื่องกลางหน้า ช่องเส้นประ ลงชื่อแบบเดียวกัน)
  const companyName = interview?.companyNameTh || applicant.defaultCompany?.nameTh || SITE.companyName
  const applicantAddress = formatAddressLine(applicant)
  const docCheck = applicant.latestDocCheck
  const nationalId = applicant.nationalId ? formatNationalId(applicant.nationalId) : ""
  const position = interview?.position || applicant.position
  const appliedAt = formatThaiDateFull(applicant.appliedAt)

  if (docType === "ใบสมัครงาน") {
    const applicationDocument = (
      <ApplicantApplicationDocument applicant={applicant} size={sheetSize} headerBrand={headerBrand} />
    )
    return isPrint ? applicationDocument : <A4Frame className={frameClassName}>{applicationDocument}</A4Frame>
  }

  const sheet = (
    <A4Sheet size={sheetSize} className="[overflow-wrap:anywhere]">
      <DocTitle>{docType}</DocTitle>

      <div className="leading-[1.75]">
        {docType === "เอกสารแนบใบสมัคร" && (
          <>
            {!docCheck && <MissingRecordBanner message="ผู้สมัครรายนี้ยังไม่มีรายการตรวจเอกสารสมัครงาน" isPrint={isPrint} />}
            <p className="indent-[3em]">
              ข้าพเจ้า
              <Blank value={applicant.fullNameTh} width={14} />
              เลขประจำตัวประชาชน
              <Blank value={nationalId} width={11} />
              ได้นำส่งสำเนาเอกสารประกอบการสมัครงานและบรรจุเป็นพนักงานให้แก่
              <Blank value={companyName} width={14} />
              ดังรายการต่อไปนี้
            </p>
            <div className="mt-[0.5em] grid grid-cols-2 gap-x-[1.5em] pl-[3em]">
              <Check checked={docCheck?.hasPhoto}>รูปถ่ายหน้าตรง</Check>
              <Check checked={docCheck?.hasIdCard}>สำเนาบัตรประจำตัวประชาชน</Check>
              <Check checked={docCheck?.hasHouseRegistration}>สำเนาทะเบียนบ้าน</Check>
              <Check checked={docCheck?.hasEducationCert}>สำเนาวุฒิการศึกษา</Check>
              <Check checked={docCheck?.hasCarLicense}>
                สำเนาใบขับขี่รถยนต์ {docCheck?.carLicenseType ? `(${docCheck.carLicenseType})` : ""}
              </Check>
              <Check checked={docCheck?.hasMotorcycleLicense}>สำเนาใบขับขี่รถจักรยานยนต์</Check>
              <Check checked={docCheck?.hasMilitaryDoc}>สำเนาเอกสารทางทหาร (สด.8 / สด.43)</Check>
              <Check checked={docCheck?.hasDisabilityCard}>สำเนาบัตรประจำตัวคนพิการ</Check>
              <Check checked={docCheck?.hasOther}>เอกสารอื่นๆ</Check>
            </div>
            <p className="pl-[3em]">
              หมายเหตุการตรวจ
              <Blank value={docCheck?.comment} width={24} />
            </p>
            <p className="mt-[0.8em] indent-[3em]">
              ข้าพเจ้าขอรับรองสำเนาถูกต้องของเอกสารทุกฉบับที่แนบมาพร้อมนี้
              และยินยอมให้บริษัทเก็บรวบรวมเพื่อใช้ในกิจการด้านบริหารงานบุคคล
            </p>
            <SignaturePair
              left={{ role: "เจ้าของเอกสาร", name: applicant.fullNameTh }}
              right={{
                role: "ผู้ตรวจรับเอกสาร",
                name: docCheck?.checkedByName,
                signatureUrl: activeSignatureUrl,
                signatureNote: activeSignatureNote,
              }}
            />
          </>
        )}

        {/* ตรงกับ qry-rpt-หนังสือแสดงความยินยอม ใน Access (ใช้ช่องยินยอม 4 ข้อของใบสมัคร) */}
        {docType === "หนังสือยินยอมในการเก็บรวบรวมใช้ และ เปิดเผยข้อมูลส่วนบุคคลของผู้สมัครงาน" && (
          <>
            <div className="ml-auto w-fit">
              <p>
                เขียนที่
                <Blank value={companyName} width={13} />
              </p>
              <p>
                วันที่
                <Blank value={appliedAt} width={10} />
              </p>
            </div>
            <p className="mt-[0.5em] indent-[3em]">
              ข้าพเจ้า
              <Blank value={applicant.fullNameTh} width={14} />
              เลขประจำตัวประชาชน
              <Blank value={nationalId} width={11} />
              อยู่บ้านเลขที่
              <Blank value={applicantAddress} width={24} />
              โทรศัพท์
              <Blank value={applicant.mobilePhone} width={8} />
            </p>
            <p className="indent-[3em]">
              ขอแสดงเจตนาให้ความยินยอมแก่
              <Blank value={companyName} width={14} />
              ในการตรวจสอบประวัติอาชญากรรม ตรวจสุขภาพ พิสูจน์ตัวตน และติดต่อสอบถามข้อมูลอ้างอิงจากบุคคลหรือหน่วยงานที่เกี่ยวข้อง
              เพื่อประกอบการพิจารณารับเข้าทำงานและระหว่างการปฏิบัติงาน ดังนี้
            </p>
            <div className="pl-[3em]">
              <p>
                1. ความยินยอมเพื่อตรวจสอบประวัติอาชญากรรม
                <Blank value={applicant.consentCriminalCheck} width={8} />
              </p>
              <p>
                2. ความยินยอมเพื่อตรวจสุขภาพ
                <Blank value={applicant.consentHealthCheck} width={8} />
              </p>
              <p>
                3. ความยินยอมเพื่อพิสูจน์ตัวตน
                <Blank value={applicant.consentIdentity} width={8} />
              </p>
              <p>
                4. ความยินยอมเพื่ออ้างอิงประวัติการทำงาน
                <Blank value={applicant.consentReference} width={8} />
              </p>
            </div>
            <SignaturePair
              left={{ role: "ผู้ให้ความยินยอม", name: applicant.fullNameTh }}
              right={{
                role: "พยาน / เจ้าหน้าที่ HR",
                name: docCheck?.checkedByName,
                signatureUrl: activeSignatureUrl,
                signatureNote: activeSignatureNote,
              }}
            />
          </>
        )}

        {/*
          กลุ่มที่ 2: ลงนามสดเท่านั้น
          TODO(HR): qry-rpt-หนังสือให้ความยินยอม ใน Access ดึงที่อยู่ โทรศัพท์ ตำแหน่ง หน่วยงาน และวันที่เริ่มงาน
          แต่ข้อความด้านล่าง (ยินยอมให้หักค่าจ้าง) เขียนขึ้นใหม่ ต้องเทียบกับหนังสือจริงที่พิมพ์จาก Access
          ยืนยันแล้วให้ลบ "หนังสือให้ความยินยอม" ออกจาก DRAFT_NOTICES
        */}
        {docType === "หนังสือให้ความยินยอม" && (
          <>
            <p className="indent-[3em]">
              ข้าพเจ้า
              <Blank value={applicant.fullNameTh} width={14} />
              เลขประจำตัวประชาชน
              <Blank value={nationalId} width={11} />
              ตำแหน่ง
              <Blank value={position} width={10} />
            </p>
            <p className="indent-[3em]">
              ขอแสดงความยินยอมให้
              <Blank value={companyName} width={14} />
              ดำเนินการหักเงินค่าจ้างหรือเงินอื่นใดที่ข้าพเจ้าพึงได้รับจากบริษัท เพื่อชำระเงินสมทบกองทุนประกันสังคม
              ภาษีเงินได้หัก ณ ที่จ่าย ค่าเบี้ยประกันอุบัติเหตุกลุ่ม ค่าชุดยูนิฟอร์ม
              หรือค่าเสียหายที่เกิดจากการปฏิบัติงานโดยประมาทเลินเล่อของข้าพเจ้าตามที่กฎหมายแรงงานอนุญาต
            </p>
            <p className="indent-[3em]">
              ทั้งนี้ ข้าพเจ้าได้อ่านและเข้าใจข้อความในหนังสือให้ความยินยอมนี้โดยตลอดแล้ว จึงลงลายมือชื่อไว้เป็นสำคัญต่อหน้าพยาน
            </p>
            <SignaturePair
              left={{ role: "ผู้แสดงความยินยอม", name: applicant.fullNameTh }}
              right={{ role: "ผู้มีอำนาจลงนาม" }}
            />
          </>
        )}

        {/*
          กลุ่มที่ 2: ลงนามสดเท่านั้น (ข้อความยังไม่ใช่ฉบับจริง ห้ามใส่ลายเซ็นอิเล็กทรอนิกส์)
          TODO(HR): ใน Access เอกสารนี้คือ "บันทึกข้อตกลงว่าด้วยการรักษาข้อมูลเป็นความลับ" (qry-rpt-PDPA)
          แต่ข้อความด้านล่างยังเป็นหนังสือแจ้งการเก็บข้อมูลส่วนบุคคล ต้องเปลี่ยนเป็นข้อความข้อตกลงรักษาความลับตามหนังสือจริง
          ยืนยันแล้วให้ลบเอกสารนี้ออกจาก DRAFT_NOTICES
        */}
        {docType === "บันทึกข้อตกลงว่าด้วยการรักษาข้อมูลเป็นความลับ" && (
          <>
            <p className="indent-[3em]">
              <Blank value={companyName} width={14} />
              (“บริษัท”) ให้ความสำคัญกับการคุ้มครองข้อมูลส่วนบุคคลของท่านตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562
              (PDPA) จึงขอแจ้งรายละเอียดการเก็บรวบรวม ใช้ และเปิดเผยข้อมูลส่วนบุคคลของท่าน ดังนี้
            </p>
            <div className="pl-[3em]">
              <p>
                1. เจ้าของข้อมูลส่วนบุคคล
                <Blank value={applicant.fullNameTh} width={14} />
                เลขบัตรประชาชน
                <Blank value={nationalId} width={11} />
              </p>
              <p>
                2. ข้อมูลที่เก็บรวบรวม: ข้อมูลระบุตัวตน ที่อยู่ เบอร์ติดต่อ วุฒิการศึกษา บัญชีธนาคาร
                <Blank value={interview?.bankName} width={7} />
                เลขที่
                <Blank value={interview?.bankAccountNo} width={8} />
                ข้อมูลสุขภาพ และประวัติอาชญากรรม
              </p>
              <p>
                3. วัตถุประสงค์: เพื่อการสรรหาบุคลากร การจัดทำสัญญาจ้าง การจ่ายค่าจ้างและสวัสดิการ การยื่นประกันสังคม
                และส่งตัวปฏิบัติงานให้หน่วยงานลูกค้า
              </p>
              <p>
                4. ระยะเวลาจัดเก็บ: ตลอดระยะเวลาการเป็นพนักงาน
                และจัดเก็บต่อเนื่องตามระยะเวลาที่กฎหมายแรงงานและประมวลรัษฎากรกำหนด
              </p>
            </div>
            <p className="indent-[3em]">ข้าพเจ้าได้รับทราบรายละเอียดตามหนังสือแจ้งการเก็บข้อมูลส่วนบุคคลฉบับนี้เรียบร้อยแล้ว</p>
            <SignaturePair
              left={{ role: "ผู้รับทราบ / เจ้าของข้อมูล", name: applicant.fullNameTh }}
              right={{ role: "เจ้าหน้าที่คุ้มครองข้อมูล / HR", name: interview?.interviewerName }}
            />
          </>
        )}

        {/*
          กลุ่มที่ 2: ลงนามสดเท่านั้น ช่องลงนามคือ "ผู้จัดการฝ่ายทรัพยากรบุคคล" แต่ระบบมีแค่ชื่อผู้สัมภาษณ์
          ใส่ลายเซ็นผู้สัมภาษณ์ในช่องผู้จัดการไม่ได้ (ถ้าต้องการ ต้องเพิ่มข้อมูลผู้จัดการฝ่ายบุคคลก่อน)
        */}
        {docType === "หนังสือรับเข้าทดลองงาน" && (
          <>
            {!interview && (
              <MissingRecordBanner message="ผู้สมัครรายนี้ยังไม่มีข้อมูลผลการสัมภาษณ์และวันเริ่มทดลองงาน" isPrint={isPrint} />
            )}
            <p className="indent-[3em]">
              ตามที่
              <Blank value={applicant.fullNameTh} width={14} />
              เลขประจำตัวประชาชน
              <Blank value={nationalId} width={11} />
              ได้เข้ารับการสัมภาษณ์งานกับ
              <Blank value={companyName} width={14} />
              เมื่อวันที่
              <Blank value={formatThaiDateFull(interview?.interviewedAt)} width={10} />
              นั้น
            </p>
            <p className="indent-[3em]">
              บริษัทมีความยินดีแจ้งให้ทราบว่า ท่านผ่านการพิจารณาคัดเลือกเข้าปฏิบัติงานในตำแหน่ง
              <Blank value={position} width={10} />
              ประจำหน่วยงาน
              <Blank value={interview?.customerName} width={12} />
              อัตราค่าจ้าง
              <Blank value={interview?.wageRate ? formatMoney(interview.wageRate) : ""} width={7} />
              บาท{wageUnitText(interview?.wageType)}
              {interview?.allowances.length ? ` พร้อมเงินได้อื่น ได้แก่ ${allowancesText(interview.allowances)}` : ""}
            </p>
            <p className="indent-[3em]">
              ทั้งนี้ ท่านจะต้องเข้ารับการทดลองปฏิบัติงานเป็นเวลา
              <Blank value={interview?.probationDays ? String(interview.probationDays) : ""} width={3} />
              วัน เริ่มตั้งแต่วันที่
              <Blank value={formatThaiDateFull(interview?.probationStartDate || interview?.startDate)} width={10} />
              ถึงวันที่
              <Blank value={formatThaiDateFull(interview?.probationEndDate)} width={10} />
              หากผลการประเมินผ่านเกณฑ์ที่บริษัทกำหนด จึงจะได้รับการบรรจุเป็นพนักงานประจำต่อไป
            </p>
            <SignaturePair
              left={{ role: "ผู้รับทราบเงื่อนไขทดลองงาน", name: applicant.fullNameTh }}
              right={{ role: "ผู้จัดการฝ่ายทรัพยากรบุคคล", name: interview?.interviewerName }}
            />
          </>
        )}

        {/* กลุ่มที่ 2: ลงนามสดเท่านั้น */}
        {docType === "รายชื่อผู้ประกันตน" && (
          <>
            <p className="indent-[3em]">
              เอกสารประกอบการขึ้นทะเบียนผู้ประกันตน (สปส. 1-03) สำนักงานประกันสังคม ของสถานประกอบการ
              <Blank value={companyName} width={14} />
              เลขประจำตัวผู้เสียภาษี
              <Blank value={interview?.companyTaxId || applicant.defaultCompany?.taxId} width={10} />
            </p>
            <table className="mt-[0.8em] w-full table-fixed border-collapse text-[0.85em] leading-snug">
              <thead>
                <tr>
                  <th className="w-[3.6em] border border-current px-[0.4em] py-[0.3em] text-center">ลำดับ</th>
                  <th className="w-[10.5em] border border-current px-[0.4em] py-[0.3em]">เลขบัตรประชาชน</th>
                  <th className="border border-current px-[0.4em] py-[0.3em]">ชื่อ-สกุล ผู้ประกันตน</th>
                  <th className="border border-current px-[0.4em] py-[0.3em]">ตำแหน่ง</th>
                  <th className="w-[7em] border border-current px-[0.4em] py-[0.3em]">วันที่เริ่มงาน</th>
                  <th className="w-[6.5em] border border-current px-[0.4em] py-[0.3em]">ค่าจ้าง (บาท)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-current px-[0.4em] py-[0.3em] text-center">1</td>
                  <td className="border border-current px-[0.4em] py-[0.3em] whitespace-nowrap">{nationalId || "-"}</td>
                  <td className="border border-current px-[0.4em] py-[0.3em]">{applicant.fullNameTh}</td>
                  <td className="border border-current px-[0.4em] py-[0.3em]">{position || "-"}</td>
                  <td className="border border-current px-[0.4em] py-[0.3em] text-center">
                    {interview?.startDate ? formatThaiDate(interview.startDate) : "-"}
                  </td>
                  <td className="border border-current px-[0.4em] py-[0.3em] text-right">
                    {formatMoney(interview?.wageRate ?? applicant.expectedSalary)}
                    {interview?.wageRate ? wageUnitShort(interview.wageType) : ""}
                  </td>
                </tr>
              </tbody>
            </table>
            <SignaturePair
              left={{ role: "ผู้ประกันตน", name: applicant.fullNameTh }}
              right={{ role: "นายจ้าง / ผู้ยื่นแบบ" }}
            />
          </>
        )}
      </div>
    </A4Sheet>
  )

  if (isPrint) return sheet
  const draftNotice = DRAFT_NOTICES[docType]
  return (
    <A4Frame className={frameClassName}>
      {draftNotice && <DraftNotice>{draftNotice}</DraftNotice>}
      {sheet}
    </A4Frame>
  )
}