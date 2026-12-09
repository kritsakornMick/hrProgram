import "server-only"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import type { MenuHref } from "@/lib/menu"
import {
  canUseMenu,
  hasRole,
  isStoredMenuAccessLevel,
  type MenuAccessMap,
  ROLES,
  type Role,
  type StoredMenuAccessLevel,
  toRole,
} from "@/lib/permissions"

export type CurrentUser = {
  id: string
  name: string
  email: string
  role: Role
  /** id ของ admin ที่กำลังสวมรอยเป็นผู้ใช้นี้ (ฟีเจอร์ impersonate ของ Better Auth) ไม่ได้สวมรอย = null */
  impersonatedBy: string | null
  /** ฝ่าย/แผนกที่สังกัด (null = ไม่สังกัด ใช้สิทธิ์ตาม role อย่างเดียว) */
  department: { id: number; name: string } | null
  /** สิทธิ์รายเมนูของฝ่าย (null = ไม่สังกัดฝ่าย) ดูกติกาที่ src/lib/permissions.ts */
  menuAccess: MenuAccessMap
}

export type ActionRoleResult =
  | { ok: true; user: CurrentUser }
  | { ok: false; error: string }

/** ดึงฝ่ายและสิทธิ์รายเมนู ทุก request (admin เปลี่ยนสิทธิ์แล้วมีผลทันที ไม่ต้องให้ผู้ใช้ออกจากระบบ) */
async function loadDepartmentAccess(userId: string): Promise<Pick<CurrentUser, "department" | "menuAccess">> {
  const row = await db.user.findUnique({
    where: { id: userId },
    select: {
      department: { select: { id: true, name: true, permissions: { select: { menu: true, level: true } } } },
    },
  })
  const department = row?.department
  if (!department) return { department: null, menuAccess: null }

  const menuAccess: Partial<Record<string, StoredMenuAccessLevel>> = {}
  for (const permission of department.permissions) {
    if (isStoredMenuAccessLevel(permission.level)) menuAccess[permission.menu] = permission.level
  }
  return { department: { id: department.id, name: department.name }, menuAccess }
}

/** ดึงผู้ใช้ที่ล็อกอินอยู่ (null ถ้ายังไม่ล็อกอิน) */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const { id, name, email, role } = session.user as typeof session.user & { role?: string | null }
  const { impersonatedBy } = session.session as typeof session.session & { impersonatedBy?: string | null }
  const access = await loadDepartmentAccess(id)
  return { id, name, email, role: toRole(role), impersonatedBy: impersonatedBy ?? null, ...access }
})

/** ใช้ในหน้าเว็บ: ถ้ายังไม่ล็อกอิน ส่งไปหน้า /login */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user) redirect("/login")
  return user
}

/**
 * ใช้ในหน้าเว็บ (page.tsx) ที่จำกัดสิทธิ์: ถ้าไม่มีสิทธิ์ ส่งไปหน้า /no-access
 * - menu = เมนูที่หน้านี้อยู่ (ใช้ตรวจสิทธิ์ของฝ่าย)
 * - level = "view" สำหรับหน้าดู/พิมพ์, "edit" สำหรับหน้าเพิ่ม/แก้ไข
 * ตัวอย่าง: await requirePageRole(HR_ROLES, "/interviews", "edit")
 */
export async function requirePageRole(
  allowed: readonly Role[],
  menu: MenuHref,
  level: StoredMenuAccessLevel = "view",
): Promise<CurrentUser> {
  const user = await requireUser()
  if (!hasRole(user.role, allowed) || !canUseMenu(user, menu, level)) redirect("/no-access")
  return user
}

/** หน้ารายการที่ทุก role ดูได้ (เช็คแค่ว่าฝ่ายเห็นเมนูนี้) */
export function requireMenuPage(menu: MenuHref): Promise<CurrentUser> {
  return requirePageRole(ROLES, menu, "view")
}

/**
 * ใช้ใน Server Action ทุกตัว เป็นขั้นแรกก่อนตรวจข้อมูลหรือแตะฐานข้อมูล
 * คืน error ที่คาดหมายได้เป็นผลลัพธ์ (ไม่ throw) เพื่อให้ฟอร์มแจ้งผู้ใช้โดยไม่ทำข้อมูลที่กรอกหาย
 * - menu = เมนูของ action นี้, level ปกติเป็น "edit" (action เปลี่ยนข้อมูล)
 * ตัวอย่าง:
 *   const access = await requireRole(HR_ROLES, "/interviews")
 *   if (!access.ok) return access
 *   const user = access.user
 */
export async function requireRole(
  allowed: readonly Role[],
  menu: MenuHref,
  level: StoredMenuAccessLevel = "edit",
): Promise<ActionRoleResult> {
  const user = await getCurrentUser()
  if (!user) {
    return { ok: false, error: "เซสชันหมดอายุหรือไม่ได้เข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่ก่อนทำรายการ" }
  }

  if (!hasRole(user.role, allowed) || !canUseMenu(user, menu, level)) {
    return { ok: false, error: "บัญชีนี้ไม่มีสิทธิ์ทำรายการ กรุณาติดต่อผู้ดูแลระบบ" }
  }

  return { ok: true, user }
}
