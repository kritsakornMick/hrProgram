import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { parseDateInput, toDateInput } from "@/lib/dates"
import type { AssignmentInput } from "./schema"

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
  } satisfies Prisma.AssignmentLetterUncheckedCreateInput
}

type AssignmentRow = Prisma.AssignmentLetterGetPayload<object>

/** แปลงข้อมูลจากฐานข้อมูลเป็นค่าในฟอร์ม */
export function toAssignmentInput(row: AssignmentRow): AssignmentInput {
  return {
    interviewId: String(row.interviewId),
    letterNo: row.letterNo ?? "",
    documentDate: toDateInput(row.documentDate),
    addressedTo: row.addressedTo ?? "",
    issuedById: row.issuedById ? String(row.issuedById) : "",
  }
}
