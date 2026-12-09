"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { HR_ROLES } from "@/lib/permissions"
import { requireRole } from "@/lib/session"
import { deleteUpload, saveImage } from "@/lib/storage"
import { emptyToNull, isValidInt4Id } from "@/lib/validators"
import { staffSchema, type StaffInput } from "./schema"

const STAFF_EDITORS = HR_ROLES

type StaffWithRelationCounts = {
  _count: {
    documentChecks: number
    interviews: number
    interviewReferralsMade: number
    assignmentLettersMade: number
  }
}

/** ช่องรูปใน FormData → คอลัมน์ในตาราง staff */
const IMAGE_FIELDS = [
  { key: "photo", column: "photoPath", label: "รูปพนักงาน" },
  { key: "signature", column: "signaturePath", label: "ลายเซ็น" },
] as const

function hasRelatedStaffRecords(staff: StaffWithRelationCounts) {
  return Object.values(staff._count).some((count) => count > 0)
}

async function findStaffForDelete(id: number) {
  return db.staff.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          documentChecks: true,
          interviews: true,
          interviewReferralsMade: true,
          assignmentLettersMade: true,
        },
      },
    },
  })
}

function toDateOrNull(value: string | null) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export async function createStaff(input: StaffInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(STAFF_EDITORS, "/staff")
  if (!access.ok) return access
  const user = access.user
  const parsed = staffSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const raw = emptyToNull(parsed.data)
  if (raw.code) {
    const exists = await db.staff.findUnique({ where: { code: raw.code } })
    if (exists) return { ok: false, error: "รหัสพนักงานนี้มีอยู่แล้ว", fieldErrors: { code: ["รหัสซ้ำ"] } }
  }

  const staff = await db.staff.create({
    data: {
      ...raw,
      name: parsed.data.name,
      startDate: toDateOrNull(raw.startDate),
      endDate: toDateOrNull(raw.endDate),
    },
  })

  await audit(user, "create", "staff", staff.id)
  revalidatePath("/staff")
  return { ok: true, data: { id: staff.id }, message: "เพิ่มพนักงานบริษัทเรียบร้อย" }
}

