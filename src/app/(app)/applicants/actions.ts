"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { z } from "zod"
import { Prisma } from "@/generated/prisma/client"
import type { AttachmentKind } from "@/generated/prisma/enums"
import type { ActionResult } from "@/lib/action-result"
import { audit, auditAnonymous } from "@/lib/audit"
import { todayDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { ApplicantOcrError, extractApplicantOcrResult } from "@/lib/applicant-ocr"
import { deleteUpload, saveApplicantDocument, saveAttachment, saveImage } from "@/lib/storage"
import { takeRateLimit } from "@/lib/public-rate-limit"
import { isValidInt4Id } from "@/lib/validators"
import { toApplicantData } from "./mapping"
import type { ApplicantOcrResult } from "./ocr-parser"
import { APPLICANT_EDITORS } from "./permissions"
import { SAVE_MODES, schemaFor, type ApplicantInput, type SaveMode } from "./schema"
import { ATTACHMENT_SLOTS } from "../document-checks/attachments"
import { CAR_LICENSE_TYPES } from "../document-checks/schema"

/*
 * Actions หลังบ้านของใบสมัครงานทำครบ 6 ขั้นตาม AGENTS.md:
 * 1. requireRole  2. safeParse  3. db.*  4. audit  5. revalidatePath  6. คืน ActionResult
 *
 * mode = "draft"  (บันทึกร่าง)     ตรวจแค่รูปแบบ + ต้องมีชื่อ  → isDraft = true
 * mode = "submit" (บันทึกใบสมัคร) ตรวจช่องบังคับครบ          → isDraft = false
 * ใบที่ "บันทึกใบสมัคร" แล้ว กลับไปเป็นร่างไม่ได้ (กันช่องบังคับถูกลบทิ้ง)
 * submitPublicApplicant และ extractPublicApplicantFields เปิดให้ผู้สมัครที่ไม่ล็อกอินใช้โดยตั้งใจ
 * จึงตรวจข้อมูลซ้ำและจำกัดคำขอแทนการ requireRole
 */

const modeSchema = z.enum(SAVE_MODES)
const PUBLIC_SUBMISSION_LIMIT = { count: 20, windowMs: 60 * 60 * 1000 }
const PUBLIC_OCR_LIMIT = { count: 10, windowMs: 10 * 60 * 1000 }
const HONEYPOT_FIELD = "website"

/** mode แปลกๆ จาก browser ให้ตรวจแบบเข้มที่สุด */
function parseMode(mode: unknown): SaveMode {
  const parsed = modeSchema.safeParse(mode)
  return parsed.success ? parsed.data : "submit"
}

function duplicateNationalIdError(otherId?: number): ActionResult<never> {
  const message = otherId
    ? `เลขบัตรประชาชนนี้มีอยู่แล้วในใบสมัครเลขที่ ${otherId}`
    : "เลขบัตรประชาชนนี้มีอยู่แล้วในใบสมัครอื่น"
  return { ok: false, error: message, fieldErrors: { nationalId: [message] } }
}

/** เลขบัตรซ้ำกับผู้สมัครคนอื่นไหม (คืนเลขที่ใบสมัครที่ซ้ำ) — ฐานข้อมูลมี @unique กันอีกชั้น */
async function findDuplicateNationalId(nationalId: string, excludeId?: number) {
  if (!nationalId) return undefined
  const other = await db.applicant.findFirst({
    where: { nationalId, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    select: { id: true },
  })
  return other?.id
}

/** บันทึกพร้อมกันสองคนด้วยเลขบัตรเดียวกัน: ตัวที่สองจะชน @unique ในฐานข้อมูล */
function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
}

async function getPublicClientKey(action: "submit" | "ocr") {
  const requestHeaders = await headers()
  const forwardedFor = requestHeaders.get("x-forwarded-for")
  const clientAddress = forwardedFor?.split(",")[0]?.trim() || "unknown"
  return `public-applicant:${action}:${clientAddress}`
}

function hasFilledHoneypot(formData: FormData) {
  const value = formData.get(HONEYPOT_FIELD)
  return value !== null && (typeof value !== "string" || value.trim() !== "")
}

const publicRateLimitError = "มีการส่งคำขอจากเครือข่ายนี้บ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่"
const publicDuplicateNationalIdError =
  "เลขบัตรประชาชนนี้ไม่สามารถใช้ส่งใบสมัครได้ กรุณาตรวจสอบข้อมูลหรือติดต่อเจ้าหน้าที่"

export async function extractPublicApplicantFields(
  formData: FormData,
): Promise<ActionResult<ApplicantOcrResult>> {
  const clientKey = await getPublicClientKey("ocr")
  if (!takeRateLimit(clientKey, PUBLIC_OCR_LIMIT.count, PUBLIC_OCR_LIMIT.windowMs)) {
    return { ok: false, error: publicRateLimitError }
  }
  if (hasFilledHoneypot(formData)) return { ok: false, error: "ไม่สามารถอ่านไฟล์ได้ กรุณาลองใหม่อีกครั้ง" }
  const resumeValue = formData.get("resumeDocument")
  if (resumeValue !== null && resumeValue !== "") {
    return { ok: false, error: "หน้าใบสมัครนี้ไม่รองรับการแนบเรซูเม่" }
  }

  const documents: { file: File; label: string; isIdCard: boolean; allowPdf: boolean; kind: AttachmentKind }[] = []
  const documentKinds: AttachmentKind[] = []
  for (const slot of ATTACHMENT_SLOTS) {
    const value = formData.get(`attachment:${slot.kind}`)
    if (value === null || value === "") continue
    if (!(value instanceof File)) return { ok: false, error: `ไฟล์${slot.label}ไม่ถูกต้อง` }
    documentKinds.push(slot.kind)
    documents.push({
      file: value,
      label: slot.kind === "ID_CARD" ? "บัตรประชาชน" : slot.label,
      isIdCard: slot.kind === "ID_CARD",
      allowPdf: slot.allowPdf,
      kind: slot.kind,
    })
  }

  if (documents.length === 0) return { ok: false, error: "กรุณาแนบเอกสารประกอบใบสมัครอย่างน้อย 1 รายการก่อนอ่านข้อมูล" }

  await auditAnonymous("view", "applicant", undefined, {
    operation: "public-document-ocr",
    documentKinds,
  })

  try {
    const extraction = await extractApplicantOcrResult({ documents })
    return { ok: true, data: extraction }
  } catch (error) {
    if (error instanceof ApplicantOcrError) return { ok: false, error: error.message }
    throw error
  }
}

export async function submitPublicApplicant(
  input: ApplicantInput,
  formData: FormData,
): Promise<ActionResult> {
  const clientKey = await getPublicClientKey("submit")
  if (!takeRateLimit(clientKey, PUBLIC_SUBMISSION_LIMIT.count, PUBLIC_SUBMISSION_LIMIT.windowMs)) {
    return { ok: false, error: publicRateLimitError }
  }
  if (hasFilledHoneypot(formData)) return { ok: false, error: "ไม่สามารถส่งใบสมัครได้ กรุณาลองใหม่อีกครั้ง" }
  const resumeValue = formData.get("resumeDocument")
  if (resumeValue !== null && resumeValue !== "") {
    return { ok: false, error: "หน้าใบสมัครนี้ไม่รองรับการแนบเรซูเม่" }
  }

  const parsed = schemaFor("submit").safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const duplicateId = await findDuplicateNationalId(parsed.data.nationalId)
  if (duplicateId) {
    return { ok: false, error: publicDuplicateNationalIdError, fieldErrors: { nationalId: [publicDuplicateNationalIdError] } }
  }

  const carLicenseValue = formData.get("attachment:CAR_LICENSE")
  const documentCheckCarLicenseTypeValue = formData.get("documentCheckCarLicenseType")
  const documentCheckCarLicenseType =
    typeof documentCheckCarLicenseTypeValue === "string" ? documentCheckCarLicenseTypeValue.trim() : ""
  if (
    carLicenseValue instanceof File &&
    carLicenseValue.size > 0 &&
    !CAR_LICENSE_TYPES.some((type) => type === documentCheckCarLicenseType)
  ) {
    return { ok: false, error: "กรุณาเลือกชนิดใบขับขี่รถยนต์" }
  }

  const uploaded = await saveApplicantDocuments(formData, true)
  if (!uploaded.ok) return uploaded
  const checklistUploads = await savePublicChecklistAttachments(formData)
  if (!checklistUploads.ok) {
    await Promise.all(uploaded.documents.savedPaths.map((filePath) => deleteUpload(filePath)))
    return checklistUploads
  }

  try {
    const otherAttachment = checklistUploads.attachments.find((attachment) => attachment.kind === "OTHER")
    await db.$transaction(async (tx) => {
      const created = await tx.applicant.create({
        data: {
          ...toApplicantData(parsed.data),
          appliedAt: todayDate(),
          isDraft: false,
          applicantPhotoFilePath: uploaded.documents.applicantPhotoFilePath ?? null,
          idCardFilePath: uploaded.documents.idCardFilePath ?? null,
          resumeFilePath: uploaded.documents.resumeFilePath ?? null,
        },
        select: { id: true },
      })
      const documentCheck = await tx.documentCheck.create({
        data: {
          applicantId: created.id,
          hasPhoto: checklistUploads.attachments.some((attachment) => attachment.kind === "PHOTO"),
          hasIdCard: checklistUploads.attachments.some((attachment) => attachment.kind === "ID_CARD"),
          hasHouseRegistration: checklistUploads.attachments.some(
            (attachment) => attachment.kind === "HOUSE_REGISTRATION",
          ),
          hasEducationCert: checklistUploads.attachments.some((attachment) => attachment.kind === "EDUCATION_CERT"),
          hasCarLicense: checklistUploads.attachments.some((attachment) => attachment.kind === "CAR_LICENSE"),
          carLicenseType: checklistUploads.attachments.some((attachment) => attachment.kind === "CAR_LICENSE")
            ? documentCheckCarLicenseType
            : null,
          hasMotorcycleLicense: checklistUploads.attachments.some(
            (attachment) => attachment.kind === "MOTORCYCLE_LICENSE",
          ),
          hasDisabilityCard: checklistUploads.attachments.some((attachment) => attachment.kind === "DISABILITY_CARD"),
          hasMilitaryDoc: checklistUploads.attachments.some((attachment) => attachment.kind === "MILITARY_DOC"),
          hasOther: checklistUploads.attachments.some((attachment) => attachment.kind === "OTHER"),
          comment: otherAttachment ? `เอกสารอื่น ๆ: ${otherAttachment.originalName}` : null,
          ...(checklistUploads.attachments.length > 0 && {
            attachments: {
              create: checklistUploads.attachments.map((attachment) => ({
                kind: attachment.kind,
                filePath: attachment.path,
                originalName: attachment.originalName,
                mimeType: attachment.mimeType,
                sizeBytes: attachment.sizeBytes,
              })),
            },
          }),
        },
        select: { id: true },
      })
      await auditAnonymous("create", "applicant", created.id, {
        source: "public-application",
        documentCheckId: documentCheck.id,
      }, tx)
      await auditAnonymous("create", "document_check", documentCheck.id, {
        source: "public-application",
        applicantId: created.id,
      }, tx)
      return created.id
    })
  } catch (error) {
    await Promise.all([
      ...uploaded.documents.savedPaths,
      ...checklistUploads.attachments.map((attachment) => attachment.path),
    ].map((filePath) => deleteUpload(filePath)))
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: publicDuplicateNationalIdError,
        fieldErrors: { nationalId: [publicDuplicateNationalIdError] },
      }
    }
    throw error
  }

  revalidatePath("/applicants")
  revalidatePath("/document-checks")
  return { ok: true, message: "ส่งใบสมัครเรียบร้อยแล้ว ขอบคุณที่สนใจร่วมงานกับเรา" }
}

