"use client"

import { FileText, LoaderCircle, Upload } from "lucide-react"
import { useRef, useState, type RefObject } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { runAction } from "@/lib/run-action"
import { checkSubmissionFileSize, MAX_SUBMISSION_LABEL, UPLOAD_REQUEST_ERROR } from "@/lib/upload-rules"
import { cn } from "@/lib/utils"
import { AttachmentField, NO_CHANGE, type AttachmentChange } from "../document-checks/attachment-field"
import { ATTACHMENT_SLOTS, type ExistingAttachment } from "../document-checks/attachments"
import { CAR_LICENSE_TYPES } from "../document-checks/schema"
import { extractApplicantFields, extractPublicApplicantFields } from "./actions"
import type { ApplicantOcrFields } from "./ocr-parser"

function hasRecognizedFields(fields: ApplicantOcrFields): boolean {
  for (const key of Object.keys(fields) as (keyof ApplicantOcrFields)[]) {
    const value = fields[key]
    if ((typeof value === "string" && value.trim()) || value === true) return true
  }
  return false
}

export type ApplicantDocumentChanges = {
  applicantPhoto: File | null
  idCard: File | null
  resume: File | null
  removeApplicantPhoto: boolean
  removeIdCard: boolean
  removeResume: boolean
  publicAttachments: Partial<Record<AttachmentKind, File>>
  removedAttachments: Partial<Record<AttachmentKind, boolean>>
}

export const EMPTY_APPLICANT_DOCUMENT_CHANGES: ApplicantDocumentChanges = {
  applicantPhoto: null,
  idCard: null,
  resume: null,
  removeApplicantPhoto: false,
  removeIdCard: false,
  removeResume: false,
  publicAttachments: {},
  removedAttachments: {},
}

/** มีไฟล์ที่เลือกหรือสั่งลบไว้แต่ยังไม่บันทึก */
export function hasSelectedFiles(changes: ApplicantDocumentChanges) {
  return Object.values(changes).some((value) =>
    value !== null && typeof value === "object" && !(value instanceof File)
      ? Object.values(value).some(Boolean)
      : Boolean(value),
  )
}

/** ในกล่องแนบไฟล์มีการเลือก/ลบไฟล์ของช่องนี้ต่างจากที่ยืนยันไว้ครั้งก่อนหรือไม่ */
function isSlotChanged(before: AttachmentChange = NO_CHANGE, after: AttachmentChange = NO_CHANGE) {
  return before.file !== after.file || before.removed !== after.removed
}

type Props = {
  changes: ApplicantDocumentChanges
  existingAttachments?: Partial<Record<AttachmentKind, ExistingAttachment>>
  onChange: (changes: ApplicantDocumentChanges) => void
  onApplyFields: (fields: ApplicantOcrFields) => number
  onReadingChange: (reading: boolean) => void
  publicMode?: boolean
  honeypotRef?: RefObject<HTMLInputElement | null>
  documentCheckCarLicenseType: string
  onDocumentCheckCarLicenseTypeChange: (value: string) => void
  disabled?: boolean
}

