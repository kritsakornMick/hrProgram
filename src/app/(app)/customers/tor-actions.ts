"use server"

import { revalidatePath } from "next/cache"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { deleteUpload, saveTorFile } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"
import { CUSTOMER_EDITORS } from "./permissions"
import { cleanTorFileName } from "./tor-schema"

const ENTITY = "customer_tor_file"
const CUSTOMER_NOT_FOUND = "ไม่พบหน่วยงานนี้ อาจถูกลบไปแล้ว"

function revalidateTor(customerId: number) {
  revalidatePath(`/customers/${customerId}/edit`)
  revalidatePath("/customers/tor")
  revalidatePath(`/customers/tor/${customerId}`)
}

/** แนบไฟล์ TOR ครั้งละ 1 ไฟล์ (หน้าเว็บส่งทีละไฟล์ ไฟล์ที่ไม่ผ่านจึงไม่ทำให้ไฟล์อื่นเสียไปด้วย) FormData: "file" */
export async function addCustomerTorFile(customerId: number, formData: FormData): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(customerId)) return { ok: false, error: "รหัสหน่วยงานลูกค้าไม่ถูกต้อง" }
  const file = formData.get("file")
  if (!(file instanceof File)) return { ok: false, error: "กรุณาเลือกไฟล์ TOR" }

  const customer = await db.customer.findUnique({ where: { id: customerId }, select: { id: true } })
  if (!customer) return { ok: false, error: CUSTOMER_NOT_FOUND }

  const saved = await saveTorFile(file, `customer-tor/${customerId}`)
  if (!saved.ok) return saved

  try {
    const created = await db.$transaction(async (tx) => {
      // หน่วยงานอาจถูกลบระหว่างย่อไฟล์ ล็อกแถวไว้ไม่ให้ลบจนกว่าจะบันทึกเสร็จ
      const found = await tx.$queryRaw<unknown[]>`SELECT id FROM customer WHERE id = ${customerId} FOR SHARE`
      if (found.length === 0) return false
      const row = await tx.customerTorFile.create({
        data: {
          customerId,
          filePath: saved.path,
          originalName: cleanTorFileName(file.name),
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
        },
        select: { id: true },
      })
      await audit(user, "create", ENTITY, row.id, { customerId }, tx)
      return true
    })
    if (!created) {
      await deleteUpload(saved.path)
      return { ok: false, error: CUSTOMER_NOT_FOUND }
    }
  } catch (error) {
    await deleteUpload(saved.path)
    throw error
  }

  revalidateTor(customerId)
  return { ok: true, message: "แนบไฟล์ TOR เรียบร้อย" }
}

export async function deleteCustomerTorFile(fileId: number): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(fileId)) return { ok: false, error: "รหัสไฟล์ไม่ถูกต้อง" }

  const file = await db.customerTorFile.findUnique({
    where: { id: fileId },
    select: { filePath: true, customerId: true },
  })
  if (!file) return { ok: false, error: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" }

  await db.$transaction(async (tx) => {
    await tx.customerTorFile.deleteMany({ where: { id: fileId } })
    await audit(user, "delete", ENTITY, fileId, { customerId: file.customerId }, tx)
  })
  await deleteUpload(file.filePath)

  revalidateTor(file.customerId)
  return { ok: true, message: "ลบไฟล์ TOR เรียบร้อย" }
}
