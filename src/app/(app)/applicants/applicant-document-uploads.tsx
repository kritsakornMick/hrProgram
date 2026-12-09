"use client"

import { FileText, LoaderCircle, Sparkles, Upload } from "lucide-react"
import { useState, type RefObject } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { runAction } from "@/lib/run-action"
import { checkSubmissionFileSize, MAX_SUBMISSION_LABEL, UPLOAD_REQUEST_ERROR } from "@/lib/upload-rules"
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
import { cn } from "@/lib/utils"
import { AttachmentField, NO_CHANGE, type AttachmentChange } from "../document-checks/attachment-field"
import { ATTACHMENT_SLOTS, type ExistingAttachment } from "../document-checks/attachments"
import { CAR_LICENSE_TYPES } from "../document-checks/schema"
import { extractApplicantFields, extractPublicApplicantFields } from "./actions"
import type { ApplicantOcrFields, ApplicantOcrResult } from "./ocr-parser"

const OCR_FIELD_LABELS: Record<keyof ApplicantOcrFields, string> = {
  titleTh: "คำนำหน้าชื่อ",
  firstNameTh: "ชื่อ (ไทย)",
  lastNameTh: "นามสกุล (ไทย)",
  firstNameEn: "ชื่อ (อังกฤษ)",
  lastNameEn: "นามสกุล (อังกฤษ)",
  nationalId: "เลขบัตรประชาชน",
  idCardIssuedAt: "วันที่ออกบัตร",
  idCardExpiresAt: "วันที่บัตรหมดอายุ",
  birthDate: "วันเกิด",
  ethnicity: "เชื้อชาติ",
  nationality: "สัญชาติ",
  religion: "ศาสนา",
  addressNo: "บ้านเลขที่",
  currentAddress: "ที่อยู่",
  moo: "หมู่",
  subdistrict: "ตำบล/แขวง",
  district: "อำเภอ/เขต",
  province: "จังหวัด",
  maritalStatus: "สถานภาพ",
  siblingsCount: "จำนวนพี่น้อง",
  birthOrder: "เป็นคนที่",
  childrenCount: "จำนวนบุตร",
  fatherName: "ชื่อบิดา",
  motherName: "ชื่อมารดา",
  spouseName: "ชื่อคู่สมรส",
  spousePhone: "โทรศัพท์คู่สมรส",
  livingWith: "พักอาศัยอยู่กับ",
  residencePhone: "โทรศัพท์ที่พัก",
  mobilePhone: "โทรศัพท์มือถือ",
  homePhone: "โทรศัพท์บ้าน",
  emergencyContactName: "ผู้ติดต่อฉุกเฉิน",
  emergencyContactRelation: "ความสัมพันธ์",
  emergencyContactPhone: "โทรศัพท์ผู้ติดต่อฉุกเฉิน",
  weightKg: "น้ำหนัก",
  heightCm: "ส่วนสูง",
  hasCarLicense: "มีใบขับขี่รถยนต์",
  hasMotorcycleLicense: "มีใบขับขี่รถจักรยานยนต์",
  carLicenseType: "ชนิดใบขับขี่รถยนต์",
  licenseIssuedAt: "วันที่ออกใบขับขี่",
  licenseExpiresAt: "วันหมดอายุใบขับขี่",
  militaryStatus: "สถานะทางทหาร",
  educationLevel: "ระดับการศึกษา",
  lastInstitution: "สถานศึกษาล่าสุด",
  institutionProvince: "จังหวัดของสถานศึกษา",
  gpa: "เกรดเฉลี่ย",
  major: "สาขาวิชา",
  graduationYear: "ปีที่สำเร็จการศึกษา",
  languageSkills: "ความสามารถด้านภาษา",
  lastEmployer: "หน่วยงานที่ทำงานล่าสุด",
  lastPosition: "ตำแหน่งงานล่าสุด",
  lastSalary: "เงินเดือนล่าสุด",
  lastWorkDuration: "ระยะเวลาทำงานล่าสุด",
  leavingReason: "สาเหตุที่ออก",
}

type OcrFieldEntry = { key: keyof ApplicantOcrFields; value: string }