export async function extractApplicantFields(
  formData: FormData,
): Promise<ActionResult<ApplicantOcrResult>> {
  const access = await requireRole(APPLICANT_EDITORS)
  if (!access.ok) return access

  const idCardValue = formData.get("idCardDocument")
  const resumeValue = formData.get("resumeDocument")
  if (idCardValue !== null && idCardValue !== "" && !(idCardValue instanceof File)) {
    return { ok: false, error: "ไฟล์บัตรประชาชนไม่ถูกต้อง" }
  }
  if (resumeValue !== null && resumeValue !== "" && !(resumeValue instanceof File)) {
    return { ok: false, error: "ไฟล์เรซูเม่ไม่ถูกต้อง" }
  }

  const idCard = idCardValue instanceof File ? idCardValue : null
  const resume = resumeValue instanceof File ? resumeValue : null
  if (!idCard && !resume) return { ok: false, error: "กรุณาแนบไฟล์บัตรประชาชนหรือเรซูเม่ก่อนอ่านข้อมูล" }

  await audit(access.user, "view", "applicant", undefined, {
    operation: "document-ocr",
    hasIdCard: Boolean(idCard),
    hasResume: Boolean(resume),
  })

  try {
    const documents: { file: File; label: string; isIdCard?: boolean; kind?: AttachmentKind }[] = []
    if (idCard) documents.push({ file: idCard, label: "บัตรประชาชน", isIdCard: true, kind: "ID_CARD" })
    if (resume) documents.push({ file: resume, label: "เรซูเม่" })
    const extraction = await extractApplicantOcrResult({ documents })
    return { ok: true, data: extraction }
  } catch (error) {
    if (error instanceof ApplicantOcrError) return { ok: false, error: error.message }
    throw error
  }
}

