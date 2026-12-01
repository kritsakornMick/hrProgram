import "server-only"
import type { ReferralParties } from "@/app/(app)/interview-referrals/types"
import type { Prisma } from "@/generated/prisma/client"
import { parseDateInput, toDateInput } from "@/lib/dates"
import { toInt } from "@/lib/validators"
import { assignmentPartyFields, type AssignmentInput } from "./schema"

/*
 * ข้อมูลพนักงาน/หน่วยงาน/บริษัท และรายชื่อพนักงานผู้ทำหนังสือ ใช้ร่วมกับหนังสือส่งตัวเพื่อเข้าสัมภาษณ์
 * (getReferralParties, getInterviewOptions, getStaffOptions ใน interview-referrals/data.ts)
 */

/** แปลงข้อมูลจากฟอร์มเป็นข้อมูลสำหรับบันทึก */
export function toAssignmentData(d: AssignmentInput) {
  return {
    interviewId: Number(d.interviewId),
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
    startDate: parseDateInput(d.startDate),
  } satisfies Prisma.AssignmentLetterUncheckedCreateInput
}

type AssignmentRow = Prisma.AssignmentLetterGetPayload<object>

/**
 * แปลงข้อมูลจากฐานข้อมูลเป็นค่าในฟอร์ม
 * หนังสือที่บันทึกก่อนมีช่องพนักงาน (employeeName เป็น null) ใช้ข้อมูลจากใบสมัคร (parties) แทน
 */
export function toAssignmentInput(row: AssignmentRow, parties: ReferralParties | null): AssignmentInput {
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
    startDate: toDateInput(row.startDate),
  }
  return {
    interviewId: String(row.interviewId),
    letterNo: row.letterNo ?? "",
    documentDate,
    addressedTo: row.addressedTo ?? "",
    issuedById: row.issuedById ? String(row.issuedById) : "",
    ...(row.employeeName === null && parties ? assignmentPartyFields(parties, documentDate) : saved),
  }
}
