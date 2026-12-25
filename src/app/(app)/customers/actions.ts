"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { parseDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { normalizeOptionQuery } from "@/lib/options"
import { requireRole } from "@/lib/session"
import { deleteUpload } from "@/lib/storage"
import { emptyToNull, isValidInt4Id, toDecimal, toInt } from "@/lib/validators"
import { INTERVIEW_PASSED } from "../interviews/schema"
import { type CustomerInterviewOption, findCustomerInterviewOptions } from "./options"
import { CUSTOMER_EDITORS } from "./permissions"
import { customerSchema, type CustomerInput } from "./schema"
import { formatWorkingHours } from "./working-hours"

const ENTITY = "customer"

/** แปลงข้อมูลที่ผ่าน schema แล้วเป็นข้อมูลสำหรับบันทึก (เงินส่งเป็น string ให้ Prisma Decimal ไม่ให้ทศนิยมเพี้ยน) */
function toCustomerData(data: CustomerInput) {
  const jobType =
    data.jobType === "อื่นๆ" && data.jobTypeOther
      ? `อื่นๆ - ${data.jobTypeOther.trim()}`
      : data.jobType
  const workingHours = formatWorkingHours({
    days: data.workingDays,
    daysOther: data.workingDaysOther,
    start: data.workingStartTime,
    end: data.workingEndTime,
  })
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

function toVehicleData(vehicle: CustomerInput["vehicles"][number]) {
  const cleaned = emptyToNull({
    plateProvince: vehicle.plateProvince,
    brand: vehicle.brand,
    model: vehicle.model,
    color: vehicle.color,
    chassisNo: vehicle.chassisNo,
    engineNo: vehicle.engineNo,
    driverName: vehicle.driverName,
    vatType: vehicle.vatType,
    insuranceCompany: vehicle.insuranceCompany,
    insurancePolicyNo: vehicle.insurancePolicyNo,
    note: vehicle.note,
  })
  return {
    ...cleaned,
    plateNo: vehicle.plateNo.trim(),
    vehicleType:
      vehicle.vehicleType === "อื่น ๆ"
        ? vehicle.vehicleTypeOther?.trim()
          ? `อื่น ๆ - ${vehicle.vehicleTypeOther.trim()}`
          : "อื่น ๆ"
        : vehicle.vehicleType || null,
    modelYear: vehicle.modelYear ? toInt(vehicle.modelYear)! - 543 : null,
    withDriver:
      vehicle.withDriver === "พร้อม" ? true : vehicle.withDriver === "ไม่พร้อม" ? false : null,
    monthlyRent: toDecimal(vehicle.monthlyRent),
    taxExpiresAt: parseDateInput(vehicle.taxExpiresAt),
    compulsoryInsuranceExpiresAt: parseDateInput(vehicle.compulsoryInsuranceExpiresAt),
    insuranceExpiresAt: parseDateInput(vehicle.insuranceExpiresAt),
  }
}

function toVehiclesData(data: CustomerInput) {
  return data.vehicles.map((vehicle) => ({
    id: vehicle.id,
    data: toVehicleData(vehicle),
  }))
}

function toWorkersData(data: CustomerInput) {
  return data.workers.map((worker) => ({
    id: worker.id,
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
 * คนที่บันทึกไว้แล้วไม่ตรวจซ้ำ เพราะการสัมภาษณ์อาจถูกย้ายหน่วยงานหรือแก้ผลภายหลัง ต้องยังบันทึกหน่วยงานได้
 */
async function checkNewWorkers(customerId: number | null, workers: ReturnType<typeof toWorkersData>) {
  if (workers.every((worker) => worker.interviewId === null)) return null

  const saved =
    customerId === null
      ? []
      : await db.customerWorker.findMany({ where: { customerId }, select: { id: true, interviewId: true } })
  const savedInterviewIds = new Map(saved.map((worker) => [worker.id, worker.interviewId]))
  const isSaved = (worker: { id?: number }) => worker.id !== undefined && savedInterviewIds.has(worker.id)

  const keptInterviewIds = new Set(workers.filter(isSaved).map((worker) => savedInterviewIds.get(worker.id!)))
  const picked = workers.flatMap((worker) =>
    !isSaved(worker) && worker.interviewId !== null ? [{ interviewId: worker.interviewId, name: worker.data.name }] : [],
  )
  if (picked.length === 0) return null
  const duplicate = picked.find((worker) => keptInterviewIds.has(worker.interviewId))
  if (duplicate) return `${duplicate.name} อยู่ในรายชื่อของหน่วยงานนี้แล้ว`

  const passed =
    customerId === null
      ? []
      : await db.interview.findMany({
          where: { id: { in: picked.map((worker) => worker.interviewId) }, customerId, result: INTERVIEW_PASSED },
          select: { id: true },
        })
  const passedIds = new Set(passed.map((interview) => interview.id))
  const invalid = picked.find((worker) => !passedIds.has(worker.interviewId))
  return invalid
    ? `${invalid.name} ไม่ได้อยู่ในรายชื่อผู้ผ่านสัมภาษณ์ของหน่วยงานนี้แล้ว กรุณาลบออกแล้วเลือกใหม่`
    : null
}

/** ตรวจ schema และตรวจว่าบริษัทที่เลือกมีอยู่จริง คืนข้อมูลพร้อมบันทึก หรือ ActionResult ที่เป็น error */
async function parseCustomer(input: CustomerInput, customerId: number | null) {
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
  const workerError = await checkNewWorkers(customerId, workers)
  if (workerError) {
    return { ok: false as const, result: { ok: false, error: workerError } satisfies ActionResult }
  }

  return {
    ok: true as const,
    data,
    contacts: toContactsData(parsed.data),
    vehicles: toVehiclesData(parsed.data),
    workers,
  }
}

export async function createCustomer(input: CustomerInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user

  const parsed = await parseCustomer(input, null)
  if (!parsed.ok) return parsed.result

  const customer = await db.$transaction(async (tx) => {
    const created = await tx.customer.create({
      data: {
        ...parsed.data,
        contacts: parsed.contacts.length > 0 ? { create: parsed.contacts } : undefined,
        vehicles:
          parsed.vehicles.length > 0
            ? { create: parsed.vehicles.map((vehicle) => vehicle.data) }
            : undefined,
        workers:
          parsed.workers.length > 0 ? { create: parsed.workers.map((worker) => worker.data) } : undefined,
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

  /** ไฟล์ของรถที่ถูกลบออก ลบจาก disk หลังบันทึกฐานข้อมูลสำเร็จแล้วเท่านั้น */
  let removedFiles: { filePath: string }[] = []
  const updatedCount = await db.$transaction(async (tx) => {
    const updated = await tx.customer.updateMany({ where: { id }, data: parsed.data })
    if (updated.count === 0) return 0

    await tx.customerContact.deleteMany({ where: { customerId: id } })
    if (parsed.contacts.length > 0) {
      await tx.customerContact.createMany({
        data: parsed.contacts.map((contact) => ({ ...contact, customerId: id })),
      })
    }

    const existingVehicles = await tx.customerVehicle.findMany({
      where: { customerId: id },
      select: { id: true },
    })
    const existingIds = new Set(existingVehicles.map((vehicle) => vehicle.id))
    const submittedExistingIds = new Set(
      parsed.vehicles
        .map((vehicle) => vehicle.id)
        .filter((vehicleId): vehicleId is number => vehicleId !== undefined && existingIds.has(vehicleId)),
    )
    const vehicleIdsToDelete = existingVehicles
      .map((vehicle) => vehicle.id)
      .filter((vehicleId) => !submittedExistingIds.has(vehicleId))
    if (vehicleIdsToDelete.length > 0) {
      removedFiles = await tx.customerVehicleFile.findMany({
        where: { vehicleId: { in: vehicleIdsToDelete } },
        select: { filePath: true },
      })
      await tx.customerVehicle.deleteMany({
        where: { customerId: id, id: { in: vehicleIdsToDelete } },
      })
    }
    for (const vehicle of parsed.vehicles) {
      if (vehicle.id !== undefined && submittedExistingIds.has(vehicle.id)) {
        await tx.customerVehicle.update({ where: { id: vehicle.id }, data: vehicle.data })
      } else {
        await tx.customerVehicle.create({ data: { ...vehicle.data, customerId: id } })
      }
    }

    const existingWorkers = await tx.customerWorker.findMany({ where: { customerId: id }, select: { id: true } })
    const existingWorkerIds = new Set(existingWorkers.map((worker) => worker.id))
    const keptWorkers = parsed.workers.filter((worker) => worker.id !== undefined && existingWorkerIds.has(worker.id))
    const newWorkers = parsed.workers.filter((worker) => !keptWorkers.includes(worker))
    await tx.customerWorker.deleteMany({
      where: { customerId: id, id: { notIn: keptWorkers.map((worker) => worker.id!) } },
    })
    // คนเดิมแก้ได้ทุกช่อง ยกเว้นการสัมภาษณ์ที่ผูกไว้
    for (const worker of keptWorkers) {
      await tx.customerWorker.update({ where: { id: worker.id }, data: worker.data })
    }
    if (newWorkers.length > 0) {
      await tx.customerWorker.createMany({
        data: newWorkers.map((worker) => ({ ...worker.data, interviewId: worker.interviewId, customerId: id })),
      })
    }
    await audit(user, "update", ENTITY, id, undefined, tx)
    return updated.count
  })
  if (updatedCount === 0) return { ok: false, error: "ไม่พบข้อมูลหน่วยงานลูกค้า อาจถูกลบไปแล้ว" }
  await Promise.all(removedFiles.map((file) => deleteUpload(file.filePath)))

  revalidatePath("/customers")
  revalidatePath(`/customers/${id}/edit`)
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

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
