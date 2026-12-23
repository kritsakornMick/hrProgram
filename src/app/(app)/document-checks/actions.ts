"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { Prisma } from "@/generated/prisma/client"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { parseDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { deleteUpload, saveAttachment } from "@/lib/storage"
import { emptyToNull, isValidInt4Id } from "@/lib/validators"
import { findAttachmentSlot } from "./attachments"
import { DOCUMENT_CHECK_EDITORS } from "./permissions"
import { documentCheckSchema, type DocumentCheckInput, type DocumentCheckParsed } from "./schema"

const ENTITY = "document_check"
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

/**
 * หาแบบตรวจอื่นของผู้สมัครคนนี้ (1 คนมีแบบตรวจได้ 1 ใบ)
 * ถ้ามี 2 ใบ การสัมภาษณ์จะผูกอยู่กับใบเดียว ทำให้สัญญาจ้างและสถานะผู้สมัครอ่านผิดใบ
 * ล็อกแถวผู้สมัครไว้ก่อน เพื่อไม่ให้กดบันทึกพร้อมกัน 2 เครื่องแล้วได้ 2 ใบ
 */
async function findOtherCheck(tx: Prisma.TransactionClient, applicantId: number, exceptId?: number) {
  await tx.$queryRaw`SELECT id FROM applicant WHERE id = ${applicantId} FOR UPDATE`
  return tx.documentCheck.findFirst({
    where: { applicantId, ...(exceptId ? { id: { not: exceptId } } : {}) },
    orderBy: { id: "desc" },
    select: { id: true },
  })
}

function duplicateCheckError(existingId: number): { ok: false; error: string; fieldErrors: Record<string, string[]> } {
  const message = `ผู้สมัครคนนี้มีแบบตรวจเอกสารแล้ว (DC-${String(existingId).padStart(4, "0")}) กรุณาแก้ไขใบเดิมแทน`
  return { ok: false, error: message, fieldErrors: { applicantId: [message] } }
}

export async function createDocumentCheck(input: DocumentCheckInput): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(DOCUMENT_CHECK_EDITORS, "/document-checks")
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

  const saved = await db.$transaction(async (tx) => {
    const other = await findOtherCheck(tx, applicantId)
    if (other) return { duplicateId: other.id }
    const record = await tx.documentCheck.create({ data: toDbData(parsed.data), select: { id: true } })
    await audit(user, "create", ENTITY, record.id, undefined, tx)
    return { id: record.id }
  })
  if (saved.id === undefined) return duplicateCheckError(saved.duplicateId)

  revalidatePath("/document-checks")
  return { ok: true, data: { id: saved.id }, message: `บันทึกแบบตรวจเอกสารเลขที่ ${saved.id} เรียบร้อย` }
}

export async function updateDocumentCheck(id: number, input: DocumentCheckInput): Promise<ActionResult> {
  const access = await requireRole(DOCUMENT_CHECK_EDITORS, "/document-checks")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) {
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

  const saved = await db.$transaction(async (tx) => {
    const current = await tx.documentCheck.findUnique({ where: { id }, select: { applicantId: true } })
    if (!current) return { count: 0 }
    // ตรวจเฉพาะตอนย้ายไปผู้สมัครคนอื่น (ข้อมูลเดิมที่มี 2 ใบอยู่แล้วยังแก้ไขได้)
    if (current.applicantId !== applicantId) {
      const other = await findOtherCheck(tx, applicantId, id)
      if (other) return { count: 0, duplicateId: other.id }
    }
    const { count } = await tx.documentCheck.updateMany({ where: { id }, data: toDbData(parsed.data) })
    if (count > 0) await audit(user, "update", ENTITY, id, undefined, tx)
    return { count }
  })
  if (saved.duplicateId !== undefined) return duplicateCheckError(saved.duplicateId)
  if (saved.count === 0) {
    return { ok: false, error: "ไม่พบแบบตรวจเอกสารนี้ อาจถูกลบไปแล้ว" }
  }

  revalidatePath("/document-checks")
  return { ok: true, message: "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteDocumentCheck(id: number): Promise<ActionResult> {
  const access = await requireRole(DOCUMENT_CHECK_EDITORS, "/document-checks")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) {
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
  return name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200) || "file"
}

