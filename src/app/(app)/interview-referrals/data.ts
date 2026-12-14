import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { parseDateInput, toDateInput } from "@/lib/dates"
import { toInt } from "@/lib/validators"
import { db } from "@/lib/db"
import { SITE } from "@/lib/site"
import { normalizeReferralPurpose, referralPartyFields, type ReferralInput } from "./schema"
import type { ReferralParties, StaffOption } from "./types"

/** ส่วนของ query ที่ต้องใช้เติมข้อมูลพนักงาน หน่วยงาน และบริษัทลงในหนังสือ */
const partiesSelect = {
  id: true,
  position: true,
  startDate: true,
  customer: {
    select: { name: true, company: { select: { nameTh: true, address: true, phone: true, fax: true, email: true } } },
  },
  documentCheck: {
    select: {
      applicant: {
        select: {
          id: true,
          fullNameTh: true,
          position: true,
          nationalId: true,
          birthDate: true,
          educationLevel: true,
          addressNo: true,
          moo: true,
          road: true,
          subdistrict: true,
          district: true,
          province: true,
          mobilePhone: true,
          homePhone: true,
        },
      },
    },
  },
} satisfies Prisma.InterviewSelect

type InterviewWithParties = Prisma.InterviewGetPayload<{ select: typeof partiesSelect }>

function joinAddress(a: InterviewWithParties["documentCheck"]["applicant"]) {
  return [
    a.addressNo,
    a.moo && `หมู่ ${a.moo}`,
    a.road && `ถนน${a.road}`,
    a.subdistrict,
    a.district,
    a.province,
  ]
    .filter(Boolean)
    .join(" ")
}

function toParties(interview: InterviewWithParties): ReferralParties {
  const a = interview.documentCheck.applicant
  const company = interview.customer?.company
  return {
    interviewId: interview.id,
    applicantId: a.id,
    employee: {
      fullName: a.fullNameTh,
      address: joinAddress(a),
      nationalId: a.nationalId ?? "",
      birthDate: toDateInput(a.birthDate),
      educationLevel: a.educationLevel ?? "",
      phone: a.mobilePhone ?? a.homePhone ?? "",
    },
    position: interview.position ?? a.position ?? "",
    startDate: toDateInput(interview.startDate),
    customerName: interview.customer?.name ?? "",
    // เหมือน Access: บริษัทผู้ส่งตัว = บริษัทที่หน่วยงานลูกค้าสังกัด (ไม่มี = ชื่อบริษัทหลัก)
    company: {
      name: company?.nameTh ?? SITE.companyName,
      address: company?.address ?? "",
      phone: company?.phone ?? "",
      fax: company?.fax ?? "",
      email: company?.email ?? "",
    },
  }
}

/** ข้อมูลพนักงานและหน่วยงานของการสัมภาษณ์ 1 รายการ (ไม่พบ = null) */
export async function getReferralParties(interviewId: number) {
  const interview = await db.interview.findUnique({ where: { id: interviewId }, select: partiesSelect })
  return interview ? toParties(interview) : null
}

/** พนักงานผู้ทำหนังสือ (ชื่อ + ตำแหน่ง ใช้ลงท้ายหนังสือ) */
export async function getStaffOptions(): Promise<StaffOption[]> {
  const staff = await db.staff.findMany({
    orderBy: [{ code: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true, position: true },
  })
  return staff.map((s) => ({
    value: String(s.id),
    label: [s.code, s.name, s.position].filter(Boolean).join(" · "),
    name: s.name,
    position: s.position ?? "",
  }))
}

/** แปลงข้อมูลจากฟอร์มเป็นข้อมูลสำหรับบันทึก */
export function toReferralData(d: ReferralInput) {
  return {
    interviewId: Number(d.interviewId),
    purpose: d.purpose,
    letterNo: d.letterNo || null,
    documentDate: parseDateInput(d.documentDate),
    addressedTo: d.addressedTo || null,
    issuedById: d.issuedById ? Number(d.issuedById) : null,
    companyName: d.companyName || null,
    position: d.position || null,
    customerName: d.customerName || null,
    employeeName: d.employeeName || null,
    employeeAddress: d.employeeAddress || null,
    employeeNationalId: d.employeeNationalId || null,
    employeeAge: toInt(d.employeeAge),
    educationLevel: d.educationLevel || null,
    employeePhone: d.employeePhone || null,
  } satisfies Prisma.InterviewReferralLetterUncheckedCreateInput
}

type ReferralRow = Prisma.InterviewReferralLetterGetPayload<object>

/**
 * แปลงข้อมูลจากฐานข้อมูลเป็นค่าในฟอร์ม
 * หนังสือที่บันทึกก่อนมีช่องพนักงาน (employeeName เป็น null) ใช้ข้อมูลจากใบสมัคร (parties) แทน
 */
export function toReferralInput(row: ReferralRow, parties: ReferralParties | null): ReferralInput {
  const documentDate = toDateInput(row.documentDate)
  const saved = {
    companyName: row.companyName ?? "",
    position: row.position ?? "",
    customerName: row.customerName ?? "",
    employeeName: row.employeeName ?? "",
    employeeAddress: row.employeeAddress ?? "",
    employeeNationalId: row.employeeNationalId ?? "",
    employeeAge: row.employeeAge === null ? "" : String(row.employeeAge),
    educationLevel: row.educationLevel ?? "",
    employeePhone: row.employeePhone ?? "",
  }
  return {
    interviewId: String(row.interviewId),
    purpose: normalizeReferralPurpose(row.purpose),
    letterNo: row.letterNo ?? "",
    documentDate,
    addressedTo: row.addressedTo ?? "",
    issuedById: row.issuedById ? String(row.issuedById) : "",
    ...(row.employeeName === null && parties ? referralPartyFields(parties, documentDate) : saved),
  }
}