"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { parseDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { deleteUpload, saveImage } from "@/lib/storage"
import { emptyToNull } from "@/lib/validators"
import { DOCUMENT_CHECK_EDITORS } from "./permissions"
import { documentCheckSchema, type DocumentCheckInput, type DocumentCheckParsed } from "./schema"

const ENTITY = "document_check"
const MAX_DB_INT = 2_147_483_647

function toDbData(parsed: DocumentCheckParsed) {
  const normalized = emptyToNull({
    carLicenseType: parsed.hasCarLicense ? parsed.carLicenseType : "",
    comment: parsed.comment,
  })

  return {
    applicantId: Number(parsed.applicantId),
    checkedById: parsed.checkedById ? Number(parsed.checkedById) : null,
    checkedAt: parseDateInput(parsed.checkedAt),
    hasPhoto: parsed.hasPhoto,
    hasIdCard: parsed.hasIdCard,
    hasHouseRegistration: parsed.hasHouseRegistration,
    hasEducationCert: parsed.hasEducationCert,
    hasCarLicense: parsed.hasCarLicense,
    carLicenseType: normalized.carLicenseType,
    hasMotorcycleLicense: parsed.hasMotorcycleLicense,
    hasDisabilityCard: parsed.hasDisabilityCard,
    hasMilitaryDoc: parsed.hasMilitaryDoc,
    hasOther: parsed.hasOther,
    isComplete: parsed.isComplete,
    comment: normalized.comment,
  }
}

export async function createDocumentCheck(input: DocumentCheckInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(DOCUMENT_CHECK_EDITORS)
  if (!access.ok) return access
  const user = access.user
  const parsed = documentCheckSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const applicantId = Number(parsed.data.applicantId)
  const applicant = await db.applicant.findFirst({
    where: { id: applicantId, isDraft: false },
    select: { id: true },
  })
  if (!applicant) {
    return {
      ok: false,
      error: "ไม่พบข้อมูลผู้สมัครที่เลือก หรือใบสมัครยังเป็นฉบับร่าง",
      fieldErrors: { applicantId: ["ไม่พบผู้สมัครในระบบหรือยังเป็นฉบับร่าง"] },
    }
  }

  if (parsed.data.checkedById) {
    const staff = await db.staff.findUnique({ where: { id: Number(parsed.data.checkedById) }, select: { id: true } })
    if (!staff) {
      return {
        ok: false,
        error: "ไม่พบข้อมูลพนักงานผู้ตรวจที่เลือก",
        fieldErrors: { checkedById: ["ไม่พบพนักงานในระบบ"] },
      }
    }
  }

  const checkedAt = parseDateInput(parsed.data.checkedAt)
  if (!checkedAt) {
    return {
      ok: false,
      error: "รูปแบบวันที่ตรวจเอกสารไม่ถูกต้อง",
      fieldErrors: { checkedAt: ["วันที่ไม่ถูกต้อง"] },
    }
  }

  const record = await db.documentCheck.create({
    data: toDbData(parsed.data),
    select: { id: true },
  })

  await audit(user, "create", ENTITY, record.id)
  revalidatePath("/document-checks")
  return { ok: true, data: { id: record.id }, message: `บันทึกแบบตรวจเอกสารเลขที่ ${record.id} เรียบร้อย` }
}

export async function updateDocumentCheck(id: number, input: DocumentCheckInput): Promise<ActionResult> {
  const access = await requireRole(DOCUMENT_CHECK_EDITORS)
  if (!access.ok) return access
  const user = access.user
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
    return { ok: false, error: "รหัสแบบตรวจเอกสารไม่ถูกต้อง" }
  }

  const parsed = documentCheckSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const applicantId = Number(parsed.data.applicantId)
  const applicant = await db.applicant.findFirst({
    where: {
      id: applicantId,
      OR: [{ isDraft: false }, { documentChecks: { some: { id } } }],
    },
    select: { id: true },
  })
  if (!applicant) {
    return {
      ok: false,
      error: "ไม่พบข้อมูลผู้สมัครที่เลือก หรือใบสมัครยังเป็นฉบับร่าง",
      fieldErrors: { applicantId: ["ไม่พบผู้สมัครในระบบหรือยังเป็นฉบับร่าง"] },
    }
  }

  if (parsed.data.checkedById) {
    const staff = await db.staff.findUnique({ where: { id: Number(parsed.data.checkedById) }, select: { id: true } })
    if (!staff) {
      return {
        ok: false,
        error: "ไม่พบข้อมูลพนักงานผู้ตรวจที่เลือก",
        fieldErrors: { checkedById: ["ไม่พบพนักงานในระบบ"] },
      }
    }
  }

  const checkedAt = parseDateInput(parsed.data.checkedAt)
  if (!checkedAt) {
    return {
      ok: false,
      error: "รูปแบบวันที่ตรวจเอกสารไม่ถูกต้อง",
      fieldErrors: { checkedAt: ["วันที่ไม่ถูกต้อง"] },
    }
  }

  const updated = await db.documentCheck.updateMany({
    where: { id },
    data: toDbData(parsed.data),
  })
  if (updated.count === 0) {
    return { ok: false, error: "ไม่พบแบบตรวจเอกสารนี้ อาจถูกลบไปแล้ว" }
  }

  await audit(user, "update", ENTITY, id)
  revalidatePath("/document-checks")
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteDocumentCheck(id: number): Promise<ActionResult> {
  const access = await requireRole(DOCUMENT_CHECK_EDITORS)
  if (!access.ok) return access
  const user = access.user
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
    return { ok: false, error: "รหัสแบบตรวจเอกสารไม่ถูกต้อง" }
  }

  // เก็บ path ไฟล์แนบไว้ก่อน (แถวใน document_attachment จะถูกลบตามแบบตรวจด้วย onDelete: Cascade)
  const attachments = await db.documentAttachment.findMany({ where: { documentCheckId: id }, select: { filePath: true } })

  const deleted = await db.documentCheck.deleteMany({
    where: { id, interviews: { none: {} } },
  })

  if (deleted.count === 0) {
    const existing = await db.documentCheck.findUnique({
      where: { id },
      include: { _count: { select: { interviews: true } } },
    })
    if (!existing) {
      return { ok: false, error: "ไม่พบแบบตรวจเอกสารนี้ อาจถูกลบไปแล้ว" }
    }
    return {
      ok: false,
      error: `ลบไม่ได้ เพราะมีข้อมูลการสัมภาษณ์งานเชื่อมโยงอยู่ ${existing._count.interviews} รายการ`,
    }
  }

  await Promise.all(attachments.map((a) => deleteUpload(a.filePath)))
  await audit(user, "delete", ENTITY, id)
  revalidatePath("/document-checks")
  return { ok: true, message: "ลบแบบตรวจเอกสารเรียบร้อย" }
}