/**
 * บันทึก/ลบไฟล์แนบ 1 ช่อง (รูปถ่าย, สำเนาบัตร, ทะเบียนบ้าน ฯลฯ ดู ATTACHMENT_SLOTS) เรียกหลัง create/update แบบตรวจสำเร็จ
 * ส่งทีละช่องทีละไฟล์ (ไม่เกินขนาดที่ Server Action รับได้ต่อครั้ง)
 * FormData: "file" = ไฟล์ใหม่ (แทนไฟล์เดิมของช่องนั้น), "remove" = "1" ลบไฟล์เดิม
 * ไฟล์เก็บที่ document-checks/<id>/<ชื่อสุ่ม> ช่องละ 1 ไฟล์ ไฟล์เดิมถูกลบจาก disk ทันทีที่แทน (ไม่เปลืองพื้นที่)
 */
export async function saveDocumentCheckAttachment(id: number, kind: string, formData: FormData): Promise<ActionResult> {
  // 1. เช็คสิทธิ์
  const access = await requireRole(DOCUMENT_CHECK_EDITORS, "/document-checks")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสแบบตรวจเอกสารไม่ถูกต้อง" }
  const slot = findAttachmentSlot(kind)
  if (!slot) return { ok: false, error: "ประเภทไฟล์แนบไม่ถูกต้อง" }

  const record = await db.documentCheck.findUnique({ where: { id }, select: { id: true } })
  if (!record) return { ok: false, error: "ไม่พบแบบตรวจเอกสารนี้ อาจถูกลบไปแล้ว" }

  const file = formData.get("file")
  const remove = formData.get("remove") === "1"
  const oldFiles = await db.documentAttachment.findMany({
    where: { documentCheckId: id, kind: slot.kind },
    select: { id: true, filePath: true },
  })

  // 2. ตรวจไฟล์และบันทึกลง disk (ตรวจชนิด/ขนาดจากเนื้อไฟล์จริงใน saveAttachment)
  let saved: { path: string; mimeType: string; sizeBytes: number; originalName: string } | null = null
  if (file instanceof File && file.size > 0) {
    const result = await saveAttachment(file, `document-checks/${id}`, slot.allowPdf)
    if (!result.ok) return { ok: false, error: `${slot.label}: ${result.error}` }
    saved = { path: result.path, mimeType: result.mimeType, sizeBytes: result.sizeBytes, originalName: cleanOriginalName(file.name) }
  } else if (!remove) {
    return { ok: true, message: "ไม่มีไฟล์ที่เปลี่ยน" }
  }

  // 3-4. บันทึกฐานข้อมูล + audit ในครั้งเดียว: แทนไฟล์เดิมด้วยไฟล์ใหม่ (หรือลบไฟล์เดิม)
  try {
    await db.$transaction(async (tx) => {
      await tx.documentAttachment.deleteMany({ where: { id: { in: oldFiles.map((f) => f.id) } } })
      if (saved) {
        await tx.documentAttachment.create({
          data: {
            documentCheckId: id,
            kind: slot.kind,
            filePath: saved.path,
            originalName: saved.originalName,
            mimeType: saved.mimeType,
            sizeBytes: saved.sizeBytes,
          },
        })
        // มีไฟล์แล้ว ติ๊กหัวข้อของช่องนี้ให้ตรงกัน
        await tx.documentCheck.update({ where: { id }, data: { [slot.flag]: true } })
      }
      await audit(user, "update", ENTITY, id, { attachment: slot.kind, change: saved ? "changed" : "removed" }, tx)
    })
  } catch (error) {
    if (saved) await deleteUpload(saved.path)
    throw error
  }
  // ลบไฟล์เก่าหลังบันทึกฐานข้อมูลสำเร็จแล้วเท่านั้น
  await Promise.all(oldFiles.map((f) => deleteUpload(f.filePath)))

  // 5. revalidate  6. ผลลัพธ์
  revalidatePath("/document-checks")
  revalidatePath(`/document-checks/${id}/edit`)
  return { ok: true, message: saved ? `บันทึกไฟล์${slot.label}เรียบร้อย` : `ลบไฟล์${slot.label}เรียบร้อย` }
}
