import "server-only"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"
import { auth } from "@/lib/auth"
import { hasRole, toRole, type Role } from "@/lib/permissions"

export type CurrentUser = {
  id: string
  name: string
  email: string
  role: Role
  /** id ของ admin ที่กำลังสวมรอยเป็นผู้ใช้นี้ (ฟีเจอร์ impersonate ของ Better Auth) ไม่ได้สวมรอย = null */
  impersonatedBy: string | null
}

export type ActionRoleResult =
  | { ok: true; user: CurrentUser }
  | { ok: false; error: string }

/** ดึงผู้ใช้ที่ล็อกอินอยู่ (null ถ้ายังไม่ล็อกอิน) */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const { id, name, email, role } = session.user as typeof session.user & { role?: string | null }
  const { impersonatedBy } = session.session as typeof session.session & { impersonatedBy?: string | null }
  return { id, name, email, role: toRole(role), impersonatedBy: impersonatedBy ?? null }
})

/** ใช้ในหน้าเว็บ: ถ้ายังไม่ล็อกอิน ส่งไปหน้า /login */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user) redirect("/login")
  return user
}

/**
 * ใช้ในหน้าเว็บ (page.tsx) ที่จำกัดสิทธิ์: ถ้าไม่มีสิทธิ์ ส่งไปหน้า /no-access
 * ตัวอย่าง: await requirePageRole(["admin"])
 */
export async function requirePageRole(allowed: readonly Role[]): Promise<CurrentUser> {
  const user = await requireUser()
  if (!hasRole(user.role, allowed)) redirect("/no-access")
  return user
}

/**
 * ใช้ใน Server Action ทุกตัว เป็นขั้นแรกก่อนตรวจข้อมูลหรือแตะฐานข้อมูล
 * คืน error ที่คาดหมายได้เป็นผลลัพธ์ (ไม่ throw) เพื่อให้ฟอร์มแจ้งผู้ใช้โดยไม่ทำข้อมูลที่กรอกหาย
 * ตัวอย่าง:
 *   const access = await requireRole(["admin", "hr"])
 *   if (!access.ok) return access
 *   const user = access.user
 */
export async function requireRole(allowed: readonly Role[]): Promise<ActionRoleResult> {
  const user = await getCurrentUser()
  if (!user) {
    return { ok: false, error: "เซสชันหมดอายุหรือไม่ได้เข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่ก่อนทำรายการ" }
  }

  if (!hasRole(user.role, allowed)) {
    return { ok: false, error: "บัญชีนี้ไม่มีสิทธิ์ทำรายการ กรุณาติดต่อผู้ดูแลระบบ" }
  }

  return { ok: true, user }
}