export async function updateStaff(id: number, input: StaffInput): Promise<ActionResult> {
  const access = await requireRole(STAFF_EDITORS, "/staff")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสพนักงานไม่ถูกต้อง" }

  const parsed = staffSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const raw = emptyToNull(parsed.data)
  if (raw.code) {
    const duplicate = await db.staff.findFirst({ where: { code: raw.code, NOT: { id } } })
    if (duplicate) return { ok: false, error: "รหัสพนักงานนี้มีอยู่แล้ว", fieldErrors: { code: ["รหัสซ้ำ"] } }
  }

  const updated = await db.staff.updateMany({
    where: { id },
    data: {
      ...raw,
      name: parsed.data.name,
      startDate: toDateOrNull(raw.startDate),
      endDate: toDateOrNull(raw.endDate),
    },
  })
  if (updated.count === 0) {
    return { ok: false, error: "ไม่พบข้อมูลพนักงาน อาจถูกลบไปแล้ว" }
  }

  await audit(user, "update", "staff", id)
  revalidatePath("/staff")
  revalidatePath(`/staff/${id}/edit`)
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteStaff(id: number): Promise<ActionResult> {
  const access = await requireRole(STAFF_EDITORS, "/staff")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสพนักงานไม่ถูกต้อง" }

  const staff = await findStaffForDelete(id)
  if (!staff) {
    return { ok: false, error: "ไม่พบข้อมูลพนักงาน" }
  }

  if (hasRelatedStaffRecords(staff)) {
    return { ok: false, error: "ลบไม่ได้ เพราะพนักงานคนนี้มีประวัติการบันทึกเอกสารหรือสัมภาษณ์ในระบบแล้ว" }
  }

  const deleted = await db.staff.deleteMany({
    where: {
      id,
      documentChecks: { none: {} },
      interviews: { none: {} },
      interviewReferralsMade: { none: {} },
      assignmentLettersMade: { none: {} },
    },
  })
  if (deleted.count === 0) {
    const current = await findStaffForDelete(id)
    if (!current) return { ok: false, error: "ไม่พบข้อมูลพนักงาน อาจถูกลบไปแล้ว" }
    if (hasRelatedStaffRecords(current)) {
      return { ok: false, error: "ลบไม่ได้ เพราะพนักงานคนนี้มีประวัติการบันทึกเอกสารหรือสัมภาษณ์ในระบบแล้ว" }
    }
    return { ok: false, error: "ไม่พบข้อมูลพนักงาน อาจถูกลบไปแล้ว" }
  }

  // ลบไฟล์หลังลบข้อมูลสำเร็จแล้วเท่านั้น
  await Promise.all([deleteUpload(staff.photoPath), deleteUpload(staff.signaturePath)])
  await audit(user, "delete", "staff", id)
  revalidatePath("/staff")
  return { ok: true, message: "ลบข้อมูลพนักงานเรียบร้อย" }
}

/**
 * บันทึก/ลบรูปพนักงานและลายเซ็น (เรียกหลัง createStaff/updateStaff สำเร็จ)
 * FormData: "photo" / "signature" = ไฟล์ใหม่, "removePhoto" / "removeSignature" = "1" เมื่อต้องการลบรูปเดิม
 * ไฟล์เก็บที่ staff/<id>/<ชื่อสุ่ม> และลบไฟล์เก่าหลังบันทึกฐานข้อมูลสำเร็จ
 */
export async function saveStaffImages(id: number, formData: FormData): Promise<ActionResult> {
  // 1. เช็คสิทธิ์
  const access = await requireRole(STAFF_EDITORS, "/staff")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "ไม่พบข้อมูลพนักงาน" }

  const staff = await db.staff.findUnique({ where: { id }, select: { photoPath: true, signaturePath: true } })
  if (!staff) return { ok: false, error: "ไม่พบข้อมูลพนักงาน" }

  // 2. ตรวจไฟล์และบันทึกลง disk (ตรวจชนิด/ขนาดจากเนื้อไฟล์จริงใน saveImage)
  const data: { photoPath?: string | null; signaturePath?: string | null } = {}
  const savedPaths: string[] = []
  const oldPaths: (string | null)[] = []
  for (const field of IMAGE_FIELDS) {
    const file = formData.get(field.key)
    const remove = formData.get(field.key === "photo" ? "removePhoto" : "removeSignature") === "1"
    if (file instanceof File && file.size > 0) {
      const saved = await saveImage(file, `staff/${id}`)
      if (!saved.ok) {
        await Promise.all(savedPaths.map((p) => deleteUpload(p)))
        return { ok: false, error: `${field.label}: ${saved.error}` }
      }
      savedPaths.push(saved.path)
      data[field.column] = saved.path
      oldPaths.push(staff[field.column])
    } else if (remove) {
      data[field.column] = null
      oldPaths.push(staff[field.column])
    }
  }
  if (Object.keys(data).length === 0) return { ok: true, message: "ไม่มีรูปที่เปลี่ยน" }

  // 3. บันทึก path ลงฐานข้อมูล (ถ้าไม่สำเร็จ ลบไฟล์ใหม่ทิ้ง) แล้วค่อยลบไฟล์เก่า
  const updated = await db.staff.updateMany({ where: { id }, data })
  if (updated.count === 0) {
    await Promise.all(savedPaths.map((p) => deleteUpload(p)))
    return { ok: false, error: "ไม่พบข้อมูลพนักงาน อาจถูกลบไปแล้ว" }
  }
  await Promise.all(oldPaths.map((p) => deleteUpload(p)))

  // 4. audit  5. revalidate  6. ผลลัพธ์
  await audit(user, "update", "staff", id, {
    photo: "photoPath" in data ? (data.photoPath ? "changed" : "removed") : undefined,
    signature: "signaturePath" in data ? (data.signaturePath ? "changed" : "removed") : undefined,
  })
  revalidatePath("/staff")
  revalidatePath(`/staff/${id}/edit`)
  return { ok: true, message: "บันทึกรูปเรียบร้อย" }
}