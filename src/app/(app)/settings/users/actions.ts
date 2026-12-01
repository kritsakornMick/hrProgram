"use server"

import { APIError } from "better-auth/api"
import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { ADMIN_ROLES } from "@/lib/permissions"
import { requireRole } from "@/lib/session"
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

/** ผูกบัญชีกับพนักงาน (staff.userId) 1 บัญชีต่อพนักงาน 1 คน: ล้างของเดิมก่อนแล้วผูกใหม่ */
async function linkStaff(userId: string, staffId: number | null): Promise<string | null> {
  if (staffId !== null) {
    const staff = await db.staff.findUnique({ where: { id: staffId }, select: { userId: true } })
    if (!staff) return "ไม่พบพนักงานที่เลือก"
    if (staff.userId && staff.userId !== userId) return "พนักงานคนนี้ผูกกับบัญชีอื่นอยู่แล้ว"
  }
  await db.$transaction([
    db.staff.updateMany({ where: { userId, ...(staffId !== null ? { NOT: { id: staffId } } : {}) }, data: { userId: null } }),
    ...(staffId !== null ? [db.staff.update({ where: { id: staffId }, data: { userId } })] : []),
  ])
  return null
}

function fieldError(parsed: { error: z.ZodError }): ActionResult<never> {
  return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
}

export async function createUser(input: CreateUserInput): Promise<ActionResult<{ id: string }>> {
  const access = await requireRole(ADMIN_ROLES)
  if (!access.ok) return access
  const user = access.user
  const parsed = createUserSchema.safeParse(input)
  if (!parsed.success) return fieldError(parsed)

  const { name, email, password, role } = parsed.data
  let createdId: string
  try {
    const result = await auth.api.createUser({ body: { name, email, password, role }, headers: await headers() })
    createdId = result.user.id
  } catch (error) {
    const message = authErrorMessage(error)
    return { ok: false, error: message, fieldErrors: message.includes("อีเมล") ? { email: [message] } : undefined }
  }

  const linkError = await linkStaff(createdId, toInt(parsed.data.staffId))
  await audit(user, "create", ENTITY, createdId, { role })
  revalidatePath("/settings/users")
  if (linkError) return { ok: true, data: { id: createdId }, message: `เพิ่มผู้ใช้แล้ว แต่ผูกพนักงานไม่สำเร็จ: ${linkError}` }
  return { ok: true, data: { id: createdId }, message: "เพิ่มผู้ใช้เรียบร้อย" }
}

export async function updateUser(userId: string, input: UpdateUserInput): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ROLES)
  if (!access.ok) return access
  const user = access.user
  const parsed = updateUserSchema.safeParse(input)
  if (!parsed.success) return fieldError(parsed)

  const target = typeof userId === "string" ? await db.user.findUnique({ where: { id: userId }, select: { role: true } }) : null
  if (!target) return { ok: false, error: "ไม่พบผู้ใช้นี้ อาจถูกลบไปแล้ว" }
  if (userId === user.id && parsed.data.role !== user.role) {
    return { ok: false, error: "เปลี่ยนสิทธิ์ของบัญชีตัวเองไม่ได้ ให้ผู้ดูแลระบบคนอื่นเปลี่ยนให้", fieldErrors: { role: ["เปลี่ยนสิทธิ์ตัวเองไม่ได้"] } }
  }

  if (target.role !== parsed.data.role) {
    try {
      await auth.api.setRole({ body: { userId, role: parsed.data.role }, headers: await headers() })
    } catch (error) {
      return { ok: false, error: authErrorMessage(error) }
    }
  }
  const linkError = await linkStaff(userId, toInt(parsed.data.staffId))
  if (linkError) return { ok: false, error: linkError, fieldErrors: { staffId: [linkError] } }

  await audit(user, "update", ENTITY, userId, { role: parsed.data.role, previousRole: target.role })
  revalidatePath("/settings/users")
  revalidatePath(`/settings/users/${userId}/edit`)
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

/** ระงับ / เปิดใช้บัญชี (ระงับแล้ว Better Auth ตัด session ที่ค้างอยู่ทั้งหมดและเข้าสู่ระบบไม่ได้) */
export async function setUserBanned(userId: string, banned: boolean): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ROLES)
  if (!access.ok) return access
  const user = access.user
  if (typeof userId !== "string" || !userId) return { ok: false, error: "ไม่พบผู้ใช้นี้" }
  if (userId === user.id) return { ok: false, error: "ระงับบัญชีของตัวเองไม่ได้" }

  try {
    if (banned) await auth.api.banUser({ body: { userId, banReason: "ระงับโดยผู้ดูแลระบบ" }, headers: await headers() })
    else await auth.api.unbanUser({ body: { userId }, headers: await headers() })
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) }
  }

  await audit(user, "update", ENTITY, userId, { banned })
  revalidatePath("/settings/users")
  revalidatePath(`/settings/users/${userId}/edit`)
  return { ok: true, message: banned ? "ระงับบัญชีเรียบร้อย" : "เปิดใช้บัญชีเรียบร้อย" }
}

/** ตั้งรหัสผ่านใหม่ให้ผู้ใช้ (ลืมรหัสผ่าน) และตัด session เดิมทั้งหมด ให้เข้าสู่ระบบใหม่ด้วยรหัสใหม่ */
export async function resetUserPassword(userId: string, input: ResetPasswordInput): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ROLES)
  if (!access.ok) return access
  const user = access.user
  if (typeof userId !== "string" || !userId) return { ok: false, error: "ไม่พบผู้ใช้นี้" }
  const parsed = resetPasswordSchema.safeParse(input)
  if (!parsed.success) return fieldError(parsed)

  try {
    const requestHeaders = await headers()
    await auth.api.setUserPassword({ body: { userId, newPassword: parsed.data.password }, headers: requestHeaders })
    if (userId !== user.id) await auth.api.revokeUserSessions({ body: { userId }, headers: requestHeaders })
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) }
  }

  // ไม่เก็บรหัสผ่านใน audit
  await audit(user, "update", ENTITY, userId, { passwordReset: true })
  return { ok: true, message: "ตั้งรหัสผ่านใหม่เรียบร้อย" }
}
