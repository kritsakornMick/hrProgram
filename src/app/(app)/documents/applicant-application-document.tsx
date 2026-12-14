import Image from "next/image"
import { A4Sheet } from "@/components/document/a4-sheet"
import { formatThaiDateFull } from "@/lib/dates"
import { SITE } from "@/lib/site"
import type { FullApplicantDocumentData } from "./document-templates"

export const APPLICATION_HEADER_BRANDS = ["speedy", "pinnacle"] as const
export type ApplicationHeaderBrand = (typeof APPLICATION_HEADER_BRANDS)[number]

export function parseApplicationHeaderBrand(value: unknown): ApplicationHeaderBrand {
  return value === "pinnacle" ? "pinnacle" : "speedy"
}

const HEADER_BRAND_CONFIG: Record<
  ApplicationHeaderBrand,
  {
    label: string
    logoSrc: string
    logoAlt: string
    logoWidth: number
    logoHeight: number
    companyNameTh: string
    companyNameEn: string
  }
> = {
  speedy: {
    label: "Speedy",
    logoSrc: "/logo-speedy.png",
    logoAlt: "Speedy",
    logoWidth: 700,
    logoHeight: 240,
    companyNameTh: SITE.companyName,
    companyNameEn: "SPEEDY PACKAGE EXPRESS CO., LTD.",
  },
  pinnacle: {
    label: "Pinnacle",
    logoSrc: "/logo-pinnacle.png",
    logoAlt: "Pinnacle Source Co., Ltd.",
    // ขนาดจริงของไฟล์ public/logo-pinnacle.png (ใช้คำนวณสัดส่วนภาพก่อนโหลดเสร็จ)
    logoWidth: 500,
    logoHeight: 396,
    companyNameTh: "บริษัท พินนาเคิล ซอร์ส จำกัด",
    companyNameEn: "PINNACLE SOURCE CO., LTD.",
  },
}

export type ApplicantApplicationPreviewData = Pick<
  FullApplicantDocumentData,
  | "appliedAt"
  | "position"
  | "expectedSalary"
  | "fullNameTh"
  | "fullNameEn"
  | "applicantPhotoUrl"
  | "nationalId"
  | "idCardIssuedAt"
  | "idCardExpiresAt"
  | "birthDate"
  | "weightKg"
  | "heightCm"
  | "ethnicity"
  | "nationality"
  | "religion"
  | "currentAddress"
  | "addressNo"
  | "moo"
  | "road"
  | "subdistrict"
  | "district"
  | "province"
  | "homePhone"
  | "mobilePhone"
  | "livingWith"
  | "residencePhone"
  | "fatherName"
  | "fatherOccupation"
  | "motherName"
  | "motherOccupation"
  | "siblingsCount"
  | "birthOrder"
  | "maritalStatus"
  | "spouseName"
  | "spousePhone"
  | "childrenCount"
  | "isPregnant"
  | "pregnancyMonths"
  | "militaryStatus"
  | "educationLevel"
  | "lastInstitution"
  | "institutionProvince"
  | "major"
  | "gpa"
  | "graduationYear"
  | "languageSkills"
  | "languageDetail"
  | "thaiTypingWpm"
  | "englishTypingWpm"
  | "canUseWord"
  | "canUseExcel"
  | "canUsePowerpoint"
  | "otherComputerSkills"
  | "otherSkills"
  | "hasMotorcycleLicense"
  | "hasCarLicense"
  | "carLicenseType"
  | "licenseIssuedAt"
  | "licenseExpiresAt"
  | "lastEmployer"
  | "lastPosition"
  | "lastSalary"
  | "lastWorkDuration"
  | "leavingReason"
  | "jobSource"
  | "emergencyContactName"
  | "emergencyContactRelation"
  | "emergencyContactPhone"
  | "hasCriminalRecord"
  | "criminalRecordDetail"
  | "applicantSignature"
  | "signatureDate"
>

