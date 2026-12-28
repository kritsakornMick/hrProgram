"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { HR_ROLES } from "@/lib/permissions"
import { requireRole } from "@/lib/session"
import { emptyToNull, isValidInt4Id } from "@/lib/validators"
import { interviewSchema, type InterviewInput } from "./schema"

const CAN_MANAGE_INTERVIEW = HR_ROLES
const CONFLICT_MESSAGE = "มีคนแก้ไปก่อน กรุณาโหลดใหม่"

function parseInterviewPayload(data: InterviewInput) {
  const cleaned = emptyToNull({
    result: data.result,
    resultReason: data.resultReason,
    employmentStatus: data.employmentStatus,
    wageType: data.wageType,
    position: data.position,
    comment: data.comment,
    bankName: data.bankName,
    bankAccountNo: data.bankAccountNo,
  })

  return {
    ...cleaned,
    documentCheckId: Number.parseInt(data.documentCheckId, 10),
    customerId: data.customerId ? Number.parseInt(data.customerId, 10) : null,
    staffId: data.staffId ? Number.parseInt(data.staffId, 10) : null,
    interviewedAt: data.interviewedAt ? new Date(`${data.interviewedAt}T00:00:00.000Z`) : null,
    wageRate: data.wageRate ? Number(data.wageRate) : null,
    startDate: data.startDate ? new Date(`${data.startDate}T00:00:00.000Z`) : null,
    probationDays: data.probationDays ? Number.parseInt(data.probationDays, 10) : null,
    probationStartDate: data.probationStartDate ? new Date(`${data.probationStartDate}T00:00:00.000Z`) : null,
    probationEndDate: data.probationEndDate ? new Date(`${data.probationEndDate}T00:00:00.000Z`) : null,
  }
}

/** แปลงเงินได้อื่น ๆ จากฟอร์มเป็นแถวที่บันทึก (ลำดับตามที่กรอก) */
function parseAllowances(data: InterviewInput) {
  return (data.allowances ?? []).map((item, index) => ({
    name: item.name,
    amount: Number(item.amount),
    unit: item.unit || null,
    sortOrder: index,
  }))
}

async function validateForeignKeys(
  payload: ReturnType<typeof parseInterviewPayload>,
  excludeInterviewId?: number,
): Promise<string | null> {
  const [docCheck, existingInterview, customer, staff] = await Promise.all([
    db.documentCheck.findUnique({ where: { id: payload.documentCheckId }, select: { id: true } }),
    db.interview.findFirst({
      where: {
        documentCheckId: payload.documentCheckId,
        ...(excludeInterviewId ? { id: { not: excludeInterviewId } } : {}),
      },
      select: { id: true },
    }),
    payload.customerId
      ? db.customer.findUnique({ where: { id: payload.customerId }, select: { id: true } })
      : Promise.resolve({ id: 0 }),
    payload.staffId
      ? db.staff.findUnique({ where: { id: payload.staffId }, select: { id: true } })
      : Promise.resolve({ id: 0 }),
  ])

  if (!docCheck) return "ไม่พบข้อมูลใบตรวจเอกสารสมัครงานที่เลือก"
  if (existingInterview) return "ผู้สมัครรายการนี้มีประวัติการสัมภาษณ์ในระบบแล้ว"
  if (payload.customerId && !customer) return "ไม่พบข้อมูลหน่วยงานลูกค้าที่เลือก"
  if (payload.staffId && !staff) return "ไม่พบข้อมูลพนักงานผู้สัมภาษณ์ที่เลือก"
  return null
}

export async function createInterview(input: InterviewInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(CAN_MANAGE_INTERVIEW, "/interviews")
  if (!access.ok) return access
  const user = access.user
  const parsed = interviewSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: "กรุณาตรวจสอบข้อมูล",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    }
  }

  const payload = parseInterviewPayload(parsed.data)
  const fkError = await validateForeignKeys(payload)
  if (fkError) {
    return { ok: false, error: fkError }
  }

  const interview = await db.interview.create({
    data: { ...payload, allowances: { create: parseAllowances(parsed.data) } },
  })

  await audit(user, "create", "interview", interview.id)
  revalidatePath("/interviews")
  return { ok: true, data: { id: interview.id }, message: "บันทึกผลการสัมภาษณ์เรียบร้อย" }
}

