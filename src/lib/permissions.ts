/**
 * สิทธิ์การใช้งานตาม role
 * - admin  : ทำได้ทุกอย่าง รวมถึงข้อมูลบริษัทและผู้ใช้
 * - hr     : เพิ่ม/แก้ข้อมูลผู้สมัคร ลูกค้า และออกเอกสาร
 * - viewer : ดูอย่างเดียว
 */
export const ROLES = ["admin", "hr", "viewer"] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  admin: "ผู้ดูแลระบบ",
  hr: "เจ้าหน้าที่ HR",
  viewer: "ดูอย่างเดียว",
}

/** เพิ่ม/แก้ข้อมูลงาน HR และเห็นข้อมูลส่วนบุคคลเต็ม (เลขบัตร บัญชี) */
export const HR_ROLES = ["admin", "hr"] as const satisfies readonly Role[]

/** เฉพาะผู้ดูแลระบบ (ข้อมูลบริษัท ผู้ใช้) */
export const ADMIN_ROLES = ["admin"] as const satisfies readonly Role[]

export function toRole(value: string | null | undefined): Role {
  return ROLES.includes(value as Role) ? (value as Role) : "viewer"
}

export function hasRole(role: Role, allowed: readonly Role[]) {
  return allowed.includes(role)
}

/*
 * สิทธิ์ตามฝ่าย/แผนก (ตาราง department + department_permission)
 * - role ยังเป็นเพดานสูงสุดเหมือนเดิม ฝ่ายใช้ "จำกัด" ว่าเข้าเมนูใดได้ ระดับใด (ไม่เพิ่มสิทธิ์เกิน role)
 * - admin ไม่ถูกจำกัดด้วยฝ่าย
 * - ผู้ใช้ที่ไม่สังกัดฝ่าย ใช้สิทธิ์ตาม role อย่างเดียว (เหมือนก่อนมีระบบฝ่าย)
 * - ผู้ใช้ที่สังกัดฝ่าย: เมนูที่ฝ่ายไม่ได้ตั้งไว้ = ไม่เห็น
 */
export const MENU_ACCESS_LEVELS = ["none", "view", "edit"] as const
export type MenuAccessLevel = (typeof MENU_ACCESS_LEVELS)[number]
/** ระดับที่บันทึกในตาราง (none = ไม่มีแถว) */
export type StoredMenuAccessLevel = Exclude<MenuAccessLevel, "none">

export const MENU_ACCESS_LABELS: Record<MenuAccessLevel, string> = {
  none: "ไม่เห็น",
  view: "ดูอย่างเดียว",
  edit: "เพิ่ม/แก้ไข",
}

const LEVEL_RANK: Record<MenuAccessLevel, number> = { none: 0, view: 1, edit: 2 }

/** สิทธิ์รายเมนูของฝ่ายที่ผู้ใช้สังกัด (null = ไม่สังกัดฝ่าย) */
export type MenuAccessMap = Partial<Record<string, StoredMenuAccessLevel>> | null

/** ส่วนของผู้ใช้ที่ใช้ตัดสินสิทธิ์ (CurrentUser มีครบ) */
export type AccessSubject = { role: Role; menuAccess: MenuAccessMap }

export function isStoredMenuAccessLevel(value: string): value is StoredMenuAccessLevel {
  return value === "view" || value === "edit"
}

/** ระดับที่ฝ่ายอนุญาตสำหรับเมนูนี้ (ยังไม่รวม role) */
export function departmentLevel(subject: AccessSubject, menu: string): MenuAccessLevel {
  if (subject.role === "admin" || subject.menuAccess === null) return "edit"
  return subject.menuAccess[menu] ?? "none"
}

/** ฝ่ายอนุญาตเมนูนี้อย่างน้อยระดับ level หรือไม่ */
export function canUseMenu(subject: AccessSubject, menu: string, level: StoredMenuAccessLevel = "view") {
  return LEVEL_RANK[departmentLevel(subject, menu)] >= LEVEL_RANK[level]
}

/** แสดงปุ่มเพิ่ม/แก้/ลบได้ไหม: role อยู่ในกลุ่มที่แก้ได้ และฝ่ายให้สิทธิ์ "เพิ่ม/แก้ไข" เมนูนี้ */
export function canEditMenu(subject: AccessSubject, allowed: readonly Role[], menu: string) {
  return hasRole(subject.role, allowed) && canUseMenu(subject, menu, "edit")
}
