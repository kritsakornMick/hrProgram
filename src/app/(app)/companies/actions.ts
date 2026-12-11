"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { ADMIN_ROLES } from "@/lib/permissions"
import { requireRole } from "@/lib/session"
import { emptyToNull, isValidInt4Id } from "@/lib/validators"
import { companySchema, type CompanyInput } from "./schema"

/*
 * รูปแบบมาตรฐานของ Server Action (ทุกหน้าให้ทำตามนี้):
 * 1. requireRole  — เช็คสิทธิ์ก่อนทุกครั้ง
 * 2. safeParse    — ตรวจข้อมูลซ้ำฝั่ง server (ห้ามเชื่อข้อมูลจาก browser)
 * 3. db.*         — บันทึกด้วย Prisma
 * 4. audit        — บันทึกประวัติ (PDPA)
 * 5. revalidatePath — ให้หน้ารายการแสดงข้อมูลล่าสุด
 * 6. คืน ActionResult ให้หน้าเว็บแสดงข้อความ
 */

const ADMIN_ONLY = ADMIN_ROLES

export async function createCompany(input: CompanyInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(ADMIN_ONLY, "/companies")
  if (!access.ok) return access
  const user = access.user
  const parsed = companySchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const exists = await db.company.findUnique({ where: { code: parsed.data.code } })
  if (exists) return { ok: false, error: "รหัสบริษัทนี้มีอยู่แล้ว", fieldErrors: { code: ["รหัสซ้ำ"] } }

  const data = emptyToNull(parsed.data)
  const company = await db.company.create({ data: { ...data, code: parsed.data.code, nameTh: parsed.data.nameTh } })
  await audit(user, "create", "company", company.id)
  revalidatePath("/companies")
  return { ok: true, data: { id: company.id }, message: "เพิ่มบริษัทเรียบร้อย" }
}

export async function updateCompany(id: number, input: CompanyInput): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ONLY, "/companies")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสบริษัทไม่ถูกต้อง" }

  const parsed = companySchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const duplicate = await db.company.findFirst({ where: { code: parsed.data.code, NOT: { id } } })
  if (duplicate) return { ok: false, error: "รหัสบริษัทนี้มีอยู่แล้ว", fieldErrors: { code: ["รหัสซ้ำ"] } }

  const data = emptyToNull(parsed.data)
  const updated = await db.company.updateMany({
    where: { id },
    data: { ...data, code: parsed.data.code, nameTh: parsed.data.nameTh },
  })
  if (updated.count === 0) return { ok: false, error: "ไม่พบข้อมูลบริษัท อาจถูกลบไปแล้ว" }

  await audit(user, "update", "company", id)
  revalidatePath("/companies")
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteCompany(id: number): Promise<ActionResult> {
  const access = await requireRole(ADMIN_ONLY, "/companies")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสบริษัทไม่ถูกต้อง" }

  const deleted = await db.company.deleteMany({ where: { id, customers: { none: {} } } })
  if (deleted.count === 0) {
    const company = await db.company.findUnique({
      where: { id },
      select: { _count: { select: { customers: true } } },
    })
    if (!company) return { ok: false, error: "ไม่พบข้อมูลบริษัท อาจถูกลบไปแล้ว" }
    if (company._count.customers > 0) {
      return {
        ok: false,
        error: `ลบไม่ได้ เพราะมีหน่วยงานลูกค้าอยู่ภายใต้บริษัทนี้ ${company._count.customers} แห่ง`,
      }
    }
    return { ok: false, error: "ลบบริษัทไม่สำเร็จ กรุณาลองใหม่" }
  }

  await audit(user, "delete", "company", id)
  revalidatePath("/companies")
  return { ok: true, message: "ลบบริษัทเรียบร้อย" }
}