type SavedApplicantDocuments = {
  applicantPhotoFilePath?: string
  idCardFilePath?: string
  resumeFilePath?: string
  removeApplicantPhoto: boolean
  removeIdCard: boolean
  removeResume: boolean
  savedPaths: string[]
}

type SavedPublicChecklistAttachment = {
  kind: AttachmentKind
  path: string
  originalName: string
  mimeType: string
  sizeBytes: number
}

async function savePublicChecklistAttachments(
  formData: FormData,
): Promise<{ ok: true; attachments: SavedPublicChecklistAttachment[] } | { ok: false; error: string }> {
  const attachments: SavedPublicChecklistAttachment[] = []

  for (const slot of ATTACHMENT_SLOTS) {
    const value = formData.get(`attachment:${slot.kind}`)
    if (value === null || value === "") continue
    if (!(value instanceof File)) {
      await Promise.all(attachments.map((attachment) => deleteUpload(attachment.path)))
      return { ok: false, error: `ไฟล์${slot.label}ไม่ถูกต้อง` }
    }

    const saved = await saveAttachment(value, "public-applications", slot.allowPdf)
    if (!saved.ok) {
      await Promise.all(attachments.map((attachment) => deleteUpload(attachment.path)))
      return { ok: false, error: `${slot.label}: ${saved.error}` }
    }

    attachments.push({
      kind: slot.kind,
      path: saved.path,
      originalName: value.name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200) || "file",
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
    })
  }

  return { ok: true, attachments }
}

