"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { toApplicantData } from "@/app/(app)/applicants/mapping"
import { findAttachmentSlot } from "@/app/(app)/document-checks/attachments"
import { Prisma } from "@/generated/prisma/client"
import type { ActionResult } from "@/lib/action-result"
import { auditPublic } from "@/lib/audit"
import { todayInputValue } from "@/lib/dates"
import { db } from "@/lib/db"
import { clientIp, takeRateLimit } from "@/lib/rate-limit"
import { deleteUpload, saveAttachment } from "@/lib/storage"
import { ONLINE_CHECK_COMMENT, publicApplySchema, toApplicantFields, type PublicApplyInput } from "./schema"
import { createUploadToken, readUploadToken } from "./upload-token"

/*
 * Server Actions ของหน้าสมัครงานออนไลน์ (/apply) — หน้าสาธารณะ ไม่ต้องล็อกอิน
 * ต่างจาก Action อื่นในระบบตรงขั้นที่ 1: แทน requireRole ด้วยตัวกันบอต (จำกัดจำนวนครั้งต่อ IP + ช่องดักบอต)
 * ขั้นที่เหลือครบตาม AGENTS.md: safeParse → db → audit (auditPublic) → revalidatePath → ActionResult
 *
 * หลักความปลอดภัย: Action ในไฟล์นี้ "เพิ่มข้อมูลได้อย่างเดียว" ไม่คืนข้อมูลของผู้สมัครคนใดเลย
 * ใบสมัครที่ส่งเข้ามาเป็นร่าง (isDraft) รอ HR ตรวจและกด "บันทึกใบสมัคร" ก่อนใช้งานต่อ
 */

const SOURCE = "public-apply"

const SUBMIT_LIMIT = { count: 5, windowMs: 60 * 60 * 1000 }
const UPLOAD_LIMIT = { count: 40, windowMs: 60 * 60 * 1000 }

const TOO_MANY: ActionResult<never> = { ok: false, error: "ส่งข้อมูลบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่" }

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
}

const DUPLICATE: ActionResult<never> = {
  ok: false,
  error: "เลขบัตรประชาชนนี้มีใบสมัครอยู่แล้ว กรุณาติดต่อเจ้าหน้าที่ฝ่ายบุคคล",
  fieldErrors: { nationalId: ["มีใบสมัครของเลขบัตรนี้อยู่แล้ว"] },
}

/**
 * ส่งใบสมัคร: บันทึกใบสมัคร (ร่าง) + แบบตรวจเอกสารว่างไว้รับไฟล์แนบ
 * คืนเลขอ้างอิง และบัตรผ่านสำหรับส่งไฟล์แนบทีละช่อง (uploadApplicationFile)
 */
export async function submitApplication(
  input: PublicApplyInput,
): Promise<ActionResult<{ reference: string; uploadToken: string }>> {
  // 1. กันบอต (แทน requireRole เพราะเป็นหน้าสาธารณะ)
  if (!takeRateLimit(`apply:${await clientIp()}`, SUBMIT_LIMIT.count, SUBMIT_LIMIT.windowMs)) return TOO_MANY

  // 2. ตรวจข้อมูล (วันที่สมัคร = วันนี้เสมอ ไม่ใช้ค่าจาก browser)
  const parsed = publicApplySchema.safeParse({ ...input, appliedAt: todayInputValue() })
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }
  // ช่องดักบอตมีค่า: ตอบเหมือนข้อมูลผิดทั่วไป ไม่บอกว่าจับได้
  if (parsed.data.website) return { ok: false, error: "กรุณาตรวจสอบข้อมูล" }

  const applicant = toApplicantFields(parsed.data)
  if (applicant.nationalId) {
    const existing = await db.applicant.findFirst({ where: { nationalId: applicant.nationalId }, select: { id: true } })
    if (existing) return DUPLICATE
  }

  // 3-4. บันทึกใบสมัคร + แบบตรวจเอกสาร + ประวัติ ในครั้งเดียว
  let created: { applicantId: number; checkId: number }
  try {
    created = await db.$transaction(async (tx) => {
      const row = await tx.applicant.create({
        data: { ...toApplicantData(applicant), isDraft: true },
        select: { id: true },
      })
      const check = await tx.documentCheck.create({
        data: { applicantId: row.id, isComplete: false, comment: ONLINE_CHECK_COMMENT },
        select: { id: true },
      })
      await auditPublic(SOURCE, "create", "applicant", row.id, undefined, tx)
      await auditPublic(SOURCE, "create", "document_check", check.id, undefined, tx)
      return { applicantId: row.id, checkId: check.id }
    })
  } catch (error) {
    if (isUniqueViolation(error)) return DUPLICATE
    throw error
  }

  // 5. revalidate  6. ผลลัพธ์
  revalidatePath("/applicants")
  revalidatePath("/document-checks")
  return {
    ok: true,
    data: {
      reference: `APP-${String(created.applicantId).padStart(4, "0")}`,
      uploadToken: createUploadToken(created.checkId),
    },
    message: "ส่งใบสมัครเรียบร้อย",
  }
}

/**
 * ส่งไฟล์แนบ 1 ช่อง ของใบสมัครที่เพิ่งส่ง (ช่องละ 1 ไฟล์ ส่งซ้ำช่องเดิมไม่ได้)
 * FormData: "file" = ไฟล์ (รูปถูกย่อในเบราว์เซอร์แล้ว server ตรวจชนิด/ขนาดจากเนื้อไฟล์จริงอีกครั้ง)
 */
export async function uploadApplicationFile(token: string, kind: string, formData: FormData): Promise<ActionResult> {
  // 1. กันบอต + ตรวจบัตรผ่าน
  if (!takeRateLimit(`apply-upload:${await clientIp()}`, UPLOAD_LIMIT.count, UPLOAD_LIMIT.windowMs)) return TOO_MANY
  const checkId = readUploadToken(token)
  if (!checkId) return { ok: false, error: "หมดเวลาส่งไฟล์ กรุณาติดต่อเจ้าหน้าที่ฝ่ายบุคคล" }

  // 2. ตรวจข้อมูล
  const slot = findAttachmentSlot(kind)
  if (!slot) return { ok: false, error: "ประเภทไฟล์แนบไม่ถูกต้อง" }
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: `${slot.label}: ไม่พบไฟล์` }

  const already = await db.documentAttachment.count({ where: { documentCheckId: checkId, kind: slot.kind } })
  if (already > 0) return { ok: false, error: `${slot.label}: ส่งไฟล์ช่องนี้แล้ว` }

  const saved = await saveAttachment(file, `document-checks/${checkId}`, slot.allowPdf)
  if (!saved.ok) return { ok: false, error: `${slot.label}: ${saved.error}` }

  // 3-4. บันทึกไฟล์แนบ + ติ๊กหัวข้อของช่องนี้ + ประวัติ
  try {
    await db.$transaction(async (tx) => {
      await tx.documentAttachment.create({
        data: {
          documentCheckId: checkId,
          kind: slot.kind,
          filePath: saved.path,
          originalName: file.name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200) || "file",
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
        },
      })
      await tx.documentCheck.update({ where: { id: checkId }, data: { [slot.flag]: true } })
      await auditPublic(SOURCE, "update", "document_check", checkId, { attachment: slot.kind }, tx)
    })
  } catch (error) {
    await deleteUpload(saved.path)
    throw error
  }

  // 5. revalidate  6. ผลลัพธ์
  revalidatePath(`/document-checks/${checkId}/edit`)
  return { ok: true, message: `ส่งไฟล์${slot.label}เรียบร้อย` }
}