/** ตัดชื่อไฟล์เดิมให้สั้นและไม่มีอักขระแปลก (เก็บไว้แสดงเท่านั้น ไม่ได้ใช้เป็นชื่อไฟล์บน disk) */
function cleanOriginalName(name: string) {
  return name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200) || "photo"
}

/**
 * บันทึก/ลบรูปถ่ายผู้สมัคร (หัวข้อที่ 1 "แนบรูปถ่าย") เรียกหลัง create/update แบบตรวจสำเร็จ
 * FormData: "photo" = ไฟล์ใหม่ (แทนรูปเดิม), "removePhoto" = "1" ลบรูปเดิม
 * ไฟล์เก็บที่ document-checks/<id>/<ชื่อสุ่ม> และเก็บไว้ 1 รูปต่อแบบตรวจ
 */
export async function saveDocumentCheckPhoto(id: number, formData: FormData): Promise<ActionResult> {
  // 1. เช็คสิทธิ์
  const access = await requireRole(DOCUMENT_CHECK_EDITORS)
  if (!access.ok) return access
  const user = access.user
  if (!Number.isInteger(id) || id <= 0 || id > MAX_DB_INT) return { ok: false, error: "รหัสแบบตรวจเอกสารไม่ถูกต้อง" }

  const record = await db.documentCheck.findUnique({ where: { id }, select: { id: true } })
  if (!record) return { ok: false, error: "ไม่พบแบบตรวจเอกสารนี้ อาจถูกลบไปแล้ว" }

  const file = formData.get("photo")
  const remove = formData.get("removePhoto") === "1"
  const oldPhotos = await db.documentAttachment.findMany({
    where: { documentCheckId: id, kind: "PHOTO" },
    select: { id: true, filePath: true },
  })

  // 2. ตรวจไฟล์และบันทึกลง disk (ตรวจชนิด/ขนาดจากเนื้อไฟล์จริงใน saveImage)
  let saved: { path: string; mimeType: string; sizeBytes: number; originalName: string } | null = null
  if (file instanceof File && file.size > 0) {
    const result = await saveImage(file, `document-checks/${id}`)
    if (!result.ok) return { ok: false, error: `รูปถ่าย: ${result.error}` }
    saved = { path: result.path, mimeType: result.mimeType, sizeBytes: result.sizeBytes, originalName: cleanOriginalName(file.name) }
  } else if (!remove) {
    return { ok: true, message: "ไม่มีรูปที่เปลี่ยน" }
  }

  // 3. บันทึกฐานข้อมูล: แทนรูปเดิมด้วยรูปใหม่ (หรือลบรูปเดิม) ในครั้งเดียว
  try {
    await db.$transaction([
      db.documentAttachment.deleteMany({ where: { id: { in: oldPhotos.map((p) => p.id) } } }),
      ...(saved
        ? [
            db.documentAttachment.create({
              data: {
                documentCheckId: id,
                kind: "PHOTO",
                filePath: saved.path,
                originalName: saved.originalName,
                mimeType: saved.mimeType,
                sizeBytes: saved.sizeBytes,
              },
            }),
            // มีไฟล์รูปแล้ว ติ๊กหัวข้อ "รูปถ่าย" ให้ตรงกัน
            db.documentCheck.update({ where: { id }, data: { hasPhoto: true } }),
          ]
        : []),
    ])
  } catch (error) {
    if (saved) await deleteUpload(saved.path)
    throw error
  }
  // ลบไฟล์เก่าหลังบันทึกฐานข้อมูลสำเร็จแล้วเท่านั้น
  await Promise.all(oldPhotos.map((p) => deleteUpload(p.filePath)))

  // 4. audit  5. revalidate  6. ผลลัพธ์
  await audit(user, "update", ENTITY, id, { photo: saved ? "changed" : "removed" })
  revalidatePath("/document-checks")
  revalidatePath(`/document-checks/${id}/edit`)
  return { ok: true, message: saved ? "บันทึกรูปถ่ายเรียบร้อย" : "ลบรูปถ่ายเรียบร้อย" }
}