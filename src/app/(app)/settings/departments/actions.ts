"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { ADMIN_ROLES, isStoredMenuAccessLevel } from "@/lib/permissions"
import { requireRole } from "@/lib/session"
import { emptyToNull, isValidInt4Id } from "@/lib/validators"
import { departmentSchema, type DepartmentInput } from "./schema"

/*
 * ฝ่ายและสิทธิ์การใช้งาน (เฉพาะผู้ดูแลระบบ) ทำตามรูปแบบ 6 ขั้นของ companies/actions.ts
 * สิทธิ์ที่บันทึกมีผลกับผู้ใช้ในฝ่ายทันทีที่โหลดหน้าถัดไป (session.ts ดึงสิทธิ์ใหม่ทุก request)
 */

const MENU = "/settings/departments"
const ENTITY = "department"

type ParsedDepartment = z.infer<typeof departmentSchema>

function parse(input: DepartmentInput) {
  const parsed = departmentSchema.safeParse(input)
  if (parsed.success) return { ok: true as const, data: parsed.data }
  return {
    ok: false as const,
    result: { ok: false as const, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors },
  }
}

/** แปลงสิทธิ์จากฟอร์มเป็นแถวในตาราง (none = ไม่บันทึกแถว) */
function permissionRows(data: ParsedDepartment) {
  return Object.entries(data.permissions).flatMap(([menu, level]) =>
    isStoredMenuAccessLevel(level) ? [{ menu, level }] : [],
  )
}

/** สรุปสิทธิ์ไว้ใน audit (ให้ย้อนดูได้ว่าใครเปิดสิทธิ์เมนูใดให้ฝ่ายไหน) */
function permissionSummary(rows: { menu: string; level: string }[]) {
  return Object.fromEntries(rows.map((row) => [row.menu, row.level]))
}

const DUPLICATE = { ok: false as const, error: "มีฝ่ายชื่อนี้อยู่แล้ว", fieldErrors: { name: ["ชื่อซ้ำ"] } }

export async function createDepartment(input: DepartmentInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(ADMIN_ROLES, MENU)
  if (!access.ok) return access
  const user = access.user
  const parsed = parse(input)
  if (!parsed.ok) return parsed.result

  const exists = await db.department.findUnique({ where: { name: parsed.data.name }, select: { id: true } })
  if (exists) return DUPLICATE

  const rows = permissionRows(parsed.data)
  const { description } = emptyToNull({ description: parsed.data.description })
  const department = await db.$transaction(async (tx) => {
    const created = await tx.department.create({
      data: { name: parsed.data.name, description, permissions: { createMany: { data: rows } } },
    })
    await audit(user, "create", ENTITY, created.id, { name: created.name, permissions: permissionSummary(rows) }, tx)
    return created
  })

  revalidatePath(MENU)
  return { ok: true, data: { id: department.id }, message: "เพิ่มฝ่ายเรียบร้อย" }
}

export async function updateDepartment(id: number, input: DepartmentInput): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ROLES, MENU)
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสฝ่ายไม่ถูกต้อง" }
  const parsed = parse(input)
  if (!parsed.ok) return parsed.result

  const duplicate = await db.department.findFirst({ where: { name: parsed.data.name, NOT: { id } }, select: { id: true } })
  if (duplicate) return DUPLICATE

  const rows = permissionRows(parsed.data)
  const { description } = emptyToNull({ description: parsed.data.description })
  const found = await db.$transaction(async (tx) => {
    const updated = await tx.department.updateMany({ where: { id }, data: { name: parsed.data.name, description } })
    if (updated.count === 0) return false
    await tx.departmentPermission.deleteMany({ where: { departmentId: id } })
    await tx.departmentPermission.createMany({ data: rows.map((row) => ({ ...row, departmentId: id })) })
    await audit(user, "update", ENTITY, id, { name: parsed.data.name, permissions: permissionSummary(rows) }, tx)
    return true
  })
  if (!found) return { ok: false, error: "ไม่พบข้อมูลฝ่าย อาจถูกลบไปแล้ว" }

  revalidatePath(MENU)
  revalidatePath("/", "layout")
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

/** ลบฝ่ายได้เมื่อไม่มีผู้ใช้สังกัด (กันผู้ใช้กลับไปได้สิทธิ์เต็มตาม role โดยไม่ตั้งใจ) */
export async function deleteDepartment(id: number): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ROLES, MENU)
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสฝ่ายไม่ถูกต้อง" }

  const deleted = await db.department.deleteMany({ where: { id, users: { none: {} } } })
  if (deleted.count === 0) {
    const department = await db.department.findUnique({ where: { id }, select: { _count: { select: { users: true } } } })
    if (!department) return { ok: false, error: "ไม่พบข้อมูลฝ่าย อาจถูกลบไปแล้ว" }
    return {
      ok: false,
      error: `ลบไม่ได้ เพราะมีผู้ใช้สังกัดฝ่ายนี้ ${department._count.users} คน ให้ย้ายผู้ใช้ออกก่อน`,
    }
  }

  await audit(user, "delete", ENTITY, id)
  revalidatePath(MENU)
  return { ok: true, message: "ลบฝ่ายเรียบร้อย" }
}