async function saveApplicantDocuments(formData?: FormData, useChecklistFallback = false): Promise<
  | { ok: true; documents: SavedApplicantDocuments }
  | { ok: false; error: string }
> {
  const documents: SavedApplicantDocuments = {
    removeApplicantPhoto: formData?.get("removeApplicantPhoto") === "1",
    removeIdCard: formData?.get("removeIdCard") === "1",
    removeResume: formData?.get("removeResume") === "1",
    savedPaths: [],
  }

  for (const item of [
    {
      key: "applicantPhoto",
      fallbackKey: "attachment:PHOTO",
      label: "รูปถ่ายผู้สมัคร",
      pathKey: "applicantPhotoFilePath",
      save: saveImage,
    },
    {
      key: "idCardDocument",
      fallbackKey: "attachment:ID_CARD",
      label: "สำเนาบัตรประชาชน",
      pathKey: "idCardFilePath",
      save: saveApplicantDocument,
    },
    {
      key: "resumeDocument",
      fallbackKey: undefined,
      label: "เรซูเม่",
      pathKey: "resumeFilePath",
      save: saveApplicantDocument,
    },
  ] as const) {
    const value = formData?.get(item.key)
    const fileValue =
      useChecklistFallback &&
      (value === null || value === undefined || value === "") &&
      item.fallbackKey
        ? formData?.get(item.fallbackKey)
        : value
    if (fileValue === null || fileValue === undefined || fileValue === "") continue
    if (!(fileValue instanceof File)) {
      await Promise.all(documents.savedPaths.map((filePath) => deleteUpload(filePath)))
      return { ok: false, error: `ไฟล์${item.label}ไม่ถูกต้อง` }
    }

    const saved = await item.save(fileValue, "applicants")
    if (!saved.ok) {
      await Promise.all(documents.savedPaths.map((filePath) => deleteUpload(filePath)))
      return { ok: false, error: `${item.label}: ${saved.error}` }
    }

    documents[item.pathKey] = saved.path
    documents.savedPaths.push(saved.path)
  }

  return { ok: true, documents }
}

