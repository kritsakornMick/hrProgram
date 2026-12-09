"use server"

import { APIError } from "better-auth/api"
import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { authForUserTransaction } from "@/lib/auth"
import { db } from "@/lib/db"
import { ADMIN_ROLES, toRole } from "@/lib/permissions"
import { requireRole, type CurrentUser } from "@/lib/session"
import { toInt } from "@/lib/validators"
import {
  createUserSchema,
  type CreateUserInput,
  resetPasswordSchema,
  type ResetPasswordInput,
  updateUserSchema,
  type UpdateUserInput,
} from "./schema"

/*
 * จัดการผู้ใช้งานระบบ (เฉพาะ admin) ผ่าน Better Auth admin plugin
 * - ไม่มีปุ่มลบผู้ใช้: ประวัติ audit ต้องรู้เสมอว่าใครทำ (schema กันไว้ด้วย onDelete: Restrict) ให้ "ระงับบัญชี" แทน
 * - admin แก้สิทธิ์/ระงับบัญชีของตัวเองไม่ได้ กันระบบไม่เหลือผู้ดูแล
 */

const ENTITY = "user"

/** แปลง error ของ Better Auth เป็นข้อความภาษาไทย */
function authErrorMessage(error: unknown): string {
  if (error instanceof APIError) {
    const code = typeof error.body?.code === "string" ? error.body.code : ""
    if (code.includes("USER_ALREADY_EXISTS")) return "อีเมลนี้มีผู้ใช้อยู่แล้ว"
    if (code.includes("PASSWORD_TOO_SHORT")) return "รหัสผ่านสั้นเกินไป"
    if (code.includes("PASSWORD_TOO_LONG")) return "รหัสผ่านยาวเกินไป"
    if (code.includes("USER_NOT_FOUND")) return "ไม่พบผู้ใช้นี้ อาจถูกลบไปแล้ว"
    if (error.status === "FORBIDDEN" || error.status === "UNAUTHORIZED") return "บัญชีนี้ไม่มีสิทธิ์ทำรายการ"
  }
  return "ทำรายการไม่สำเร็จ กรุณาลองใหม่"
}

/** การย้ายหรือยกเลิกการผูกและประวัติต้องสำเร็จพร้อมกัน */
async function linkStaff(user: CurrentUser, userId: string, staffId: number | null): Promise<string | null> {
  try {
    return await db.$transaction(async (tx) => {
      const previous = await tx.staff.findUnique({ where: { userId }, select: { id: true } })
      const previousStaffId = previous?.id ?? null
      if (previousStaffId === staffId) return null

      if (staffId !== null) {
        const staff = await tx.staff.findUnique({ where: { id: staffId }, select: { userId: true } })
        if (!staff) return "ไม่พบพนักงานที่เลือก"
        if (staff.userId !== null) return "พนักงานคนนี้ผูกกับบัญชีอื่นอยู่แล้ว"
      }
      if (previous) await tx.staff.update({ where: { id: previous.id }, data: { userId: null } })
      if (staffId !== null) await tx.staff.update({ where: { id: staffId }, data: { userId } })
      await audit(user, "update", ENTITY, userId, { previousStaffId, staffId }, tx)
      return null
    }, { isolationLevel: "Serializable" })
  } catch {
    return "บันทึกการผูกพนักงานไม่สำเร็จ กรุณาลองใหม่"
  }
}

/** ย้ายผู้ใช้เข้า/ออกจากฝ่าย (มีผลกับเมนูที่เห็นตั้งแต่หน้าถัดไป) พร้อมบันทึกประวัติ */
async function setDepartment(user: CurrentUser, userId: string, departmentId: number | null): Promise<string | null> {
  try {
    return await db.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id: userId }, select: { departmentId: true } })
      if (!target) return "ไม่พบผู้ใช้นี้"
      const previousDepartmentId = target.departmentId
      if (previousDepartmentId === departmentId) return null
      if (departmentId !== null) {
        const department = await tx.department.findUnique({ where: { id: departmentId }, select: { id: true } })
        if (!department) return "ไม่พบฝ่ายที่เลือก อาจถูกลบไปแล้ว"
      }
      await tx.user.update({ where: { id: userId }, data: { departmentId } })
      await audit(user, "update", ENTITY, userId, { previousDepartmentId, departmentId }, tx)
      return null
    })
  } catch {
    return "บันทึกฝ่ายไม่สำเร็จ กรุณาลองใหม่"
  }
}

function fieldError(parsed: { error: z.ZodError }): ActionResult<never> {
  return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
}

export async function createUser(input: CreateUserInput): Promise<ActionResult<{ id: string }>> {
  const access = await requireRole(ADMIN_ROLES, "/settings/users")
  if (!access.ok) return access
  const user = access.user
  const parsed = createUserSchema.safeParse(input)
  if (!parsed.success) return fieldError(parsed)

  const { name, email, password, role } = parsed.data
  let createdId: string
  try {
    const requestHeaders = await headers()
    createdId = await db.$transaction(async (tx) => {
      const auth = authForUserTransaction(tx)
      const result = await auth.api.createUser({ body: { name, email, password, role }, headers: requestHeaders })
      await audit(user, "create", ENTITY, result.user.id, { role }, tx)
      return result.user.id
    })
  } catch (error) {
    const message = authErrorMessage(error)
    return { ok: false, error: message, fieldErrors: message.includes("อีเมล") ? { email: [message] } : undefined }
  }

  const staffId = toInt(parsed.data.staffId)
  const linkError = staffId === null ? null : await linkStaff(user, createdId, staffId)
  const departmentId = toInt(parsed.data.departmentId)
  const departmentError = departmentId === null ? null : await setDepartment(user, createdId, departmentId)
  revalidatePath("/settings/users")
  revalidatePath("/settings/departments")
  if (linkError) return { ok: true, data: { id: createdId }, message: `เพิ่มผู้ใช้แล้ว แต่ผูกพนักงานไม่สำเร็จ: ${linkError}` }
  if (departmentError) {
    return { ok: true, data: { id: createdId }, message: `เพิ่มผู้ใช้แล้ว แต่กำหนดฝ่ายไม่สำเร็จ: ${departmentError}` }
  }
  return { ok: true, data: { id: createdId }, message: "เพิ่มผู้ใช้เรียบร้อย" }
}

