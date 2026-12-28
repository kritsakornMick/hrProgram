"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { CUSTOMER_CANCELLED_STATUS } from "@/lib/contract-expiry"
import { parseDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { normalizeOptionQuery } from "@/lib/options"
import { requireRole } from "@/lib/session"
import { deleteUpload } from "@/lib/storage"
import { emptyToNull, isValidInt4Id, toInt } from "@/lib/validators"
import { INTERVIEW_PASSED } from "../interviews/schema"
import { type CustomerInterviewOption, findCustomerInterviewOptions } from "./options"
import { CUSTOMER_EDITORS } from "./permissions"
import { customerWorkersSchema, type CustomerWorkersInput } from "./schema"

/*
 * ข้อมูลหน่วยงานลูกค้ากรอกที่ระบบการตลาดที่เดียว แล้วส่งเข้ามาทาง /api/internal/customers (ดู sync.ts)
 * ฝั่ง HR จึงมีแค่ รายชื่อพนักงานประจำหน่วยงาน และการลบข้อมูลที่ไม่ผูกกับระบบการตลาดแล้ว
 */
const ENTITY = "customer"
const CONFLICT_MESSAGE = "มีคนแก้ไปก่อน กรุณาโหลดใหม่"

function toWorkersData(data: CustomerWorkersInput) {
  return data.workers.map((worker) => ({
    id: worker.id,
    updatedAt: worker.updatedAt,
    interviewId: toInt(worker.interviewId),
    data: {
      ...emptyToNull({ position: worker.position, equipment: worker.equipment, note: worker.note }),
      name: worker.name.trim(),
      startDate: parseDateInput(worker.startDate),
      endDate: parseDateInput(worker.endDate),
    },
  }))
}

/**
 * พนักงานที่เพิ่มใหม่จากการสัมภาษณ์ ต้องเป็นคนที่ผ่านสัมภาษณ์ของหน่วยงานนี้ คืนข้อความ error หรือ null
 * คนที่บันทึกไว้แล้วไม่ตรวจซ้ำ เพราะการสัมภาษณ์อาจถูกย้ายหน่วยงานหรือแก้ผลภายหลัง ต้องยังบันทึกได้
 */
async function checkNewWorkers(customerId: number, workers: ReturnType<typeof toWorkersData>) {
  if (workers.every((worker) => worker.interviewId === null)) return null

  const saved = await db.customerWorker.findMany({ where: { customerId }, select: { id: true, interviewId: true } })
  const savedInterviewIds = new Map(saved.map((worker) => [worker.id, worker.interviewId]))
  const isSaved = (worker: { id?: number }) => worker.id !== undefined && savedInterviewIds.has(worker.id)

  const keptInterviewIds = new Set(workers.filter(isSaved).map((worker) => savedInterviewIds.get(worker.id!)))
  const picked = workers.flatMap((worker) =>
    !isSaved(worker) && worker.interviewId !== null ? [{ interviewId: worker.interviewId, name: worker.data.name }] : [],
  )
  if (picked.length === 0) return null
  const duplicate = picked.find((worker) => keptInterviewIds.has(worker.interviewId))
  if (duplicate) return `${duplicate.name} อยู่ในรายชื่อของหน่วยงานนี้แล้ว`

  const passed = await db.interview.findMany({
    where: { id: { in: picked.map((worker) => worker.interviewId) }, customerId, result: INTERVIEW_PASSED },
    select: { id: true },
  })
  const passedIds = new Set(passed.map((interview) => interview.id))
  const invalid = picked.find((worker) => !passedIds.has(worker.interviewId))
  return invalid
    ? `${invalid.name} ไม่ได้อยู่ในรายชื่อผู้ผ่านสัมภาษณ์ของหน่วยงานนี้แล้ว กรุณาลบออกแล้วเลือกใหม่`
    : null
}

export async function saveCustomerWorkers(customerId: number, input: CustomerWorkersInput): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(customerId)) return { ok: false, error: "รหัสหน่วยงานลูกค้าไม่ถูกต้อง" }

  const parsed = customerWorkersSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }
  const workers = toWorkersData(parsed.data)
  const workerError = await checkNewWorkers(customerId, workers)
  if (workerError) return { ok: false, error: workerError }

  const clientUpdatedAtById = new Map(
    input.workers
      .filter((worker): worker is typeof worker & { id: number; updatedAt: string } =>
        worker.id !== undefined && Boolean(worker.updatedAt),
      )
      .map((worker) => [worker.id, new Date(worker.updatedAt).getTime()]),
  )

  try {
    const found = await db.$transaction(async (tx) => {
      // แตะแถวหน่วยงานก่อน เพื่อล็อกไม่ให้การลบจากระบบการตลาดเข้ามาพร้อมกัน
      const touched = await tx.customer.updateMany({ where: { id: customerId }, data: { updatedAt: new Date() } })
      if (touched.count === 0) return false

      const existing = await tx.customerWorker.findMany({
        where: { customerId },
        select: { id: true, updatedAt: true },
      })
      const existingMap = new Map(existing.map((worker) => [worker.id, worker.updatedAt]))

      const kept = workers.filter((worker) => worker.id !== undefined && existingMap.has(worker.id))
      const added = workers.filter((worker) => !kept.includes(worker))
      const keptIds = kept.map((worker) => worker.id!)

      // ตรวจแถวที่กำลังจะถูกลบ: ถ้าถูกคนอื่นแก้ไปแล้วให้แจ้ง conflict
      const deletedWorkers = await tx.customerWorker.findMany({
        where: { customerId, ...(keptIds.length > 0 ? { id: { notIn: keptIds } } : {}) },
        select: { id: true, updatedAt: true },
      })
      for (const del of deletedWorkers) {
        const expectedTime = clientUpdatedAtById.get(del.id)
        if (expectedTime !== undefined && expectedTime !== del.updatedAt.getTime()) {
          throw new Error("OPTIMISTIC_LOCK_CONFLICT")
        }
      }

      // ตรวจและอัปเดตแถวเดิมก่อน (Optimistic Locking ใน transaction เดียวกัน)
      const now = new Date()
      for (const worker of kept) {
        const expectedUpdatedAt = worker.updatedAt ? new Date(worker.updatedAt) : existingMap.get(worker.id!)!
        const updated = await tx.customerWorker.updateMany({
          where: {
            id: worker.id!,
            customerId,
            updatedAt: expectedUpdatedAt,
          },
          data: {
            ...worker.data,
            updatedAt: now,
          },
        })
        if (updated.count === 0) {
          throw new Error("OPTIMISTIC_LOCK_CONFLICT")
        }
      }

      await tx.customerWorker.deleteMany({
        where: { customerId, ...(keptIds.length > 0 ? { id: { notIn: keptIds } } : {}) },
      })

      await tx.customerWorker.createMany({
        data: added.map((worker) => ({ ...worker.data, interviewId: worker.interviewId, customerId })),
      })
      await audit(user, "update", ENTITY, customerId, { workers: workers.length }, tx)
      return true
    })
    if (!found) return { ok: false, error: "ไม่พบข้อมูลหน่วยงานลูกค้า อาจถูกลบไปแล้ว" }
  } catch (err) {
    if (err instanceof Error && err.message === "OPTIMISTIC_LOCK_CONFLICT") {
      return { ok: false, error: CONFLICT_MESSAGE }
    }
    throw err
  }

  revalidatePath(`/customers/${customerId}`)
  return { ok: true, message: "บันทึกรายชื่อพนักงานเรียบร้อย" }
}

