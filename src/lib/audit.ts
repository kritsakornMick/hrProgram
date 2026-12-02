import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { db } from "@/lib/db"
import type { CurrentUser } from "@/lib/session"

export type AuditAction = "create" | "update" | "delete" | "view" | "export"

/** ตัวเชื่อมฐานข้อมูลที่ใช้บันทึก: db ปกติ หรือ tx ใน db.$transaction */
type AuditClient = Pick<Prisma.TransactionClient, "auditLog">

/**
 * บันทึกประวัติการเข้าถึงข้อมูล (PDPA)
 * เรียกทุกครั้งหลังเพิ่ม/แก้/ลบข้อมูล และตอนออกเอกสารที่มีข้อมูลส่วนบุคคล
 *
 * ตัวอย่าง: await audit(user, "update", "company", company.id)
 *
 * ถ้าบันทึกข้อมูลใน db.$transaction ให้ส่ง tx เป็นตัวสุดท้าย ข้อมูลกับประวัติจะสำเร็จหรือยกเลิกพร้อมกัน
 * (ไม่มีกรณีข้อมูลเปลี่ยนแล้วแต่ไม่มีประวัติ):
 *   await db.$transaction(async (tx) => {
 *     const row = await tx.customer.create({ data })
 *     await audit(user, "create", "customer", row.id, undefined, tx)
 *   })
 */
export async function audit(
  user: CurrentUser,
  action: AuditAction,
  entity: string,
  entityId?: string | number,
  detail?: Record<string, unknown>,
  client: AuditClient = db,
) {
  // admin ที่สวมรอยเป็นผู้ใช้อื่น ต้องรู้ว่าใครทำจริง (ไม่อย่างนั้นประวัติจะเป็นชื่อผู้ถูกสวมรอยคนเดียว)
  const fullDetail = user.impersonatedBy ? { ...detail, impersonatedBy: user.impersonatedBy } : detail
  await client.auditLog.create({
    data: {
      userId: user.id,
      action,
      entity,
      entityId: entityId === undefined ? null : String(entityId),
      detail: fullDetail ? JSON.parse(JSON.stringify(fullDetail)) : undefined,
    },
  })
}

/**
 * บันทึกประวัติของการกระทำที่ไม่มีผู้ใช้ล็อกอิน (เช่น ผู้สมัครส่งใบสมัครเองจากหน้า /apply)
 * userId เป็น null และระบุที่มาใน detail.source
 */
export async function auditPublic(
  source: string,
  action: AuditAction,
  entity: string,
  entityId?: string | number,
  detail?: Record<string, unknown>,
  client: AuditClient = db,
) {
  await client.auditLog.create({
    data: {
      userId: null,
      action,
      entity,
      entityId: entityId === undefined ? null : String(entityId),
      detail: JSON.parse(JSON.stringify({ source, ...detail })),
    },
  })
}

const VIEW_DEDUPE_MS = 60_000

/**
 * บันทึกการเปิดดูข้อมูลส่วนบุคคล (ใช้ในหน้าที่แสดงข้อมูลเต็ม เช่น หน้าแก้ไขใบสมัคร)
 * ถ้าคนเดิมเปิดรายการเดิมซ้ำภายใน 1 นาที (เช่น หน้าโหลดใหม่หลังกดบันทึก) นับเป็นครั้งเดียว
 */
export async function auditView(user: CurrentUser, entity: string, entityId: string | number) {
  const recent = await db.auditLog.findFirst({
    where: {
      userId: user.id,
      action: "view",
      entity,
      entityId: String(entityId),
      createdAt: { gte: new Date(Date.now() - VIEW_DEDUPE_MS) },
    },
    select: { id: true },
  })
  if (!recent) await audit(user, "view", entity, entityId)
}
