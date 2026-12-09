"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { INTERVIEW_PASSED } from "@/app/(app)/interviews/schema"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { parseDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { EMPLOYMENT_CONTRACT_EDITORS } from "./permissions"
import { employmentContractSchema, type EmploymentContractInput } from "./schema"

/*
 * Server Actions ของสัญญาจ้างงาน ครบ 6 ขั้น:
 * 1. requireRole  2. safeParse  3. db.*  4. audit (ใน transaction เดียวกัน)  5. revalidatePath  6. คืน ActionResult
 */

const ENTITY = "employment_contract"

/**
 * การสัมภาษณ์ต้องมีอยู่จริงและผล "ผ่าน" (ทำสัญญาจ้างได้เฉพาะคนที่ผ่าน)
 * currentInterviewId: ตอนแก้ไข ถ้ายังเป็นการสัมภาษณ์เดิมให้ผ่าน แม้ผลจะเปลี่ยนไปภายหลัง
 */
async function checkInterview(interviewId: number, currentInterviewId?: number): Promise<ActionResult<never> | null> {
  const interview = await db.interview.findUnique({ where: { id: interviewId }, select: { id: true, result: true } })
  if (!interview) {
    return { ok: false, error: "ไม่พบการสัมภาษณ์ที่เลือก อาจถูกลบไปแล้ว", fieldErrors: { interviewId: ["ไม่พบการสัมภาษณ์ที่เลือก"] } }
  }
  if (interview.result !== INTERVIEW_PASSED && interview.id !== currentInterviewId) {
    return {
      ok: false,
      error: "ทำสัญญาจ้างได้เฉพาะผู้ที่ผลสัมภาษณ์ “ผ่าน”",
      fieldErrors: { interviewId: ["ผลการสัมภาษณ์นี้ยังไม่ “ผ่าน”"] },
    }
  }
  return null
}

function toData(input: EmploymentContractInput) {
  return { interviewId: Number(input.interviewId), contractDate: parseDateInput(input.contractDate) }
}

export async function createEmploymentContract(input: EmploymentContractInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(EMPLOYMENT_CONTRACT_EDITORS, "/employment-contracts")
  if (!access.ok) return access
  const user = access.user
  const parsed = employmentContractSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }
  const data = toData(parsed.data)
  const invalid = await checkInterview(data.interviewId)
  if (invalid) return invalid

  const record = await db.$transaction(async (tx) => {
    const created = await tx.employmentContract.create({ data })
    await audit(user, "create", ENTITY, created.id, undefined, tx)
    return created
  })
  revalidatePath("/employment-contracts")
  return { ok: true, data: { id: record.id }, message: "บันทึกสัญญาจ้างเรียบร้อย" }
}

export async function updateEmploymentContract(id: number, input: EmploymentContractInput): Promise<ActionResult> {
  const access = await requireRole(EMPLOYMENT_CONTRACT_EDITORS, "/employment-contracts")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "ไม่พบสัญญานี้" }
  const parsed = employmentContractSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }
  const data = toData(parsed.data)
  const current = await db.employmentContract.findUnique({ where: { id }, select: { interviewId: true } })
  if (!current) return { ok: false, error: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" }
  const invalid = await checkInterview(data.interviewId, current.interviewId)
  if (invalid) return invalid

  const updatedCount = await db.$transaction(async (tx) => {
    const updated = await tx.employmentContract.updateMany({ where: { id }, data })
    if (updated.count > 0) await audit(user, "update", ENTITY, id, undefined, tx)
    return updated.count
  })
  if (updatedCount === 0) return { ok: false, error: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" }

  revalidatePath("/employment-contracts")
  revalidatePath(`/employment-contracts/${id}/edit`)
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteEmploymentContract(id: number): Promise<ActionResult> {
  const access = await requireRole(EMPLOYMENT_CONTRACT_EDITORS, "/employment-contracts")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "ไม่พบสัญญานี้" }

  const deletedCount = await db.$transaction(async (tx) => {
    const deleted = await tx.employmentContract.deleteMany({ where: { id } })
    if (deleted.count > 0) await audit(user, "delete", ENTITY, id, undefined, tx)
    return deleted.count
  })
  if (deletedCount === 0) return { ok: false, error: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" }

  revalidatePath("/employment-contracts")
  return { ok: true, message: "ลบสัญญาจ้างเรียบร้อย" }
}
