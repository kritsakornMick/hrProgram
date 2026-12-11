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
import {
  PUBLIC_DAILY_CAP_ERROR,
  PUBLIC_OCR_PER_DAY,
  PUBLIC_SUBMISSIONS_PER_DAY,
  publicDailyCaps,
} from "@/lib/public-daily-cap"
import { takeRateLimit } from "@/lib/public-rate-limit"
import { checkSubmissionFileSize } from "@/lib/upload-rules"
import { normalizePublicClientAddress } from "@/lib/public-client-address"
import { isValidInt4Id } from "@/lib/validators"
import { duplicateNationalIdMessage, type DuplicateApplicant } from "./duplicate-national-id"
import { toApplicantData } from "./mapping"
import type { ApplicantOcrResult } from "./ocr-parser"
import { APPLICANT_EDITORS } from "./permissions"
import { SAVE_MODES, schemaFor, type ApplicantInput, type SaveMode } from "./schema"
import { ATTACHMENT_SLOTS } from "../document-checks/attachments"
import { CAR_LICENSE_TYPES } from "../document-checks/schema"

const modeSchema = z.enum(SAVE_MODES)
const PUBLIC_SUBMISSION_LIMIT = { count: 20, windowMs: 60 * 60 * 1000 }
const PUBLIC_OCR_LIMIT = { count: 10, windowMs: 10 * 60 * 1000 }
const HONEYPOT_FIELD = "website"
const DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

function isDocxFile(file: File) {
  return /\.docx$/i.test(file.name) || file.type === DOCX_MIME_TYPE
}

function parseMode(mode: unknown): SaveMode {
  const parsed = modeSchema.safeParse(mode)
  return parsed.success ? parsed.data : "submit"
}

function duplicateNationalIdError(other?: DuplicateApplicant): ActionResult<never> {
  const message = duplicateNationalIdMessage(other)
  return { ok: false, error: message, fieldErrors: { nationalId: [message] } }
}

async function findDuplicateNationalId(nationalId: string, excludeId?: number): Promise<DuplicateApplicant | undefined> {
  if (!nationalId) return undefined
  const other = await db.applicant.findFirst({
    where: { nationalId, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    select: { id: true, isDraft: true },
  })
  return other ?? undefined
}

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
}

async function getPublicClientKey(action: "submit" | "ocr") {
  const requestHeaders = await headers()
  const forwardedFor = requestHeaders.get("x-forwarded-for")
  const clientAddress = normalizePublicClientAddress(forwardedFor?.split(",")[0]?.trim())
  return `public-applicant:${action}:${clientAddress}`
}

function hasFilledHoneypot(formData: FormData) {
  const value = formData.get(HONEYPOT_FIELD)
  return value !== null && (typeof value !== "string" || value.trim() !== "")
}

/**
 * นับงานสาธารณะเข้าเพดานรวมต่อวัน (ดู src/lib/public-daily-cap.ts) เต็มแล้วคืนข้อความผิดพลาด
 * บันทึก audit เฉพาะครั้งแรกที่ถึงเพดานของวัน เพื่อให้ HR รู้โดยไม่ต้องบันทึกทุกคำขอ
 */