export function ApplicantDocumentUploads({
  changes,
  existingAttachments = {},
  onChange,
  onApplyFields,
  onReadingChange,
  publicMode = false,
  honeypotRef,
  documentCheckCarLicenseType,
  onDocumentCheckCarLicenseTypeChange,
  disabled = false,
}: Props) {
  const [open, setOpen] = useState(false)
  const [reading, setReading] = useState(false)
  const [attachmentChanges, setAttachmentChanges] = useState<
    Partial<Record<AttachmentKind, AttachmentChange>>
  >({})
  const [draftAttachmentChanges, setDraftAttachmentChanges] = useState<
    Partial<Record<AttachmentKind, AttachmentChange>>
  >({})
  const [draftCarLicenseType, setDraftCarLicenseType] = useState(documentCheckCarLicenseType)
  /** ไฟล์ที่อ่าน OCR สำเร็จแล้ว (ไม่ส่งไปอ่านซ้ำ) */
  const readFilesRef = useRef(new WeakSet<File>())

  const attachedCount = ATTACHMENT_SLOTS.filter((slot) => {
    if (changes.publicAttachments[slot.kind]) return true
    if (changes.removedAttachments[slot.kind]) return false
    return Boolean(existingAttachments[slot.kind])
  }).length

  function openDialog() {
    setDraftAttachmentChanges(attachmentChanges)
    setDraftCarLicenseType(documentCheckCarLicenseType)
    setOpen(true)
  }

  async function readAndApplyFiles(filesByKind: Partial<Record<AttachmentKind, File>>) {
    const hasFiles = ATTACHMENT_SLOTS.some((slot) => Boolean(filesByKind[slot.kind]))
    if (!hasFiles) return

    const formData = new FormData()
    for (const slot of ATTACHMENT_SLOTS) {
      const file = filesByKind[slot.kind]
      if (file) formData.set(`attachment:${slot.kind}`, file)
    }
    if (publicMode) {
      formData.set("website", honeypotRef?.current?.value ?? "")
    }

    const sizeError = checkSubmissionFileSize(formData)
    if (sizeError) {
      toast.error(sizeError)
      return
    }

    setReading(true)
    onReadingChange(true)
    try {
      const result = await runAction(
        () => (publicMode ? extractPublicApplicantFields(formData) : extractApplicantFields(formData)),
        UPLOAD_REQUEST_ERROR,
      )
      if (!result.ok) {
        toast.error(result.error)
        return
      }

      const extraction = result.data
      if (!extraction) {
        toast.error("ไม่พบผลการอ่านข้อความจากไฟล์")
        return
      }
      for (const file of Object.values(filesByKind)) {
        if (file) readFilesRef.current.add(file)
      }

      const idCardText = extraction.documents.find((document) => document.label === "บัตรประชาชน")?.text
      const idCardThaiTextDetected = Boolean(idCardText && /[ก-๙]{2}/u.test(idCardText))
      if (idCardText && !idCardThaiTextDetected) {
        toast.warning("ระบบอ่านข้อความภาษาไทยจากบัตรไม่ชัด โปรดตรวจสอบข้อมูลทุกช่องก่อนบันทึก")
      }

      if (hasRecognizedFields(extraction.fields)) {
        const filled = onApplyFields(extraction.fields)
        if (filled > 0) {
          toast.success(`อ่านเอกสารและนำข้อมูลไปกรอก ${filled} ช่องแล้ว`)
        } else {
          toast.info("อ่านเอกสารเสร็จแล้ว แต่ไม่มีช่องว่างให้นำข้อมูลไปกรอก ระบบไม่แทนที่ข้อมูลที่กรอกไว้แล้ว")
        }
      } else {
        toast.info("อ่านเอกสารเสร็จแล้ว แต่ไม่พบข้อมูลที่จับคู่กับช่องในฟอร์มได้")
      }
    } finally {
      setReading(false)
      onReadingChange(false)
    }
  }

  function confirmChanges() {
    const publicAttachments: Partial<Record<AttachmentKind, File>> = {}
    const removedAttachments: Partial<Record<AttachmentKind, boolean>> = {}
    for (const [kind, change] of Object.entries(draftAttachmentChanges) as [AttachmentKind, AttachmentChange][]) {
      if (change.file) publicAttachments[kind] = change.file
      if (change.removed) removedAttachments[kind] = true
    }
    // ช่องรูปถ่ายในฟอร์มเลือกรูปเองได้ด้วย ถ้าไม่ได้แตะช่องรูปถ่ายในกล่องนี้ ต้องคงรูปที่เลือกไว้ในฟอร์ม
    const previousPhoto = attachmentChanges.PHOTO?.file ?? null
    const keptPhoto = changes.applicantPhoto === previousPhoto ? null : changes.applicantPhoto
    const photo = isSlotChanged(attachmentChanges.PHOTO, draftAttachmentChanges.PHOTO)
      ? {
          applicantPhoto: publicAttachments.PHOTO ?? keptPhoto,
          removeApplicantPhoto: Boolean(removedAttachments.PHOTO),
        }
      : {}
    onChange({
      ...changes,
      ...photo,
      publicAttachments,
      removedAttachments,
      idCard: publicAttachments.ID_CARD ?? null,
      removeIdCard: Boolean(removedAttachments.ID_CARD),
    })
    setAttachmentChanges(draftAttachmentChanges)
    onDocumentCheckCarLicenseTypeChange(draftCarLicenseType)
    setOpen(false)

    // อ่านเฉพาะไฟล์ที่ยังไม่เคยอ่านสำเร็จ: กดยืนยันซ้ำโดยไม่เปลี่ยนไฟล์จะไม่ส่งไฟล์เดิมไปอ่านใหม่
    // (OCR ใช้ CPU ของ server มาก และหน้า /apply มีเพดานจำนวนครั้งต่อวัน) ครั้งที่อ่านไม่สำเร็จจะลองใหม่ได้
    const unreadFiles: Partial<Record<AttachmentKind, File>> = {}
    for (const [kind, file] of Object.entries(publicAttachments) as [AttachmentKind, File][]) {
      if (!readFilesRef.current.has(file)) unreadFiles[kind] = file
    }
    void readAndApplyFiles(unreadFiles)
  }

  function onSlotChange(kind: AttachmentKind, change: AttachmentChange) {
    setDraftAttachmentChanges((current) => ({ ...current, [kind]: change }))
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={disabled || reading}
        onClick={openDialog}
        aria-haspopup="dialog"
        className={cn(
          "flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-muted/30 p-5 text-center transition-colors hover:border-primary hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          (disabled || reading) && "pointer-events-none opacity-50",
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
          {reading ? <LoaderCircle className="animate-spin" /> : <Upload />}
        </span>
        <span className="font-semibold">
          {reading
            ? "กำลังอ่านข้อมูลจากเอกสารที่แนบ..."
            : attachedCount > 0
              ? "คลิกเพื่อจัดการไฟล์แนบ"
              : "คลิกเพื่อเลือกไฟล์เอกสาร"}
        </span>
        <span className="text-xs text-muted-foreground">
          กดเพื่อเลือกเอกสารประกอบใบสมัคร ระบบจะอ่านข้อมูลและกรอกลงช่องว่างให้อัตโนมัติ (รองรับรูปภาพหรือ PDF ไม่เกิน 5 MB ต่อไฟล์)
        </span>
        {attachedCount > 0 && (
          <span className="text-xs text-primary">
            แนบแล้ว {attachedCount} / {ATTACHMENT_SLOTS.length} รายการ
          </span>
        )}
      </button>

      {!publicMode && (
        <p className="text-xs text-muted-foreground">
          OCR ประมวลผลบนเซิร์ฟเวอร์ของระบบ ไม่ส่งไฟล์ไปบริการภายนอก ข้อมูลที่อ่านได้เป็นคำแนะนำ โปรดตรวจสอบก่อนบันทึก
        </p>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="text-primary" />
              แนบเอกสารประกอบใบสมัคร
            </DialogTitle>
            <DialogDescription>
              รองรับ JPG, PNG, WEBP, GIF, BMP หรือ PDF ไม่เกิน 5 MB ต่อไฟล์ และรวมไม่เกิน {MAX_SUBMISSION_LABEL} ส่วนรูปถ่ายรับเฉพาะไฟล์รูป
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {ATTACHMENT_SLOTS.map((slot) => (
              <div
                key={slot.kind}
                className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground">
                    {slot.no}
                  </span>
                  <span className="pt-1 text-sm font-medium">{slot.label}</span>
                </div>
                <div className="flex w-full flex-col items-start gap-3 pl-10 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:pl-0">
                  {slot.kind === "CAR_LICENSE" && (
                    <Select
                      value={draftCarLicenseType}
                      onValueChange={(value) => setDraftCarLicenseType(value ?? "")}
                    >
                      <SelectTrigger className="w-full sm:w-56" aria-label="ชนิดใบขับขี่รถยนต์">
                        <SelectValue placeholder="เลือกชนิดใบขับขี่" />
                      </SelectTrigger>
                      <SelectContent>
                        {CAR_LICENSE_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>{type}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <AttachmentField
                    slot={slot}
                    existing={existingAttachments[slot.kind] ?? null}
                    value={draftAttachmentChanges[slot.kind] ?? NO_CHANGE}
                    onChange={(change) => onSlotChange(slot.kind, change)}
                    disabled={disabled}
                  />
                </div>
              </div>
            ))}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={disabled} onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="button" disabled={disabled} onClick={confirmChanges}>
              ตกลง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}