export function ApplicantApplicationDocument({
  applicant,
  size,
  headerBrand = "speedy",
}: {
  applicant: ApplicantApplicationPreviewData
  size: "fit" | "actual"
  headerBrand?: ApplicationHeaderBrand
}) {
  const brand = HEADER_BRAND_CONFIG[headerBrand]
  const address = applicant.currentAddress || [
    applicant.addressNo && `บ้านเลขที่ ${applicant.addressNo}`,
    applicant.moo && `หมู่ ${applicant.moo}`,
    applicant.road && `ถนน${applicant.road}`,
    applicant.subdistrict && withPrefix(applicant.subdistrict, /^(ตำบล|แขวง|ต\.)/, "ตำบล/แขวง "),
    applicant.district && withPrefix(applicant.district, /^(อำเภอ|เขต|อ\.)/, "อำเภอ/เขต "),
    applicant.province && withPrefix(applicant.province, /^(จังหวัด|จ\.|กรุงเทพ)/, "จังหวัด"),
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <A4Sheet size={size} className="[overflow-wrap:anywhere] font-sans text-[0.78em] leading-[1.35]">
      <header className="mb-2 border-b border-border pb-2 leading-[1.35]">
        <div className="grid grid-cols-[auto_1fr] items-center gap-3">
          <Image
            src={brand.logoSrc}
            alt={brand.logoAlt}
            width={brand.logoWidth}
            height={brand.logoHeight}
            unoptimized
            className="h-11 w-auto object-contain"
          />
          <div className="text-right">
            <p className="text-[1.05em] font-bold">{brand.companyNameTh}</p>
            <p className="text-[0.8em] text-muted-foreground">{brand.companyNameEn}</p>
          </div>
        </div>
        <div className="mt-1.5 text-center">
          <h1 className="text-[1.6em] font-bold">ใบสมัครงาน</h1>
          <p className="text-[0.9em]">JOB APPLICATION FORM</p>
          <p className="text-[0.8em] text-muted-foreground">
            กรุณากรอกข้อมูลให้ครบถ้วน | เพื่อใช้ในการพิจารณาโดยฝ่ายทรัพยากรบุคคลของบริษัท
          </p>
        </div>
      </header>

      <div className="grid grid-cols-[1fr_7.5em] gap-3">
        <div>
          <div className="grid grid-cols-4 gap-2">
            <ApplicationField label="วันที่สมัคร" value={formatThaiDateFull(applicant.appliedAt)} />
            <ApplicationField className="col-span-2" label="ตำแหน่งที่สมัคร" value={applicant.position} />
            <ApplicationField label="เงินเดือนที่ต้องการ" value={applicant.expectedSalary && `${applicant.expectedSalary} บาท`} />
          </div>

          <ApplicationSection title="1. ข้อมูลส่วนตัว">
            <div className="grid grid-cols-2 gap-2">
              <ApplicationField label="ชื่อ-สกุล (ไทย)" value={applicant.fullNameTh} />
              <ApplicationField label="ชื่อ-สกุล (ENG)" value={applicant.fullNameEn} />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <ApplicationField label="หมายเลขบัตรประชาชน" value={applicant.nationalId} />
              <ApplicationField label="วันที่ออกบัตร" value={formatThaiDateFull(applicant.idCardIssuedAt)} />
              <ApplicationField label="วันที่บัตรหมดอายุ" value={formatThaiDateFull(applicant.idCardExpiresAt)} />
            </div>
          </ApplicationSection>
        </div>
        <div className="space-y-1 border border-dashed border-muted-foreground/40 p-1.5 text-center">
          <p className="font-bold">รูปถ่ายผู้สมัคร</p>
          <div className="flex min-h-[6em] items-center justify-center border border-border text-[0.8em] text-muted-foreground">
            {applicant.applicantPhotoUrl ? (
              <Image
                src={applicant.applicantPhotoUrl}
                alt="รูปถ่ายผู้สมัคร"
                width={120}
                height={160}
                unoptimized
                className="max-h-24 w-auto object-contain"
              />
            ) : (
              "ขนาด 1 นิ้ว / 2 นิ้ว"
            )}
          </div>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-1">
        <ApplicationField label="ที่อยู่ที่ติดต่อได้" value={address} />
      </div>
      <div className="grid grid-cols-6 gap-2">
        <ApplicationField label="โทรศัพท์บ้าน" value={applicant.homePhone} />
        <ApplicationField label="โทรศัพท์มือถือ" value={applicant.mobilePhone} />
        <ApplicationField label="วันเกิด" value={formatThaiDateFull(applicant.birthDate)} />
        <ApplicationField label="อายุ (ปี)" value={ageAtDate(applicant.birthDate, applicant.appliedAt)} />
        <ApplicationField label="น้ำหนัก (กก.)" value={applicant.weightKg} />
        <ApplicationField label="ส่วนสูง (ซม.)" value={applicant.heightCm} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <ApplicationField label="เชื้อชาติ" value={applicant.ethnicity} />
        <ApplicationField label="สัญชาติ" value={applicant.nationality} />
        <ApplicationField label="ศาสนา" value={applicant.religion} />
      </div>

      <ApplicationSection title="2. ข้อมูลครอบครัว">
        <div className="grid grid-cols-4 gap-2">
          <ApplicationField label="ชื่อบิดา" value={applicant.fatherName} />
          <ApplicationField label="บิดาอาชีพ" value={applicant.fatherOccupation} />
          <ApplicationField label="ชื่อมารดา" value={applicant.motherName} />
          <ApplicationField label="มารดาอาชีพ" value={applicant.motherOccupation} />
        </div>
        <div className="grid grid-cols-4 gap-2">
          <ApplicationField label="จำนวนพี่น้อง (คน)" value={applicant.siblingsCount} />
          <ApplicationField label="เป็นคนที่" value={applicant.birthOrder} />
          <ApplicationField label="ปัจจุบันพักอยู่กับ" value={applicant.livingWith} />
          <ApplicationField label="โทรศัพท์ที่พัก" value={applicant.residencePhone} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <ApplicationField label="สถานภาพสมรส" value={applicant.maritalStatus} />
          <ApplicationField label="ชื่อคู่สมรส" value={applicant.spouseName} />
          <ApplicationField label="โทรศัพท์คู่สมรส" value={applicant.spousePhone} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <ApplicationField label="จำนวนบุตร (คน)" value={applicant.childrenCount} />
          <ApplicationField
            label="ตั้งครรภ์"
            value={applicant.isPregnant ? `มี${applicant.pregnancyMonths ? ` (${applicant.pregnancyMonths} เดือน)` : ""}` : "ไม่มี"}
          />
          <ApplicationField label="ราชการทหาร" value={applicant.militaryStatus} />
        </div>
      </ApplicationSection>

      <ApplicationSection title="3. ประวัติการศึกษาล่าสุด">
        <div className="grid grid-cols-6 gap-2">
          <ApplicationField label="ระดับการศึกษา" value={applicant.educationLevel} />
          <ApplicationField className="col-span-2" label="ชื่อสถานศึกษา (ล่าสุด)" value={applicant.lastInstitution} />
          <ApplicationField label="เกรดเฉลี่ย" value={applicant.gpa} />
          <ApplicationField label="สาขาวิชา" value={applicant.major} />
          <ApplicationField label="ปีที่สำเร็จ (พ.ศ.)" value={applicant.graduationYear} />
        </div>
        <ApplicationField label="จังหวัดที่ตั้งสถานศึกษา" value={applicant.institutionProvince} />
      </ApplicationSection>

      <ApplicationSection title="4. ความสามารถพิเศษ">
        <div className="grid grid-cols-5 gap-2">
          <ApplicationField label="ความสามารถด้านภาษา" value={applicant.languageSkills} />
          <ApplicationField label="พูด-อ่าน-เขียน" value={applicant.languageDetail} />
          <ApplicationField label="พิมพ์ดีดไทย (คำ/นาที)" value={applicant.thaiTypingWpm} />
          <ApplicationField label="พิมพ์ดีด ENG (คำ/นาที)" value={applicant.englishTypingWpm} />
          <ApplicationField label="อื่นๆ (ระบุ)" value={applicant.otherSkills} />
        </div>
        <ApplicationField label="คอมพิวเตอร์อื่นๆ" value={applicant.otherComputerSkills} />
        <div className="grid grid-cols-2 gap-2">
          <ApplicationChecks
            label="ความสามารถพิเศษด้านคอมพิวเตอร์"
            checks={[
              ["WORD", applicant.canUseWord],
              ["EXCEL", applicant.canUseExcel],
              ["POWERPOINT", applicant.canUsePowerpoint],
            ]}
          />
          <ApplicationChecks
            label="ใบขับขี่"
            checks={[
              ["รถจักรยานยนต์", applicant.hasMotorcycleLicense],
              ["รถยนต์", applicant.hasCarLicense],
            ]}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <ApplicationField label="ชนิดใบขับขี่รถยนต์" value={applicant.carLicenseType} />
          <ApplicationField label="วันที่ออกใบขับขี่" value={formatThaiDateFull(applicant.licenseIssuedAt)} />
          <ApplicationField label="วันหมดอายุใบขับขี่" value={formatThaiDateFull(applicant.licenseExpiresAt)} />
        </div>
      </ApplicationSection>

      <ApplicationSection title="5. ประสบการณ์ทำงาน (ล่าสุด)">
        <div className="grid grid-cols-5 gap-2">
          <ApplicationField className="col-span-2" label="ชื่อหน่วยงานที่ทำงาน" value={applicant.lastEmployer} />
          <ApplicationField label="ตำแหน่งงาน" value={applicant.lastPosition} />
          <ApplicationField label="เงินเดือน (บาท)" value={applicant.lastSalary} />
          <ApplicationField label="ระยะเวลา (ปี)" value={applicant.lastWorkDuration} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <ApplicationField label="สาเหตุที่ออก" value={applicant.leavingReason} />
          <ApplicationField label="ทราบข่าวรับสมัครงานจาก" value={applicant.jobSource} />
        </div>
        <div className="grid grid-cols-4 gap-2">
          <ApplicationField label="กรณีฉุกเฉินติดต่อ" value={applicant.emergencyContactName} />
          <ApplicationField label="ความสัมพันธ์" value={applicant.emergencyContactRelation} />
          <ApplicationField label="โทรศัพท์ผู้ฉุกเฉิน" value={applicant.emergencyContactPhone} />
          <ApplicationField label="ประวัติอาชญากรรม" value={applicant.hasCriminalRecord ? "เคย" : "ไม่เคย"} />
        </div>
        <ApplicationField label="รายละเอียดคดี (ถ้ามี)" value={applicant.criminalRecordDetail} />
      </ApplicationSection>

      <div className="mt-3 space-y-3">
        <p className="indent-8">
          ข้าพเจ้าขอรับรองว่า ข้อความที่กล่าวไว้ข้างต้นทั้งหมดนี้ เป็นความจริงทุกประการ
          หากตรวจพบภายหลังว่าข้อมูลใดไม่ตรงกับความจริง ข้าพเจ้ายินยอมให้บริษัทเลิกจ้างได้ทันที
          โดยข้าพเจ้าจะไม่เรียกร้องสิทธิประโยชน์ใด ๆ
          และยินยอมให้บริษัทใช้ข้อมูลของข้าพเจ้าเพื่อประโยชน์ในการสมัครงานเท่านั้น
        </p>
        <div className="grid grid-cols-2 gap-6">
          <ApplicationField label="ลงชื่อผู้สมัคร" value={applicant.applicantSignature} />
          <ApplicationField label="วันที่ลงลายมือชื่อ" value={formatThaiDateFull(applicant.signatureDate)} />
        </div>
      </div>
    </A4Sheet>
  )
}

function ApplicationSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-1 space-y-1 border-t-2 border-brand-orange pt-1.5">
      <h2 className="font-bold">{title}</h2>
      {children}
    </section>
  )
}

function ApplicationField({
  label,
  value,
  className,
}: {
  label: string
  value: React.ReactNode
  className?: string
}) {
  const hasValue = value !== null && value !== undefined && value !== ""
  return (
    <div className={`min-w-0 ${className ?? ""}`}>
      <p className="text-[0.95em]">{label}</p>
      <div className="min-h-[1.65em] break-words border-b border-muted-foreground/35 px-0.5 pb-0.5">
        {hasValue ? value : "\u00a0"}
      </div>
    </div>
  )
}

function ApplicationChecks({
  label,
  checks,
}: {
  label: string
  checks: [string, boolean][]
}) {
  return (
    <div className="min-w-0">
      <p className="text-[0.95em]">{label}</p>
      <div className="flex min-h-[1.65em] flex-wrap gap-x-2 border-b border-muted-foreground/35 px-0.5 pb-0.5">
        {checks.map(([name, checked]) => (
          <span key={name}>{checked ? "☑" : "☐"} {name}</span>
        ))}
      </div>
    </div>
  )
}

function withPrefix(value: string, already: RegExp, prefix: string) {
  return already.test(value) ? value : `${prefix}${value}`
}

function ageAtDate(birthDate: Date | null, atDate: Date) {
  if (!birthDate) return ""
  let age = atDate.getUTCFullYear() - birthDate.getUTCFullYear()
  const monthDifference = atDate.getUTCMonth() - birthDate.getUTCMonth()
  if (monthDifference < 0 || (monthDifference === 0 && atDate.getUTCDate() < birthDate.getUTCDate())) age -= 1
  return age >= 0 ? age : ""
}