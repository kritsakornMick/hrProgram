import "server-only"
import type { SelectOption } from "@/components/form/fields"
import { db } from "@/lib/db"

/** พนักงานที่ผูกกับบัญชีได้: ยังไม่ผูกกับใคร หรือผูกกับบัญชีนี้อยู่แล้ว (พนักงานมีไม่กี่สิบคน โหลดทั้งหมดได้) */
export async function getLinkableStaffOptions(userId?: string): Promise<SelectOption[]> {
  const staff = await db.staff.findMany({
    where: { OR: [{ userId: null }, ...(userId ? [{ userId }] : [])] },
    orderBy: [{ code: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true, position: true },
  })
  return staff.map((s) => ({ value: String(s.id), label: [s.code, s.name, s.position].filter(Boolean).join(" · ") }))
}

/** ฝ่ายทั้งหมด (ไม่กี่ฝ่าย) สำหรับช่องเลือกฝ่ายในฟอร์มผู้ใช้ */
export async function getDepartmentOptions(): Promise<SelectOption[]> {
  const departments = await db.department.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } })
  return departments.map((d) => ({ value: String(d.id), label: d.name }))
}
