"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { parseDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { emptyToNull, isValidInt4Id, toDecimal, toInt } from "@/lib/validators"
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
  const isRentalJob = jobType === "เช่ารถพร้อมคนขับ" || jobType === "เช่ารถอย่างเดียว"
  const workingDayPart = data.workingDaysOther.trim() || (data.workingDays.length > 0 ? formatWorkingDays(data.workingDays) : "")
  const workingHours =
    workingDayPart && data.workingStartTime && data.workingEndTime
      ? `${workingDayPart} ${data.workingStartTime}-${data.workingEndTime}`
      : isRentalJob && workingDayPart
        ? workingDayPart
        : null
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
    modelYear: toInt(vehicle.modelYear),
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

/** ตรวจ schema และตรวจว่าบริษัทที่เลือกมีอยู่จริง คืนข้อมูลพร้อมบันทึก หรือ ActionResult ที่เป็น error */
async function parseCustomer(input: CustomerInput) {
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
  return {
    ok: true as const,
    data,
    contacts: toContactsData(parsed.data),
    vehicles: toVehiclesData(parsed.data),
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
        vehicles:
          parsed.vehicles.length > 0
            ? { create: parsed.vehicles.map((vehicle) => vehicle.data) }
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

  const parsed = await parseCustomer(input)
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