export async function updateApplicant(
  id: number,
  input: ApplicantInput,
  mode: SaveMode = "submit",
  formData?: FormData,
): Promise<ActionResult> {
  const access = await requireRole(APPLICANT_EDITORS)
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสใบสมัครไม่ถูกต้อง" }

  const existing = await db.applicant.findUnique({
    where: { id },
    select: { isDraft: true, applicantPhotoFilePath: true, idCardFilePath: true, resumeFilePath: true },
  })
  if (!existing) return { ok: false, error: "ไม่พบใบสมัครนี้ อาจถูกลบไปแล้ว" }

  // ใบที่บันทึกใบสมัครแล้ว ต้องตรวจครบทุกครั้ง (บันทึกเป็นร่างไม่ได้)
  const saveMode = existing.isDraft ? parseMode(mode) : "submit"
  const parsed = schemaFor(saveMode).safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const duplicateId = await findDuplicateNationalId(parsed.data.nationalId, id)
  if (duplicateId) return duplicateNationalIdError(duplicateId)

  const uploaded = await saveApplicantDocuments(formData)
  if (!uploaded.ok) return uploaded

  const data = {
    ...toApplicantData(parsed.data),
    isDraft: saveMode === "draft",
    applicantPhotoFilePath:
      uploaded.documents.applicantPhotoFilePath ??
      (uploaded.documents.removeApplicantPhoto ? null : existing.applicantPhotoFilePath),
    idCardFilePath: uploaded.documents.idCardFilePath ?? (uploaded.documents.removeIdCard ? null : existing.idCardFilePath),
    resumeFilePath: uploaded.documents.resumeFilePath ?? (uploaded.documents.removeResume ? null : existing.resumeFilePath),
  }

  let updatedCount: number
  try {
    updatedCount = await db.$transaction(async (tx) => {
      const updated = await tx.applicant.updateMany({ where: { id }, data })
      if (updated.count > 0) await audit(user, "update", "applicant", id, { mode: saveMode }, tx)
      return updated.count
    })
  } catch (error) {
    await Promise.all(uploaded.documents.savedPaths.map((filePath) => deleteUpload(filePath)))
    if (isUniqueViolation(error)) return duplicateNationalIdError()
    throw error
  }
  if (updatedCount === 0) {
    await Promise.all(uploaded.documents.savedPaths.map((filePath) => deleteUpload(filePath)))
    return { ok: false, error: "ไม่พบใบสมัครนี้ อาจถูกลบไปแล้ว" }
  }

  const oldPaths = [
    (uploaded.documents.applicantPhotoFilePath || uploaded.documents.removeApplicantPhoto) && existing.applicantPhotoFilePath,
    (uploaded.documents.idCardFilePath || uploaded.documents.removeIdCard) && existing.idCardFilePath,
    (uploaded.documents.resumeFilePath || uploaded.documents.removeResume) && existing.resumeFilePath,
  ].filter((filePath): filePath is string => Boolean(filePath))
  await Promise.all(oldPaths.map((filePath) => deleteUpload(filePath)))

  revalidatePath("/applicants")
  return { ok: true, message: saveMode === "draft" ? "บันทึกร่างแล้ว" : "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteApplicant(id: number): Promise<ActionResult> {
  const access = await requireRole(APPLICANT_EDITORS)
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสใบสมัครไม่ถูกต้อง" }

  // ตรวจเอกสารแล้ว = มีประวัติต่อเนื่อง (สัมภาษณ์ สัญญา ฯลฯ) ห้ามลบ
  // ในฐานข้อมูลตั้ง onDelete: Cascade ไว้ จึงใส่เงื่อนไข "ไม่มีการตรวจเอกสาร" ไว้ในคำสั่งลบเลย
  // (คำสั่งเดียว ไม่มีช่องว่างให้มีคนบันทึกตรวจเอกสารแทรกระหว่างเช็คกับลบ)
  const deleted = await db.$transaction(async (tx) => {
    const existing = await tx.applicant.findUnique({
      where: { id },
      select: { applicantPhotoFilePath: true, idCardFilePath: true, resumeFilePath: true },
    })
    if (!existing) return { count: 0, filePaths: [] as string[] }

    const result = await tx.applicant.deleteMany({ where: { id, documentChecks: { none: {} } } })
    if (result.count > 0) {
      await audit(user, "delete", "applicant", id, undefined, tx)
    }
    return {
      count: result.count,
      filePaths: [existing.applicantPhotoFilePath, existing.idCardFilePath, existing.resumeFilePath].filter((filePath): filePath is string =>
        Boolean(filePath),
      ),
    }
  })

  if (deleted.count === 0) {
    const checkCount = await db.documentCheck.count({ where: { applicantId: id } })
    if (checkCount > 0) {
      return {
        ok: false,
        error: `ลบไม่ได้ เพราะใบสมัครนี้ผ่านการตรวจเอกสารแล้ว ${checkCount} ครั้ง ต้องลบรายการตรวจเอกสารก่อน`,
      }
    }
    return { ok: false, error: "ไม่พบใบสมัครนี้ อาจถูกลบไปแล้ว" }
  }

  await Promise.all(deleted.filePaths.map((filePath) => deleteUpload(filePath)))
  revalidatePath("/applicants")
  return { ok: true, message: "ลบใบสมัครเรียบร้อย" }
}
