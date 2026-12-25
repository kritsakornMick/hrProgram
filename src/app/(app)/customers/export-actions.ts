"use server"

import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { customerExportWhere } from "./export-data"
import { customerExportSchema, type CustomerExportInput } from "./export-schema"
import { CUSTOMER_EDITORS } from "./permissions"

/**
 * ตรวจช่วงวันที่ก่อนดาวน์โหลด เพื่อแจ้งในหน้าจอเมื่อไม่มีข้อมูล แทนที่จะได้ไฟล์เปล่า
 * (อ่านอย่างเดียว จึงไม่มี audit/revalidate ส่วน audit "export" อยู่ใน export/route.ts)
 */
export async function checkCustomerExport(input: CustomerExportInput): Promise<ActionResult> {
  const auth = await requireRole(CUSTOMER_EDITORS, "/customers", "view")
  if (!auth.ok) return auth

  const parsed = customerExportSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "ข้อมูลไม่ถูกต้อง", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const total = await db.customer.count({ where: customerExportWhere(parsed.data) })
  if (total === 0) return { ok: false, error: "ไม่พบหน่วยงานลูกค้าในช่วงวันที่ที่เลือก" }
  return { ok: true, message: `กำลังดาวน์โหลดข้อมูล ${total.toLocaleString("th-TH")} หน่วยงาน` }
}