function getRecognizedFields(fields: ApplicantOcrFields): OcrFieldEntry[] {
  const entries: OcrFieldEntry[] = []
  for (const key of Object.keys(fields) as (keyof ApplicantOcrFields)[]) {
    const value = fields[key]
    if (typeof value === "string" && value.trim()) entries.push({ key, value })
    else if (value === true) entries.push({ key, value: "มี" })
  }
  return entries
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
  const [preview, setPreview] = useState<ApplicantOcrResult | null>(null)
  const [applied, setApplied] = useState(false)
  const [attachmentChanges, setAttachmentChanges] = useState<
    Partial<Record<AttachmentKind, AttachmentChange>>
  >({})
  const [draftAttachmentChanges, setDraftAttachmentChanges] = useState<
    Partial<Record<AttachmentKind, AttachmentChange>>
  >({})
  const [draftCarLicenseType, setDraftCarLicenseType] = useState(documentCheckCarLicenseType)

  const attachedCount = ATTACHMENT_SLOTS.filter((slot) => {
    if (changes.publicAttachments[slot.kind]) return true
    if (changes.removedAttachments[slot.kind]) return false
    return Boolean(existingAttachments[slot.kind])
  }).length

  const hasOcrFile = ATTACHMENT_SLOTS.some((slot) => Boolean(changes.publicAttachments[slot.kind]))
  const recognizedFields = preview ? getRecognizedFields(preview.fields) : []
  const idCardText = preview?.documents.find((document) => document.label === "บัตรประชาชน")?.text
  const idCardThaiTextDetected = Boolean(idCardText && /[ก-๙]{2}/u.test(idCardText))

  function openDialog() {
    setDraftAttachmentChanges(attachmentChanges)
    setDraftCarLicenseType(documentCheckCarLicenseType)
    setOpen(true)
  }

  function confirmChanges() {
    setPreview(null)
    setApplied(false)
    const publicAttachments: Partial<Record<AttachmentKind, File>> = {}
    const removedAttachments: Partial<Record<AttachmentKind, boolean>> = {}
    for (const [kind, change] of Object.entries(draftAttachmentChanges) as [AttachmentKind, AttachmentChange][]) {
      if (change.file) publicAttachments[kind] = change.file
      if (change.removed) removedAttachments[kind] = true
    }
    onChange({
      ...changes,
      publicAttachments,
      removedAttachments,
      applicantPhoto: publicAttachments.PHOTO ?? null,
      idCard: publicAttachments.ID_CARD ?? null,
      removeApplicantPhoto: Boolean(removedAttachments.PHOTO),
      removeIdCard: Boolean(removedAttachments.ID_CARD),
    })
    setAttachmentChanges(draftAttachmentChanges)
    onDocumentCheckCarLicenseTypeChange(draftCarLicenseType)
    setOpen(false)
  }

  async function readApplicantData() {
    if (!hasOcrFile) {
      toast.error("กรุณาแนบเอกสารประกอบใบสมัครอย่างน้อย 1 รายการก่อนอ่านข้อมูล")
      return
    }

    const formData = new FormData()
    for (const slot of ATTACHMENT_SLOTS) {
      const file = changes.publicAttachments[slot.kind]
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
    setPreview(null)
    setApplied(false)
    onReadingChange(true)
    try {
      const result = await runAction(
        () => publicMode ? extractPublicApplicantFields(formData) : extractApplicantFields(formData),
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

      setPreview(extraction)
      if (getRecognizedFields(extraction.fields).length > 0) {
        toast.success("อ่านเอกสารที่แนบไว้เสร็จแล้ว ตรวจผลด้านล่างก่อนนำไปกรอก")
      } else {
        toast.info("อ่านข้อความแล้ว แต่ยังจับคู่กับช่องในฟอร์มไม่ได้ ดูข้อความที่อ่านได้ด้านล่าง")
      }
    } finally {
      setReading(false)
      onReadingChange(false)
    }
  }

  function applyPreview() {
    if (!preview) return
    const appliedCount = onApplyFields(preview.fields)
    setApplied(true)
    if (appliedCount > 0) {
      toast.success(`นำข้อมูลไปกรอก ${appliedCount} ช่องแล้ว`)
    } else {
      toast.info("ไม่มีช่องว่างให้นำข้อมูลไปกรอก ระบบไม่แทนที่ข้อมูลที่กรอกไว้แล้ว")
    }
  }

  function onSlotChange(kind: AttachmentKind, change: AttachmentChange) {
    setDraftAttachmentChanges((current) => ({ ...current, [kind]: change }))
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={disabled}
        onClick={openDialog}
        aria-haspopup="dialog"
        className={cn(
          "flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-muted/30 p-5 text-center transition-colors hover:border-primary hover:bg-secondary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Upload />
        </span>
        <span className="font-semibold">
          {attachedCount > 0 ? "คลิกเพื่อจัดการไฟล์แนบ" : "คลิกเพื่อเลือกไฟล์เอกสาร"}
        </span>
        <span className="text-xs text-muted-foreground">
          กดเพื่อเลือกเอกสารประกอบใบสมัคร (รองรับรูปภาพหรือ PDF ไม่เกิน 5 MB ต่อไฟล์)
        </span>
        {attachedCount > 0 && (
          <span className="text-xs text-primary">
            แนบแล้ว {attachedCount} / {ATTACHMENT_SLOTS.length} รายการ
          </span>
        )}
      </button>

      <div className="flex flex-col gap-2 rounded-md border bg-muted/40 p-3 sm:flex-row sm:items-center">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || reading || !hasOcrFile}
          onClick={readApplicantData}
        >
          {reading ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
          {reading ? "กำลังอ่านไฟล์..." : "อ่านข้อมูลอัตโนมัติ (OCR)"}
        </Button>
        {!publicMode && (
          <p className="text-xs text-muted-foreground">
            OCR ประมวลผลบนเซิร์ฟเวอร์ของระบบ ไม่ส่งไฟล์ไปบริการภายนอก ข้อมูลที่อ่านได้เป็นคำแนะนำ โปรดตรวจสอบก่อนบันทึก
          </p>
        )}
      </div>

      {preview && (
        <section className="space-y-3 rounded-md border p-3" aria-label="ผลการอ่านข้อความจากเอกสาร">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">ผลการอ่านข้อความ ({recognizedFields.length} ช่องที่จับคู่ได้)</h3>
            {recognizedFields.length > 0 && (
              <Button type="button" disabled={disabled || applied} onClick={applyPreview}>
                {applied ? "นำข้อมูลไปกรอกแล้ว" : "นำข้อมูลไปกรอกในช่องว่าง"}
              </Button>
            )}
          </div>

          {idCardText && !idCardThaiTextDetected && (
            <p role="status" className="rounded border border-brand-orange/30 bg-brand-orange/10 p-3 text-sm">
              ระบบยังอ่านข้อความภาษาไทยจากบัตรไม่ชัด กรุณาใช้ภาพต้นฉบับที่ถ่ายตรง ไม่เบลอ และเห็นข้อมูลเต็มบัตร แล้วกดอ่านใหม่
              โปรดตรวจสอบข้อมูลทุกช่องก่อนบันทึก
            </p>
          )}

          {recognizedFields.length > 0 ? (
            <dl className="grid gap-2 sm:grid-cols-2">
              {recognizedFields.map(({ key, value }) => (
                <div key={key} className="min-w-0 rounded bg-muted/40 p-2">
                  <dt className="text-xs font-semibold text-muted-foreground">{OCR_FIELD_LABELS[key]}</dt>
                  <dd className="break-words text-sm">{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">
              ยังไม่มีข้อมูลที่จับคู่กับช่องในฟอร์มได้ ตรวจข้อความ OCR ด้านล่างเพื่อดูว่าระบบอ่านอะไรออกมาบ้าง
            </p>
          )}

          <div className="space-y-2">
            {preview.documents.map((document, index) => (
              <details key={`${document.label}-${index}`} className="rounded border px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium">ข้อความที่อ่านจาก{document.label}</summary>
                <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-muted/40 p-2 text-xs">
                  {document.text || "ไม่พบข้อความในเอกสาร"}
                </pre>
              </details>
            ))}
          </div>
        </section>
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