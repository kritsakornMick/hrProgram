"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getReferralParties } from "@/app/(app)/interview-referrals/data"
import { INTERVIEW_PASSED } from "@/app/(app)/interviews/schema"
import type { ReferralParties } from "@/app/(app)/interview-referrals/types"
import type { ActionResult } from "@/lib/action-result"
import { audit, auditView } from "@/lib/audit"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { toAssignmentData } from "./data"
import { ASSIGNMENT_EDITORS } from "./permissions"
import { assignmentSchema, type AssignmentInput } from "./schema"

/*
 * Server Actions ของหนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน ทำครบ 6 ขั้นตาม AGENTS.md:
 * 1. requireRole  2. safeParse  3. db.*  4. audit  5. revalidatePath  6. คืน ActionResult
 */

const ENTITY = "assignment_letter"
/**
 * การสัมภาษณ์ต้องมีอยู่จริงและผล "ผ่าน" (ตาม Access) และพนักงานผู้ทำหนังสือต้องมีอยู่จริง
 * currentInterviewId: ตอนแก้ไข ถ้ายังเป็นการสัมภาษณ์เดิมให้ผ่าน แม้ผลจะเปลี่ยนไปภายหลัง
 */
async function checkReferences(
  data: AssignmentInput,
  currentInterviewId?: number,
): Promise<ActionResult<never> | null> {
  const interviewId = Number(data.interviewId)
  const [interview, staff] = await Promise.all([
    db.interview.findUnique({ where: { id: interviewId }, select: { id: true, result: true } }),
    data.issuedById ? db.staff.findUnique({ where: { id: Number(data.issuedById) }, select: { id: true } }) : null,
  ])
  if (!interview) {
    return {
      ok: false,
      error: "ไม่พบการสัมภาษณ์ที่เลือก อาจถูกลบไปแล้ว",
      fieldErrors: { interviewId: ["ไม่พบการสัมภาษณ์ที่เลือก"] },
    }
  }
  if (interview.result !== INTERVIEW_PASSED && interview.id !== currentInterviewId) {
    return {
      ok: false,
      error: "ส่งตัวเข้าปฏิบัติงานได้เฉพาะผู้ที่ผลสัมภาษณ์ “ผ่าน”",
      fieldErrors: { interviewId: ["ผลการสัมภาษณ์นี้ยังไม่ “ผ่าน”"] },
    }
  }
  if (data.issuedById && !staff) {
    return {
      ok: false,
      error: "ไม่พบพนักงานที่เลือก อาจถูกลบไปแล้ว",
      fieldErrors: { issuedById: ["ไม่พบพนักงานที่เลือก"] },
    }
  }
  return null
}

export async function createAssignment(input: AssignmentInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(ASSIGNMENT_EDITORS, "/assignment-letters")
  if (!access.ok) return access
  const user = access.user
  const parsed = assignmentSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }
  const refError = await checkReferences(parsed.data)
  if (refError) return refError

  const record = await db.assignmentLetter.create({
    data: toAssignmentData(parsed.data),
    select: { id: true },
  })
  await audit(user, "create", ENTITY, record.id)
  revalidatePath("/assignment-letters")
  return { ok: true, data: { id: record.id }, message: `บันทึกหนังสือลำดับที่ ${record.id} เรียบร้อย` }
}

export async function updateAssignment(id: number, input: AssignmentInput): Promise<ActionResult> {
  const access = await requireRole(ASSIGNMENT_EDITORS, "/assignment-letters")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "ไม่พบหนังสือนี้" }
  const parsed = assignmentSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }
  const existing = await db.assignmentLetter.findUnique({ where: { id }, select: { interviewId: true } })
  if (!existing) return { ok: false, error: "ไม่พบหนังสือนี้ อาจถูกลบไปแล้ว" }
  const refError = await checkReferences(parsed.data, existing.interviewId)
  if (refError) return refError

  // updateMany ไม่ error ถ้าหนังสือถูกลบไประหว่างแก้ (update จะเป็นหน้า 500)
  const updated = await db.assignmentLetter.updateMany({ where: { id }, data: toAssignmentData(parsed.data) })
  if (updated.count === 0) return { ok: false, error: "ไม่พบหนังสือนี้ อาจถูกลบไปแล้ว" }

  await audit(user, "update", ENTITY, id)
  revalidatePath("/assignment-letters")
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteAssignment(id: number): Promise<ActionResult> {
  const access = await requireRole(ASSIGNMENT_EDITORS, "/assignment-letters")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "ไม่พบหนังสือนี้" }
  const deleted = await db.assignmentLetter.deleteMany({ where: { id } })
  if (deleted.count === 0) return { ok: false, error: "ไม่พบหนังสือนี้ อาจถูกลบไปแล้ว" }

  await audit(user, "delete", ENTITY, id)
  revalidatePath("/assignment-letters")
  return { ok: true, message: "ลบหนังสือเรียบร้อย" }
}

/**
 * ดึงข้อมูลพนักงาน (ชื่อ ที่อยู่ เลขบัตร วันที่เริ่มงาน) ของการสัมภาษณ์ที่เลือก เพื่อแสดงในตัวอย่างหนังสือ
 * เป็นการเปิดดูข้อมูลส่วนบุคคลของผู้สมัคร จึงบันทึก audit "view" ด้วย (PDPA)
 */
export async function loadAssignmentParties(interviewId: number): Promise<ActionResult<ReferralParties>> {
  const access = await requireRole(ASSIGNMENT_EDITORS, "/assignment-letters")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(interviewId)) return { ok: false, error: "ไม่พบการสัมภาษณ์ที่เลือก" }

  const parties = await getReferralParties(interviewId)
  if (!parties) return { ok: false, error: "ไม่พบการสัมภาษณ์ที่เลือก อาจถูกลบไปแล้ว" }

  await auditView(user, "applicant", parties.applicantId)
  return { ok: true, data: parties }
}