async function takePublicDailyCap(kind: "submit" | "ocr"): Promise<ActionResult<never> | null> {
  const result = publicDailyCaps[kind].take()
  if (result.allowed) return null
  if (result.firstRejectionToday) {
    await auditAnonymous("limit_reached", "public_application", undefined, {
      operation: kind === "submit" ? "public-submission" : "public-document-ocr",
      dailyLimit: kind === "submit" ? PUBLIC_SUBMISSIONS_PER_DAY : PUBLIC_OCR_PER_DAY,
    })
  }
  return { ok: false, error: PUBLIC_DAILY_CAP_ERROR }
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

  const sizeError = checkSubmissionFileSize(formData)
  if (sizeError) return { ok: false, error: sizeError }

  const documents: { file: File; label: string; isIdCard: boolean; allowPdf: boolean; kind: AttachmentKind }[] = []
  const documentKinds: AttachmentKind[] = []
  for (const slot of ATTACHMENT_SLOTS) {
    const value = formData.get(`attachment:${slot.kind}`)
    if (value === null || value === "") continue
    if (!(value instanceof File)) return { ok: false, error: `ไฟล์${slot.label}ไม่ถูกต้อง` }
    if (isDocxFile(value)) {
      return { ok: false, error: `ไฟล์${slot.label}: ไม่อนุญาตให้อัปโหลดไฟล์ DOCX กรุณาใช้ไฟล์ PDF หรือรูปภาพ` }
    }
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

  const dailyCapError = await takePublicDailyCap("ocr")
  if (dailyCapError) return dailyCapError

  await auditAnonymous("view", "applicant", undefined, {
    operation: "public-document-ocr",
    documentKinds,
  })

  try {
    const extraction = await extractApplicantOcrResult({ documents }, "public")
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

  const sizeError = checkSubmissionFileSize(formData)
  if (sizeError) return { ok: false, error: sizeError }

  const parsed = schemaFor("submit", true).safeParse(input)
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

  // นับหลังตรวจข้อมูลผ่าน (ใบที่กรอกผิดไม่กินโควตา) และก่อนบันทึกไฟล์ลงดิสก์
  const dailyCapError = await takePublicDailyCap("submit")
  if (dailyCapError) return dailyCapError

  const checklistUploads = await savePublicChecklistAttachments(formData, "public-applications")
  if (!checklistUploads.ok) return checklistUploads
  const uploaded = await saveApplicantDocuments(formData, true)
  if (!uploaded.ok) {
    await Promise.all(checklistUploads.attachments.map((attachment) => deleteUpload(attachment.path)))
    return uploaded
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

      let documentCheckId: number | undefined
      if (checklistUploads.attachments.length > 0) {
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
            attachments: {
              create: checklistUploads.attachments.map((attachment) => ({
                kind: attachment.kind,
                filePath: attachment.path,
                originalName: attachment.originalName,
                mimeType: attachment.mimeType,
                sizeBytes: attachment.sizeBytes,
              })),
            },
          },
          select: { id: true },
        })
        documentCheckId = documentCheck.id
        await auditAnonymous("create", "document_check", documentCheck.id, {
          source: "public-application",
          applicantId: created.id,
        }, tx)
      }

      await auditAnonymous("create", "applicant", created.id, {
        source: "public-application",
        ...(documentCheckId ? { documentCheckId } : {}),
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
  const access = await requireRole(APPLICANT_EDITORS, "/applicants")
  if (!access.ok) return access

  const sizeError = checkSubmissionFileSize(formData)
  if (sizeError) return { ok: false, error: sizeError }

  const documents: { file: File; label: string; isIdCard?: boolean; allowPdf?: boolean; kind?: AttachmentKind }[] = []
  const documentKinds: AttachmentKind[] = []

  for (const slot of ATTACHMENT_SLOTS) {
    const value = formData.get(`attachment:${slot.kind}`)
    if (value === null || value === "") continue
    if (!(value instanceof File)) return { ok: false, error: `ไฟล์${slot.label}ไม่ถูกต้อง` }
    if (isDocxFile(value)) {
      return { ok: false, error: `ไฟล์${slot.label}: ไม่อนุญาตให้อัปโหลดไฟล์ DOCX กรุณาใช้ไฟล์ PDF หรือรูปภาพ` }
    }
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

  await audit(access.user, "view", "applicant", undefined, {
    operation: "document-ocr",
    documentKinds,
  })

  try {
    const extraction = await extractApplicantOcrResult({ documents }, "staff")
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
  formData: FormData | undefined,
  folder: "public-applications" | "document-checks" = "public-applications",
): Promise<{ ok: true; attachments: SavedPublicChecklistAttachment[] } | { ok: false; error: string }> {
  const attachments: SavedPublicChecklistAttachment[] = []
  if (!formData) return { ok: true, attachments }

  for (const slot of ATTACHMENT_SLOTS) {
    const value = formData.get(`attachment:${slot.kind}`)
    if (value === null || value === "") continue
    if (!(value instanceof File)) {
      await Promise.all(attachments.map((attachment) => deleteUpload(attachment.path)))
      return { ok: false, error: `ไฟล์${slot.label}ไม่ถูกต้อง` }
    }
    if (isDocxFile(value)) {
      await Promise.all(attachments.map((attachment) => deleteUpload(attachment.path)))
      return { ok: false, error: `${slot.label}: ไม่อนุญาตให้อัปโหลดไฟล์ DOCX กรุณาใช้ไฟล์ PDF หรือรูปภาพ` }
    }

    const saved = await saveAttachment(value, folder, slot.allowPdf, { allowDocx: false })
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
    removeApplicantPhoto: formData?.get("removeApplicantPhoto") === "1" || formData?.get("removeAttachment:PHOTO") === "1",
    removeIdCard: formData?.get("removeIdCard") === "1" || formData?.get("removeAttachment:ID_CARD") === "1",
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
      save: (file: File, folder: string) => saveApplicantDocument(file, folder, { allowDocx: false }),
    },
    {
      key: "resumeDocument",
      fallbackKey: undefined,
      label: "เรซูเม่",
      pathKey: "resumeFilePath",
      save: (file: File, folder: string) => saveApplicantDocument(file, folder, { allowDocx: false }),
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
    if (isDocxFile(fileValue)) {
      await Promise.all(documents.savedPaths.map((filePath) => deleteUpload(filePath)))
      return { ok: false, error: `${item.label}: ไม่อนุญาตให้อัปโหลดไฟล์ DOCX กรุณาใช้ไฟล์ PDF หรือรูปภาพ` }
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

export async function createApplicant(
  input: ApplicantInput,
  mode: SaveMode = "submit",
  formData?: FormData,
): Promise<ActionResult<{ id: number }>> {
  const access = await requireRole(APPLICANT_EDITORS, "/applicants")
  if (!access.ok) return access
  const user = access.user

  const sizeError = checkSubmissionFileSize(formData)
  if (sizeError) return { ok: false, error: sizeError }

  const saveMode = parseMode(mode)
  const parsed = schemaFor(saveMode).safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const duplicateId = await findDuplicateNationalId(parsed.data.nationalId)
  if (duplicateId) return duplicateNationalIdError(duplicateId)

  const documentCheckCarLicenseTypeValue = formData?.get("documentCheckCarLicenseType")
  const documentCheckCarLicenseType =
    typeof documentCheckCarLicenseTypeValue === "string" ? documentCheckCarLicenseTypeValue.trim() : ""

  const checklistUploads = await savePublicChecklistAttachments(formData, "document-checks")
  if (!checklistUploads.ok) return checklistUploads
  const uploaded = await saveApplicantDocuments(formData, true)
  if (!uploaded.ok) {
    await Promise.all(checklistUploads.attachments.map((attachment) => deleteUpload(attachment.path)))
    return uploaded
  }

  let createdId: number
  try {
    const otherAttachment = checklistUploads.attachments.find((attachment) => attachment.kind === "OTHER")
    createdId = await db.$transaction(async (tx) => {
      const created = await tx.applicant.create({
        data: {
          ...toApplicantData(parsed.data),
          isDraft: saveMode === "draft",
          applicantPhotoFilePath: uploaded.documents.applicantPhotoFilePath ?? null,
          idCardFilePath: uploaded.documents.idCardFilePath ?? null,
          resumeFilePath: uploaded.documents.resumeFilePath ?? null,
        },
        select: { id: true },
      })

      if (checklistUploads.attachments.length > 0) {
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
              ? documentCheckCarLicenseType || null
              : null,
            hasMotorcycleLicense: checklistUploads.attachments.some(
              (attachment) => attachment.kind === "MOTORCYCLE_LICENSE",
            ),
            hasDisabilityCard: checklistUploads.attachments.some((attachment) => attachment.kind === "DISABILITY_CARD"),
            hasMilitaryDoc: checklistUploads.attachments.some((attachment) => attachment.kind === "MILITARY_DOC"),
            hasOther: checklistUploads.attachments.some((attachment) => attachment.kind === "OTHER"),
            comment: otherAttachment ? `เอกสารอื่น ๆ: ${otherAttachment.originalName}` : null,
            attachments: {
              create: checklistUploads.attachments.map((attachment) => ({
                kind: attachment.kind,
                filePath: attachment.path,
                originalName: attachment.originalName,
                mimeType: attachment.mimeType,
                sizeBytes: attachment.sizeBytes,
              })),
            },
          },
          select: { id: true },
        })
        await audit(user, "create", "document_check", documentCheck.id, {
          source: "admin-applicant-form",
          applicantId: created.id,
        }, tx)
      }

      await audit(user, "create", "applicant", created.id, { mode: saveMode }, tx)
      return created.id
    })
  } catch (error) {
    await Promise.all([
      ...uploaded.documents.savedPaths,
      ...checklistUploads.attachments.map((attachment) => attachment.path),
    ].map((filePath) => deleteUpload(filePath)))
    if (isUniqueViolation(error)) return duplicateNationalIdError()
    throw error
  }

  revalidatePath("/applicants")
  revalidatePath("/document-checks")
  return {
    ok: true,
    data: { id: createdId },
    message: saveMode === "draft" ? "บันทึกร่างใบสมัครแล้ว" : "เพิ่มใบสมัครงานเรียบร้อย",
  }
}

export async function updateApplicant(
  id: number,
  input: ApplicantInput,
  mode: SaveMode = "submit",
  formData?: FormData,
): Promise<ActionResult> {
  const access = await requireRole(APPLICANT_EDITORS, "/applicants")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสใบสมัครไม่ถูกต้อง" }

  const sizeError = checkSubmissionFileSize(formData)
  if (sizeError) return { ok: false, error: sizeError }

  const existing = await db.applicant.findUnique({
    where: { id },
    select: {
      isDraft: true,
      applicantPhotoFilePath: true,
      idCardFilePath: true,
      resumeFilePath: true,
      currentAddress: true,
      addressNo: true,
      moo: true,
      road: true,
      subdistrict: true,
      district: true,
      province: true,
    },
  })
  if (!existing) return { ok: false, error: "ไม่พบใบสมัครนี้ อาจถูกลบไปแล้ว" }

  const saveMode = existing.isDraft ? parseMode(mode) : "submit"
  const parsed = schemaFor(saveMode).safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }

  const duplicateId = await findDuplicateNationalId(parsed.data.nationalId, id)
  if (duplicateId) return duplicateNationalIdError(duplicateId)

  const documentCheckCarLicenseTypeValue = formData?.get("documentCheckCarLicenseType")
  const documentCheckCarLicenseType =
    typeof documentCheckCarLicenseTypeValue === "string" ? documentCheckCarLicenseTypeValue.trim() : ""

  const checklistUploads = await savePublicChecklistAttachments(formData, "document-checks")
  if (!checklistUploads.ok) return checklistUploads
  const uploaded = await saveApplicantDocuments(formData, true)
  if (!uploaded.ok) {
    await Promise.all(checklistUploads.attachments.map((attachment) => deleteUpload(attachment.path)))
    return uploaded
  }

  const removedKinds = ATTACHMENT_SLOTS.filter((slot) => formData?.get(`removeAttachment:${slot.kind}`) === "1").map(
    (slot) => slot.kind,
  )

  const data = {
    ...toApplicantData(parsed.data, existing),
    isDraft: saveMode === "draft",
    applicantPhotoFilePath:
      uploaded.documents.applicantPhotoFilePath ??
      (uploaded.documents.removeApplicantPhoto ? null : existing.applicantPhotoFilePath),
    idCardFilePath: uploaded.documents.idCardFilePath ?? (uploaded.documents.removeIdCard ? null : existing.idCardFilePath),
    resumeFilePath: uploaded.documents.resumeFilePath ?? (uploaded.documents.removeResume ? null : existing.resumeFilePath),
  }

  const obsoleteAttachmentPaths: string[] = []
  let updatedCount: number
  try {
    updatedCount = await db.$transaction(async (tx) => {
      const updated = await tx.applicant.updateMany({ where: { id }, data })
      if (updated.count === 0) return 0

      let latestCheck = await tx.documentCheck.findFirst({
        where: { applicantId: id },
        orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
        include: { attachments: true },
      })

      let createdDocumentCheck = false
      if (!latestCheck && checklistUploads.attachments.length > 0) {
        latestCheck = await tx.documentCheck.create({
          data: { applicantId: id },
          include: { attachments: true },
        })
        createdDocumentCheck = true
      }

      if (latestCheck && (checklistUploads.attachments.length > 0 || removedKinds.length > 0)) {
        const replacedKinds = new Set([
          ...removedKinds,
          ...checklistUploads.attachments.map((attachment) => attachment.kind),
        ])
        for (const att of latestCheck.attachments) {
          if (replacedKinds.has(att.kind)) {
            obsoleteAttachmentPaths.push(att.filePath)
            await tx.documentAttachment.delete({ where: { id: att.id } })
          }
        }
        if (checklistUploads.attachments.length > 0) {
          await tx.documentAttachment.createMany({
            data: checklistUploads.attachments.map((attachment) => ({
              documentCheckId: latestCheck.id,
              kind: attachment.kind,
              filePath: attachment.path,
              originalName: attachment.originalName,
              mimeType: attachment.mimeType,
              sizeBytes: attachment.sizeBytes,
            })),
          })
        }

        const currentAttachments = await tx.documentAttachment.findMany({
          where: { documentCheckId: latestCheck.id },
          select: { kind: true },
        })
        const activeKinds = new Set(currentAttachments.map((a) => a.kind))
        const hasCarLicense = activeKinds.has("CAR_LICENSE") || (!removedKinds.includes("CAR_LICENSE") && latestCheck.hasCarLicense)
        await tx.documentCheck.update({
          where: { id: latestCheck.id },
          data: {
            hasPhoto: activeKinds.has("PHOTO") || (!removedKinds.includes("PHOTO") && latestCheck.hasPhoto),
            hasIdCard: activeKinds.has("ID_CARD") || (!removedKinds.includes("ID_CARD") && latestCheck.hasIdCard),
            hasHouseRegistration:
              activeKinds.has("HOUSE_REGISTRATION") ||
              (!removedKinds.includes("HOUSE_REGISTRATION") && latestCheck.hasHouseRegistration),
            hasEducationCert:
              activeKinds.has("EDUCATION_CERT") ||
              (!removedKinds.includes("EDUCATION_CERT") && latestCheck.hasEducationCert),
            hasCarLicense,
            carLicenseType: hasCarLicense ? documentCheckCarLicenseType || latestCheck.carLicenseType : null,
            hasMotorcycleLicense:
              activeKinds.has("MOTORCYCLE_LICENSE") ||
              (!removedKinds.includes("MOTORCYCLE_LICENSE") && latestCheck.hasMotorcycleLicense),
            hasDisabilityCard:
              activeKinds.has("DISABILITY_CARD") ||
              (!removedKinds.includes("DISABILITY_CARD") && latestCheck.hasDisabilityCard),
            hasMilitaryDoc:
              activeKinds.has("MILITARY_DOC") || (!removedKinds.includes("MILITARY_DOC") && latestCheck.hasMilitaryDoc),
            hasOther: activeKinds.has("OTHER") || (!removedKinds.includes("OTHER") && latestCheck.hasOther),
          },
        })

        await audit(
          user,
          createdDocumentCheck ? "create" : "update",
          "document_check",
          latestCheck.id,
          {
            source: "applicant-form",
            applicantId: id,
            added: checklistUploads.attachments.map((a) => a.kind),
            removed: removedKinds,
          },
          tx,
        )
      }

      await audit(user, "update", "applicant", id, { mode: saveMode }, tx)
      return updated.count
    })
  } catch (error) {
    await Promise.all([
      ...uploaded.documents.savedPaths,
      ...checklistUploads.attachments.map((attachment) => attachment.path),
    ].map((filePath) => deleteUpload(filePath)))
    if (isUniqueViolation(error)) return duplicateNationalIdError()
    throw error
  }
  if (updatedCount === 0) {
    await Promise.all([
      ...uploaded.documents.savedPaths,
      ...checklistUploads.attachments.map((attachment) => attachment.path),
    ].map((filePath) => deleteUpload(filePath)))
    return { ok: false, error: "ไม่พบใบสมัครนี้ อาจถูกลบไปแล้ว" }
  }

  const oldPaths = [
    (uploaded.documents.applicantPhotoFilePath || uploaded.documents.removeApplicantPhoto) && existing.applicantPhotoFilePath,
    (uploaded.documents.idCardFilePath || uploaded.documents.removeIdCard) && existing.idCardFilePath,
    (uploaded.documents.resumeFilePath || uploaded.documents.removeResume) && existing.resumeFilePath,
    ...obsoleteAttachmentPaths,
  ].filter((filePath): filePath is string => Boolean(filePath))
  await Promise.all(oldPaths.map((filePath) => deleteUpload(filePath)))

  revalidatePath("/applicants")
  revalidatePath("/document-checks")
  return { ok: true, message: saveMode === "draft" ? "บันทึกร่างแล้ว" : "บันทึกการแก้ไขเรียบร้อย" }
}

export async function deleteApplicant(id: number): Promise<ActionResult> {
  const access = await requireRole(APPLICANT_EDITORS, "/applicants")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(id)) return { ok: false, error: "รหัสใบสมัครไม่ถูกต้อง" }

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