export async function updateInterview(id: number, input: InterviewInput): Promise<ActionResult> {
  const access = await requireRole(CAN_MANAGE_INTERVIEW, "/interviews")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) {
    return { ok: false, error: "รหัสข้อมูลการสัมภาษณ์ไม่ถูกต้อง" }
  }

  const parsed = interviewSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      error: "กรุณาตรวจสอบข้อมูล",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    }
  }

  const existing = await db.interview.findUnique({ where: { id }, select: { id: true } })
  if (!existing) {
    return { ok: false, error: "ไม่พบข้อมูลการสัมภาษณ์ที่ต้องการแก้ไข" }
  }

  const payload = parseInterviewPayload(parsed.data)
  const fkError = await validateForeignKeys(payload, id)
  if (fkError) {
    return { ok: false, error: fkError }
  }

  // updateMany ไม่ throw ถ้าข้อมูลถูกลบไประหว่างที่กำลังแก้ หรือถ้า updatedAt ไม่ตรง (Optimistic Locking)
  // เงินได้อื่น ๆ ลบของเดิมแล้วใส่ตามฟอร์มใหม่ทั้งชุด ใน transaction เดียวกัน
  const allowances = parseAllowances(parsed.data)
  let clientUpdatedAt: Date | undefined
  if (parsed.data.updatedAt) {
    const parsedDate = new Date(parsed.data.updatedAt)
    if (Number.isNaN(parsedDate.getTime())) {
      return { ok: false, error: "ข้อมูลเวอร์ชันไม่ถูกต้อง กรุณาโหลดใหม่" }
    }
    clientUpdatedAt = parsedDate
  }
  const now = new Date()

  const status = await db.$transaction(async (tx) => {
    const updated = await tx.interview.updateMany({
      where: {
        id,
        ...(clientUpdatedAt ? { updatedAt: clientUpdatedAt } : {}),
      },
      data: {
        ...payload,
        updatedAt: now,
      },
    })

    if (updated.count === 0) {
      const stillExists = await tx.interview.findUnique({ where: { id }, select: { id: true } })
      return stillExists ? "conflict" : "not_found"
    }

    await tx.interviewAllowance.deleteMany({ where: { interviewId: id } })
    if (allowances.length > 0) {
      await tx.interviewAllowance.createMany({
        data: allowances.map((item) => ({ ...item, interviewId: id })),
      })
    }
    return "ok"
  })

  if (status === "conflict") {
    return { ok: false, error: CONFLICT_MESSAGE }
  }
  if (status === "not_found") {
    return { ok: false, error: "ไม่พบข้อมูลการสัมภาษณ์ที่ต้องการแก้ไข อาจถูกลบไปแล้ว" }
  }

  await audit(user, "update", "interview", id)
  revalidatePath("/interviews")
  revalidatePath(`/interviews/${id}/edit`)
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteInterview(id: number): Promise<ActionResult> {
  const access = await requireRole(CAN_MANAGE_INTERVIEW, "/interviews")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) {
    return { ok: false, error: "รหัสข้อมูลการสัมภาษณ์ไม่ถูกต้อง" }
  }

  // ลบด้วยคำสั่งเดียวที่มีเงื่อนไข "ไม่มีเอกสารปลายทาง" อยู่ใน WHERE
  // (นับก่อนแล้วค่อยลบ แม้อยู่ใน transaction ก็ยังมีช่องให้สัญญาที่บันทึกแทรกเข้ามาถูก cascade ลบไปด้วย)
  const deleted = await db.interview.deleteMany({
    where: {
      id,
      employmentContracts: { none: {} },
      backgroundChecks: { none: {} },
      interviewReferrals: { none: {} },
      assignmentLetters: { none: {} },
      guaranteeContracts: { none: {} },
    },
  })

  if (deleted.count === 0) {
    // ลบไม่ได้: หาสาเหตุเพื่อแจ้งผู้ใช้ (ไม่มีข้อมูลแล้ว หรือมีเอกสารปลายทางเชื่อมอยู่)
    const target = await db.interview.findUnique({
      where: { id },
      select: {
        _count: {
          select: {
            employmentContracts: true,
            backgroundChecks: true,
            interviewReferrals: true,
            assignmentLetters: true,
            guaranteeContracts: true,
          },
        },
      },
    })
    if (!target) {
      return { ok: false, error: "ไม่พบข้อมูลการสัมภาษณ์ที่ต้องการลบ อาจถูกลบไปแล้ว" }
    }
    const totalRefs = Object.values(target._count).reduce((sum, n) => sum + n, 0)
    return { ok: false, error: `ลบไม่ได้ เพราะมีเอกสารหรือสัญญาปลายทางเชื่อมอยู่ ${totalRefs} รายการ` }
  }

  await audit(user, "delete", "interview", id)
  revalidatePath("/interviews")
  return { ok: true, message: "ลบข้อมูลการสัมภาษณ์เรียบร้อย" }
}