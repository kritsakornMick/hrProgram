"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { SearchOption } from "@/components/form/fields"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { parseDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { normalizeOptionQuery } from "@/lib/options"
import { requireRole } from "@/lib/session"
import { emptyToNull, isValidInt4Id, toDecimal, toInt } from "@/lib/validators"
import { findCustomerInterviewOptions } from "./options"
import { CUSTOMER_EDITORS } from "./permissions"
import { customerSchema, type CustomerInput } from "./schema"

const ENTITY = "customer"

const WORK_DAY_ABBREVIATIONS: Record<string, string> = {
  จันทร์: "จ.",
  อังคาร: "อ.",
  พุธ: "พ.",
  พฤหัสบดี: "พฤ.",
  ศุกร์: "ศ.",
  เสาร์: "ส.",
  อาทิตย์: "อา.",
}

function formatWorkingDays(days: string[]) {
  const weekdays = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์"]
  if (weekdays.every((day) => days.includes(day)) && days.length === 5) return "จ.-ศ."
  if ([...weekdays, "เสาร์"].every((day) => days.includes(day)) && days.length === 6) return "จ.-ส."
  if (["เสาร์", "อาทิตย์"].every((day) => days.includes(day)) && days.length === 2) return "ส.-อา."
  return days.map((day) => WORK_DAY_ABBREVIATIONS[day]).filter(Boolean).join(",")
}

/** แปลงข้อมูลที่ผ่าน schema แล้วเป็นข้อมูลสำหรับบันทึก (เงินส่งเป็น string ให้ Prisma Decimal ไม่ให้ทศนิยมเพี้ยน) */
function toCustomerData(data: CustomerInput) {
  const jobType =
    data.jobType === "อื่นๆ" && data.jobTypeOther
      ? `อื่นๆ - ${data.jobTypeOther.trim()}`
      : data.jobType
  const hasNewWorkingInput = data.workingStartTime || data.workingEndTime || data.workingDays.length > 0
  const workingHours = hasNewWorkingInput
    ? `${data.workingDays.length > 0 ? formatWorkingDays(data.workingDays) : ""}${data.workingStartTime && data.workingEndTime ? ` ${data.workingStartTime}-${data.workingEndTime}` : data.workingStartTime ? ` ${data.workingStartTime}` : data.workingEndTime ? ` ${data.workingEndTime}` : ""}`.trim()
    : (data.workingHoursRaw ? data.workingHoursRaw.trim() : null)
  const cleaned = emptyToNull({
    status: data.status,
    jobName: data.jobName,
    jobType,
    customerType: data.customerType,
    workingHours,
    address: data.address,
    phone: data.phone,
    email: data.email,
    note: data.note,
  })

  return {
    ...cleaned,
    name: data.name.trim(),
    companyId: toInt(data.companyId),
    startDate: parseDateInput(data.startDate),
    endDate: parseDateInput(data.endDate),
    awardedYear: data.awardedYear ? toInt(data.awardedYear)! - 543 : null,
    awardedMonth: toInt(data.awardedMonth),
    contractValue: toDecimal(data.contractValue),
    dailyPenalty: data.penaltyUnit === "บาท" ? toDecimal(data.dailyPenalty) : null,
    dailyPenaltyPercent: data.penaltyUnit === "%" ? toDecimal(data.dailyPenaltyPercent) : null,
    headcount: toInt(data.headcount),
    reserveHeadcount: toInt(data.reserveHeadcount),
  }
}

function toContactsData(data: CustomerInput) {
  return data.contacts.map((c) => ({
    ...emptyToNull({ department: c.department, phone: c.phone, email: c.email, note: c.note }),
    name: c.name.trim(),
  }))
}

function toWorkersData(data: CustomerInput) {
  return data.workers.map((w) => ({
    id: w.id,
    data: {
      ...emptyToNull({
        position: w.position,
        equipment: w.equipment,
        note: w.note,
      }),
      interviewId: toInt(w.interviewId),
      name: w.name.trim(),
      startDate: parseDateInput(w.startDate),
      endDate: parseDateInput(w.endDate),
    },
  }))
}

async function parseCustomer(input: CustomerInput, customerId?: number) {
  const parsed = customerSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false as const,
      result: {
        ok: false,
        error: "กรุณาตรวจสอบข้อมูล",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      } satisfies ActionResult,
    }
  }

  const data = toCustomerData(parsed.data)
  if (data.companyId !== null) {
    const company = await db.company.findUnique({ where: { id: data.companyId }, select: { id: true } })
    if (!company) {
      return {
        ok: false as const,
        result: {
          ok: false,
          error: "ไม่พบบริษัทที่เลือก อาจถูกลบไปแล้ว",
          fieldErrors: { companyId: ["ไม่พบบริษัทที่เลือก"] },
        } satisfies ActionResult,
      }
    }
  }

  const workers = toWorkersData(parsed.data)
  const interviewIds = workers
    .map((w) => w.data.interviewId)
    .filter((interviewId): interviewId is number => interviewId !== null)

  if (interviewIds.length > 0) {
    const validInterviews = await db.interview.findMany({
      where: { id: { in: interviewIds } },
      select: { id: true, customerId: true },
    })
    const validMap = new Map(validInterviews.map((row) => [row.id, row.customerId]))
    const invalidId = interviewIds.find((interviewId) => {
      const mappedCustomerId = validMap.get(interviewId)
      if (mappedCustomerId === undefined) return true
      if (customerId !== undefined && mappedCustomerId !== customerId) return true
      return false
    })
    if (invalidId !== undefined) {
      const mappedCustomerId = validMap.get(invalidId)
      const errorMessage =
        mappedCustomerId !== undefined && customerId !== undefined && mappedCustomerId !== customerId
          ? "ไม่สามารถเลือกรายการสัมภาษณ์ข้ามหน่วยงานได้"
          : "ไม่พบรายการสัมภาษณ์ที่เลือกสำหรับพนักงานบางคน"
      return {
        ok: false as const,
        result: {
          ok: false,
          error: errorMessage,
        } satisfies ActionResult,
      }
    }
  }

  return {
    ok: true as const,
    data,
    contacts: toContactsData(parsed.data),
    workers,
    hasWorkersPayload: Array.isArray(input.workers),
  }
}