export async function updateUser(userId: string, input: UpdateUserInput): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ROLES, "/settings/users")
  if (!access.ok) return access
  const user = access.user
  const parsed = updateUserSchema.safeParse(input)
  if (!parsed.success) return fieldError(parsed)

  if (typeof userId !== "string" || !userId) return { ok: false, error: "ไม่พบผู้ใช้นี้" }
  const { role } = parsed.data
  if (userId === user.id && role !== user.role) {
    return { ok: false, error: "เปลี่ยนสิทธิ์ของบัญชีตัวเองไม่ได้ ให้ผู้ดูแลระบบคนอื่นเปลี่ยนให้", fieldErrors: { role: ["เปลี่ยนสิทธิ์ตัวเองไม่ได้"] } }
  }

  let roleChange: "missing" | "unchanged" | "changed"
  try {
    const requestHeaders = await headers()
    roleChange = await db.$transaction(async (tx) => {
      // อ่านสิทธิ์หลังล็อกแถว เพื่อให้ผู้ดูแลที่บันทึกพร้อมกันเห็นค่าก่อนเปลี่ยนจริง
      const [target] = await tx.$queryRaw<{ role: string | null }[]>`SELECT role FROM "user" WHERE id = ${userId} FOR UPDATE`
      if (!target) return "missing"
      const previousRole = toRole(target.role)
      if (role === previousRole) return "unchanged"
      await authForUserTransaction(tx).api.setRole({ body: { userId, role }, headers: requestHeaders })
      await audit(user, "update", ENTITY, userId, { role, previousRole }, tx)
      return "changed"
    })
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) }
  }
  if (roleChange === "missing") return { ok: false, error: "ไม่พบผู้ใช้นี้ อาจถูกลบไปแล้ว" }

  const linkError = await linkStaff(user, userId, toInt(parsed.data.staffId))
  const departmentError = await setDepartment(user, userId, toInt(parsed.data.departmentId))
  revalidatePath("/settings/users")
  revalidatePath(`/settings/users/${userId}/edit`)
  revalidatePath("/settings/departments")
  if (linkError) {
    const error = roleChange === "changed" ? `เปลี่ยนสิทธิ์แล้ว แต่ผูกพนักงานไม่สำเร็จ: ${linkError}` : linkError
    return {
      ok: false,
      error,
      fieldErrors: { staffId: [linkError], ...(departmentError ? { departmentId: [departmentError] } : {}) },
    }
  }
  if (departmentError) return { ok: false, error: departmentError, fieldErrors: { departmentId: [departmentError] } }
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

/** ระงับ / เปิดใช้บัญชี (ระงับแล้ว Better Auth ตัด session ที่ค้างอยู่ทั้งหมดและเข้าสู่ระบบไม่ได้) */
export async function setUserBanned(userId: string, banned: boolean): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ROLES, "/settings/users")
  if (!access.ok) return access
  const user = access.user
  if (typeof userId !== "string" || !userId) return { ok: false, error: "ไม่พบผู้ใช้นี้" }
  if (userId === user.id) return { ok: false, error: "ระงับบัญชีของตัวเองไม่ได้" }

  try {
    const requestHeaders = await headers()
    await db.$transaction(async (tx) => {
      const auth = authForUserTransaction(tx)
      if (banned) await auth.api.banUser({ body: { userId, banReason: "ระงับโดยผู้ดูแลระบบ" }, headers: requestHeaders })
      else await auth.api.unbanUser({ body: { userId }, headers: requestHeaders })
      await audit(user, "update", ENTITY, userId, { banned }, tx)
    })
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) }
  }

  revalidatePath("/settings/users")
  revalidatePath(`/settings/users/${userId}/edit`)
  return { ok: true, message: banned ? "ระงับบัญชีเรียบร้อย" : "เปิดใช้บัญชีเรียบร้อย" }
}

/** ตั้งรหัสผ่านใหม่ให้ผู้ใช้ (ลืมรหัสผ่าน) และตัด session เดิมทั้งหมด ให้เข้าสู่ระบบใหม่ด้วยรหัสใหม่ */
export async function resetUserPassword(userId: string, input: ResetPasswordInput): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ROLES, "/settings/users")
  if (!access.ok) return access
  const user = access.user
  if (typeof userId !== "string" || !userId) return { ok: false, error: "ไม่พบผู้ใช้นี้" }
  const parsed = resetPasswordSchema.safeParse(input)
  if (!parsed.success) return fieldError(parsed)

  try {
    const requestHeaders = await headers()
    await db.$transaction(async (tx) => {
      const auth = authForUserTransaction(tx)
      await auth.api.setUserPassword({ body: { userId, newPassword: parsed.data.password }, headers: requestHeaders })
      await audit(user, "update", ENTITY, userId, { passwordReset: true }, tx)
      if (userId !== user.id) await auth.api.revokeUserSessions({ body: { userId }, headers: requestHeaders })
    })
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) }
  }

  return { ok: true, message: "ตั้งรหัสผ่านใหม่เรียบร้อย" }
}
