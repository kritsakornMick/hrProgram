import { z } from "zod"
import { DEPARTMENT_MENU_GROUPS, type MenuHref } from "@/lib/menu"
import { MENU_ACCESS_LEVELS, type MenuAccessLevel } from "@/lib/permissions"
import { optionalText, requiredText } from "@/lib/validators"

/** เมนูที่ตั้งสิทธิ์รายฝ่ายได้ (ไม่รวมกลุ่มตั้งค่าระบบ ซึ่งเป็นของผู้ดูแลระบบเท่านั้น) */
export const DEPARTMENT_MENUS: MenuHref[] = DEPARTMENT_MENU_GROUPS.flatMap((group) => group.items.map((item) => item.href))

const levelSchema = z.enum(MENU_ACCESS_LEVELS, { error: "เลือกระดับสิทธิ์" })

/**
 * กติกาตรวจข้อมูลฝ่าย — ใช้ทั้งในฟอร์มและใน Server Action
 * permissions = ระดับสิทธิ์ของทุกเมนู (key คือ href ของเมนู เช่น "/interviews") ต้องครบทุกเมนู
 * key อื่นที่ไม่อยู่ใน DEPARTMENT_MENUS ถูกตัดทิ้ง (กันส่งสิทธิ์เมนูตั้งค่าระบบเข้ามาเอง)
 */
export const departmentSchema = z.object({
  name: requiredText("ชื่อฝ่าย", 100),
  description: optionalText(500),
  permissions: z.object(Object.fromEntries(DEPARTMENT_MENUS.map((href) => [href, levelSchema]))),
})

export type DepartmentInput = z.infer<typeof departmentSchema>

export function permissionsFromRows(rows: { menu: string; level: string }[]): Record<string, MenuAccessLevel> {
  const result: Record<string, MenuAccessLevel> = Object.fromEntries(DEPARTMENT_MENUS.map((href) => [href, "none"]))
  for (const row of rows) {
    if (Object.hasOwn(result, row.menu) && (row.level === "view" || row.level === "edit")) result[row.menu] = row.level
  }
  return result
}

export const emptyDepartment = (): DepartmentInput => ({ name: "", description: "", permissions: permissionsFromRows([]) })
