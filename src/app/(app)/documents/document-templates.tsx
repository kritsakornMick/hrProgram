import { AssignmentDocument } from "@/app/(app)/assignment-letters/assignment-document"
import { type AssignmentInput, emptyAssignment } from "@/app/(app)/assignment-letters/schema"
import { AuthorizationDocument } from "@/app/(app)/background-checks/authorization-document"
import { type BackgroundCheckInput, emptyBackgroundCheck } from "@/app/(app)/background-checks/schema"
import { EmploymentContractDocument } from "@/app/(app)/employment-contracts/employment-contract-document"
import { GuaranteeContractDocument } from "@/app/(app)/guarantee-contracts/guarantee-contract-document"
import { createEmptyGuaranteeContract, type GuaranteeContractInput } from "@/app/(app)/guarantee-contracts/schema"
import type { GuaranteeContractParties } from "@/app/(app)/guarantee-contracts/types"
import { ReferralDocument } from "@/app/(app)/interview-referrals/referral-document"
import { emptyReferral, type ReferralInput } from "@/app/(app)/interview-referrals/schema"
import type { ReferralParties } from "@/app/(app)/interview-referrals/types"
import { A4Frame, A4Sheet, Blank, DocTitle, Signature } from "@/components/document/a4-sheet"
import { DraftNotice } from "@/components/document/draft-notice"
import { formatThaiDate, formatThaiDateFull, toDateInput } from "@/lib/dates"
import { formatNationalId } from "@/lib/format"
import { SITE } from "@/lib/site"
import type { DOCUMENT_TYPES } from "@/lib/menu"

export type DocumentTypeName = (typeof DOCUMENT_TYPES)[number]