export async function createCustomer(input: CustomerInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user

  const parsed = await parseCustomer(input)
  if (!parsed.ok) return parsed.result

  const customer = await db.$transaction(async (tx) => {
    const created = await tx.customer.create({
      data: {
        ...parsed.data,
        contacts: parsed.contacts.length > 0 ? { create: parsed.contacts } : undefined,
        workers:
          parsed.workers.length > 0
            ? { create: parsed.workers.map((w) => w.data) }
            : undefined,
      },
    })
    await audit(user, "create", ENTITY, created.id, undefined, tx)
    return created
  })

  revalidatePath("/customers")
  return { ok: true, data: { id: customer.id }, message: "เพิ่มหน่วยงานลูกค้าเรียบร้อย" }
}

export async function updateCustomer(id: number, input: CustomerInput): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสหน่วยงานลูกค้าไม่ถูกต้อง" }

  const parsed = await parseCustomer(input, id)
  if (!parsed.ok) return parsed.result

  const updatedCount = await db.$transaction(async (tx) => {
    const updated = await tx.customer.updateMany({ where: { id }, data: parsed.data })
    if (updated.count === 0) return 0

    await tx.customerContact.deleteMany({ where: { customerId: id } })
    if (parsed.contacts.length > 0) {
      await tx.customerContact.createMany({
        data: parsed.contacts.map((contact) => ({ ...contact, customerId: id })),
      })
    }

    // กันไม่ให้รายชื่อพนักงานและอุปกรณ์หาย หากไม่ได้ส่ง workers มาใน payload
    if (parsed.hasWorkersPayload) {
      const existingWorkers = await tx.customerWorker.findMany({
        where: { customerId: id },
        select: { id: true },
      })
      const existingIds = new Set(existingWorkers.map((w) => w.id))
      const keptIds = new Set(
        parsed.workers
          .map((w) => w.id)
          .filter((workerId): workerId is number => workerId !== undefined && existingIds.has(workerId)),
      )

      const idsToDelete = [...existingIds].filter((workerId) => !keptIds.has(workerId))
      if (idsToDelete.length > 0) {
        await tx.customerWorker.deleteMany({
          where: { customerId: id, id: { in: idsToDelete } },
        })
      }

      for (const worker of parsed.workers) {
        if (worker.id !== undefined && existingIds.has(worker.id)) {
          await tx.customerWorker.update({
            where: { id: worker.id },
            data: worker.data,
          })
        } else {
          await tx.customerWorker.create({
            data: { ...worker.data, customerId: id },
          })
        }
      }
    }

    await audit(user, "update", ENTITY, id, undefined, tx)
    return updated.count
  })
  if (updatedCount === 0) return { ok: false, error: "ไม่พบข้อมูลหน่วยงานลูกค้า อาจถูกลบไปแล้ว" }

  revalidatePath("/customers")
  revalidatePath(`/customers/${id}/edit`)
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteCustomer(id: number): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสหน่วยงานลูกค้าไม่ถูกต้อง" }

  const deletedCount = await db.$transaction(async (tx) => {
    const deleted = await tx.customer.deleteMany({ where: { id, interviews: { none: {} } } })
    if (deleted.count > 0) await audit(user, "delete", ENTITY, id, undefined, tx)
    return deleted.count
  })

  if (deletedCount === 0) {
    const customer = await db.customer.findUnique({
      where: { id },
      select: { _count: { select: { interviews: true } } },
    })
    if (!customer) return { ok: false, error: "ไม่พบข้อมูลหน่วยงานลูกค้า อาจถูกลบไปแล้ว" }
    if (customer._count.interviews > 0) {
      return {
        ok: false,
        error: `ลบไม่ได้ เพราะมีประวัติการสัมภาษณ์/ส่งตัวพนักงานเชื่อมอยู่ ${customer._count.interviews} รายการ`,
      }
    }
    return { ok: false, error: "ลบหน่วยงานลูกค้าไม่สำเร็จ กรุณาลองใหม่" }
  }

  revalidatePath("/customers")
  return { ok: true, message: "ลบหน่วยงานลูกค้าเรียบร้อย" }
}

export async function searchCustomerInterviewWorkerOptions(
  customerId: number,
  query: string,
  includeInterviewId?: number | null,
): Promise<ActionResult<SearchOption[]>> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  if (!isValidInt4Id(customerId)) return { ok: false, error: "รหัสหน่วยงานไม่ถูกต้อง" }

  const options = await findCustomerInterviewOptions({
    customerId,
    query: normalizeOptionQuery(query),
    includeInterviewId: includeInterviewId && isValidInt4Id(includeInterviewId) ? includeInterviewId : null,
  })
  return { ok: true, data: options }
}