/** ลบได้เฉพาะข้อมูลเดิมที่กรอกใน HR ก่อนเชื่อมระบบ และหน่วยงานที่การตลาดยกเลิกแล้ว ที่ไม่มีการสัมภาษณ์ผูกอยู่ */
export async function deleteCustomer(id: number): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสหน่วยงานลูกค้าไม่ถูกต้อง" }

  // เก็บ path ไฟล์ของรถและไฟล์ TOR ไว้ก่อน (แถวในฐานข้อมูลจะถูกลบตามหน่วยงานด้วย onDelete: Cascade)
  const vehicleFiles = await db.customerVehicleFile.findMany({
    where: { vehicle: { customerId: id } },
    select: { filePath: true },
  })
  const torFiles = await db.customerTorFile.findMany({ where: { customerId: id }, select: { filePath: true } })
  const deletedCount = await db.$transaction(async (tx) => {
    const deleted = await tx.customer.deleteMany({
      where: { id, interviews: { none: {} }, OR: [{ marketingId: null }, { status: CUSTOMER_CANCELLED_STATUS }] },
    })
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
    return { ok: false, error: "หน่วยงานนี้มาจากระบบการตลาด ต้องลบที่ระบบการตลาด" }
  }
  await Promise.all([...vehicleFiles, ...torFiles].map((file) => deleteUpload(file.filePath)))

  revalidatePath("/customers")
  return { ok: true, message: "ลบหน่วยงานลูกค้าเรียบร้อย" }
}

/** ช่องค้นหาคนที่ผ่านสัมภาษณ์ของหน่วยงาน (อ่านอย่างเดียว ไม่ต้อง audit เพราะไม่มีเลขบัตร/ที่อยู่) */
export async function searchCustomerInterviewOptions(
  customerId: number,
  query: string,
): Promise<ActionResult<CustomerInterviewOption[]>> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  if (!isValidInt4Id(customerId)) return { ok: false, error: "รหัสหน่วยงานลูกค้าไม่ถูกต้อง" }
  return { ok: true, data: await findCustomerInterviewOptions({ customerId, query: normalizeOptionQuery(query) }) }
}