export type FullApplicantDocumentData = {
  id: number
  appliedAt: Date
  position: string | null
  expectedSalary: string | null
  fullNameTh: string
  fullNameEn: string | null
  nationalId: string | null
  idCardIssuedAt: Date | null
  idCardExpiresAt: Date | null
  birthDate: Date | null
  weightKg: string | null
  heightCm: string | null
  ethnicity: string | null
  nationality: string | null
  religion: string | null
  addressNo: string | null
  moo: string | null
  road: string | null
  subdistrict: string | null
  district: string | null
  province: string | null
  homePhone: string | null
  mobilePhone: string | null
  maritalStatus: string | null
  spouseName: string | null
  militaryStatus: string | null
  educationLevel: string | null
  lastInstitution: string | null
  major: string | null
  gpa: string | null
  graduationYear: string | null
  lastEmployer: string | null
  lastPosition: string | null
  lastSalary: string | null
  leavingReason: string | null
  emergencyContactName: string | null
  emergencyContactRelation: string | null
  emergencyContactPhone: string | null
  hasCriminalRecord: boolean
  criminalRecordDetail: string | null
  consentCriminalCheck: string | null
  consentHealthCheck: string | null
  consentIdentity: string | null
  consentReference: string | null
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
    checkedByName: string | null
  } | null
  latestInterview: {
    id: number
    interviewedAt: Date | null
    result: string | null
    employmentStatus: string | null
    wageRate: string | null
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
    backgroundCheckDoc: {
      no: number | null
      values: BackgroundCheckInput
    } | null
    interviewReferralDoc: {
      no: number | null
      values: ReferralInput
      parties: ReferralParties | null
      issuer: { name: string; position: string } | null
    } | null
    assignmentLetterDoc: {
      no: number | null
      values: AssignmentInput
      parties: ReferralParties | null
      issuer: { name: string; position: string } | null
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

/** ลงชื่อ 2 ช่องซ้าย-ขวา แบบเดียวกับเอกสารฉบับอื่น (ลงชื่อ ....... บทบาท / (ชื่อ) / วันที่) */
function SignaturePair({
  left,
  right,
}: {
  left: { role: string; name?: string | null }
  right: { role: string; name?: string | null }
}) {
  return (
    <div className="mt-[2.5em] grid grid-cols-2 gap-x-[2em]">
      {[left, right].map((s, i) => (
        <div key={i}>
          <Signature role={s.role} name={s.name} />
          <p className="text-center">
            วันที่
            <Blank width={9} />
          </p>
        </div>
      ))}
    </div>
  )
}

/** หัวข้อย่อยในเอกสาร (ตัวหนา ขีดเส้นใต้) */
function SectionTitle({ children }: { children: React.ReactNode }) {
  return <p className="mt-[0.8em] font-bold underline underline-offset-[0.2em]">{children}</p>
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
 * เอกสารที่ข้อความยังเขียนขึ้นเอง รอ HR ยืนยัน (ดู TODO(HR) ในแต่ละส่วน) แสดงแถบเตือนเหนือกระดาษ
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
}: {
  applicant: FullApplicantDocumentData
  docType: DocumentTypeName
  mode?: "preview" | "print"
}) {
  const isPrint = mode === "print"
  const sheetSize = isPrint ? "actual" : "fit"
  const frameClassName = "mx-auto w-full max-w-[210mm]"

  const interview = applicant.latestInterview

  // 1. ใช้ Component หนังสือมอบอำนาจและตรวจประวัติจากหน้า /background-checks โดยตรง
  if (docType === "หนังสือมอบอำนาจและตรวจประวัติ") {
    const bgDoc = interview?.backgroundCheckDoc
    const authorizationDocument = (
      <AuthorizationDocument
        no={bgDoc?.no ?? null}
        values={bgDoc?.values ?? emptyBackgroundCheck}
        size={sheetSize}
        isPrint={isPrint}
      />
    )

    return (
      <>
        {!bgDoc?.no && !isPrint && (
          <div className="mx-auto max-w-[210mm]">
            <MissingRecordBanner message="ยังไม่มีบันทึกข้อมูลหนังสือมอบอำนาจและตรวจประวัติ" isPrint={false} />
          </div>
        )}
        {isPrint ? authorizationDocument : <A4Frame className={frameClassName}>{authorizationDocument}</A4Frame>}
      </>
    )
  }

  // 2. ใช้ Component หนังสือส่งตัวเพื่อเข้าสัมภาษณ์จากหน้า /interview-referrals โดยตรง
  if (docType === "หนังสือส่งตัวเพื่อเข้าสัมภาษณ์") {
    const refDoc = interview?.interviewReferralDoc
    const referralDocument = (
      <ReferralDocument
        no={refDoc?.no ?? null}
        values={refDoc?.values ?? emptyReferral}
        parties={refDoc?.parties ?? null}
        issuer={refDoc?.issuer ?? null}
        size={sheetSize}
        isPrint={isPrint}
      />
    )

    return (
      <>
        {!refDoc?.no && !isPrint && (
          <div className="mx-auto max-w-[210mm]">
            <MissingRecordBanner message="ยังไม่มีบันทึกหนังสือส่งตัวเพื่อเข้าสัมภาษณ์" isPrint={false} />
          </div>
        )}
        {isPrint ? referralDocument : <A4Frame className={frameClassName}>{referralDocument}</A4Frame>}
      </>
    )
  }

  // 3. ใช้ Component หนังสือส่งตัวเพื่อเข้าปฏิบัติงานจากหน้า /assignment-letters โดยตรง
  if (docType === "หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน") {
    const asgDoc = interview?.assignmentLetterDoc
    const assignmentDocument = (
      <AssignmentDocument
        no={asgDoc?.no ?? null}
        values={asgDoc?.values ?? emptyAssignment}
        parties={asgDoc?.parties ?? null}
        issuer={asgDoc?.issuer ?? null}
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

  // 4. ใช้ Component สัญญาค้ำประกันจากหน้า /guarantee-contracts โดยตรง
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

  // 5. สัญญาจ้างงาน ตามแบบฟอร์มของ Access (component เดียวกับที่ใช้พิมพ์)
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

  const sheet = (
    <A4Sheet size={sheetSize} className="[overflow-wrap:anywhere]">
      <DocTitle>{docType}</DocTitle>

      <div className="leading-[1.75]">
        {docType === "ใบสมัครงาน" && (
          <>
            <div className="ml-auto w-fit">
              <p>
                วันที่สมัคร
                <Blank value={appliedAt} width={10} />
              </p>
            </div>
            <SectionTitle>ข้อมูลส่วนตัว</SectionTitle>
            <p>
              ตำแหน่งที่สมัคร
              <Blank value={applicant.position} width={14} />
              เงินเดือนที่ต้องการ
              <Blank value={applicant.expectedSalary ? formatMoney(applicant.expectedSalary) : ""} width={7} />
              บาท
            </p>
            <p>
              ชื่อ-สกุล (ไทย)
              <Blank value={applicant.fullNameTh} width={14} />
              (อังกฤษ)
              <Blank value={applicant.fullNameEn} width={13} />
            </p>
            <p>
              เลขประจำตัวประชาชน
              <Blank value={nationalId} width={11} />
              วันเกิด
              <Blank value={formatThaiDateFull(applicant.birthDate)} width={10} />
            </p>
            <p>
              เชื้อชาติ
              <Blank value={applicant.ethnicity} width={5} />
              สัญชาติ
              <Blank value={applicant.nationality} width={5} />
              ศาสนา
              <Blank value={applicant.religion} width={5} />
              โทรศัพท์มือถือ
              <Blank value={applicant.mobilePhone} width={8} />
            </p>
            <p>
              ที่อยู่ปัจจุบัน
              <Blank value={applicantAddress} width={32} />
            </p>

            <SectionTitle>ประวัติการศึกษาและการทำงาน</SectionTitle>
            <p>
              ระดับการศึกษา
              <Blank value={applicant.educationLevel} width={8} />
              สถานศึกษา
              <Blank value={applicant.lastInstitution} width={16} />
            </p>
            <p>
              สาขาวิชา
              <Blank value={applicant.major} width={12} />
              เกรด
              <Blank value={applicant.gpa} width={4} />
              ปีที่สำเร็จการศึกษา
              <Blank value={applicant.graduationYear} width={5} />
            </p>
            <p>
              สถานที่ทำงานล่าสุด
              <Blank value={applicant.lastEmployer} width={14} />
              ตำแหน่ง
              <Blank value={applicant.lastPosition} width={10} />
            </p>

            <SectionTitle>บุคคลติดต่อกรณีฉุกเฉิน</SectionTitle>
            <p>
              ชื่อ-สกุล
              <Blank value={applicant.emergencyContactName} width={14} />
              ความสัมพันธ์
              <Blank value={applicant.emergencyContactRelation} width={6} />
              โทรศัพท์
              <Blank value={applicant.emergencyContactPhone} width={8} />
            </p>

            <SectionTitle>ประวัติการต้องโทษคดีอาญา</SectionTitle>
            <div className="grid grid-cols-2">
              <Check checked={!applicant.hasCriminalRecord}>ไม่เคยต้องโทษคดีอาญา</Check>
              <Check checked={applicant.hasCriminalRecord}>
                เคยต้องโทษ (ระบุ)
                <Blank value={applicant.hasCriminalRecord ? applicant.criminalRecordDetail : ""} width={10} />
              </Check>
            </div>

            <p className="mt-[0.8em] indent-[3em]">
              ข้าพเจ้าขอรับรองว่าข้อความข้างต้นทั้งหมดเป็นความจริงทุกประการ หากปรากฏภายหลังว่าข้อความใดไม่เป็นความจริง
              ข้าพเจ้ายินยอมให้บริษัทเลิกจ้างได้ทันทีโดยไม่เรียกร้องค่าชดเชยใดๆ
            </p>
            <SignaturePair
              left={{ role: "ผู้สมัครงาน", name: applicant.fullNameTh }}
              right={{ role: "เจ้าหน้าที่ฝ่ายบุคคล", name: docCheck?.checkedByName }}
            />
          </>
        )}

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
              right={{ role: "ผู้ตรวจรับเอกสาร", name: docCheck?.checkedByName }}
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
              right={{ role: "พยาน / เจ้าหน้าที่ HR", name: docCheck?.checkedByName }}
            />
          </>
        )}

        {/*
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
              บาท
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
