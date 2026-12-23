"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import {
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Eye,
  ExternalLink,
  FileText,
  GraduationCap,
  PencilLine,
  Phone,
  RotateCcw,
  Save,
  UserRound,
  UsersRound,
  X,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState, useTransition } from "react"
import { Controller, useForm, useWatch, type Control } from "react-hook-form"
import { toast } from "sonner"
import {
  CheckboxField,
  DateField,
  NumberField,
  RequiredFieldsProvider,
  SelectField,
  TextareaField,
  TextField,
} from "@/components/form/fields"
import { FormSection } from "@/components/form/form-section"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { SectionTabs, type SectionTab } from "@/components/form/section-tabs"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { formatNationalId } from "@/lib/format"
import { cn } from "@/lib/utils"
import { runAction } from "@/lib/run-action"
import { checkSubmissionFileSize, UPLOAD_REQUEST_ERROR } from "@/lib/upload-rules"
import type { ExistingAttachment } from "../document-checks/attachments"
import { createApplicant, submitPublicApplicant, updateApplicant } from "./actions"
import type { ApplicantOcrFields } from "./ocr-parser"
import { ApplicantPhotoUpload } from "./applicant-photo-upload"
import {
  ApplicantDocumentUploads,
  EMPTY_APPLICANT_DOCUMENT_CHANGES,
  hasSelectedFiles,
  type ApplicantDocumentChanges,
} from "./applicant-document-uploads"
import { PublicApplicationSteps } from "./public-application-steps"
import { ApplicantLivePreview } from "./applicant-live-preview"
import {
  CAR_LICENSE_TYPES,
  CONSENT_ITEMS,
  CONSENT_OPTIONS,
  EDUCATION_LEVELS,
  EMERGENCY_RELATIONS,
  ETHNICITIES,
  LANGUAGE_LEVELS,
  LANGUAGES,
  LEAVING_REASONS,
  MARITAL_STATUSES,
  MILITARY_STATUSES,
  NAME_TITLES,
  NATIONALITIES,
  OCCUPATIONS,
  POSITIONS,
  PROVINCES,
  RELIGIONS,
} from "./options"
import { isRequiredField, schemaFor, type ApplicantFormInput, type ApplicantInput, type SaveMode } from "./schema"

const TABS = [
  { id: "general", label: "ข้อมูลทั่วไป", icon: UserRound, sections: ["basic", "personal"] },
  { id: "education", label: "ประวัติการศึกษา", icon: GraduationCap, sections: ["education"] },
  { id: "work", label: "ประวัติการทำงาน", icon: Briefcase, sections: ["work"] },
  { id: "contact", label: "การติดต่อ", icon: Phone, sections: ["contact"] },
  { id: "consent", label: "เอกสารและความยินยอม", icon: FileText, sections: ["consent", "declaration"] },
] as const satisfies readonly SectionTab[]

const GRID_BASIC = "grid gap-x-3 gap-y-3 @md:grid-cols-2 @2xl:grid-cols-4 @4xl:grid-cols-24"
const GRID_EDUCATION = "grid gap-x-3 gap-y-3 @md:grid-cols-2 @xl:grid-cols-24"
const GRID_WORK = "grid gap-x-3 gap-y-3 @md:grid-cols-2 @2xl:grid-cols-24"
const GRID_CONTACT = "grid gap-x-3 gap-y-3 @md:grid-cols-2 @3xl:grid-cols-3"
const PUBLIC_IDLE_TIMEOUT_MS = 5 * 60 * 1000

const parseNationalId = (typed: string) => typed.replace(/\D/g, "").slice(0, 13)

type Props = {
  publicMode?: boolean
  applicantId?: number
  canSaveDraft?: boolean
  defaultValues: ApplicantInput
  existingDocuments?: { idCardUrl: string | null; resumeUrl: string | null; photoUrl: string | null }
  existingAttachments?: Partial<Record<AttachmentKind, ExistingAttachment>>
  initialDocumentCheckCarLicenseType?: string
}

export function ApplicantForm({
  publicMode = false,
  applicantId,
  canSaveDraft = true,
  defaultValues,
  existingDocuments = { idCardUrl: null, resumeUrl: null, photoUrl: null },
  existingAttachments = {},
  initialDocumentCheckCarLicenseType = "",
}: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [ocrPending, setOcrPending] = useState(false)
  const [publicSuccessMessage, setPublicSuccessMessage] = useState<string | null>(null)
  const [uploadsResetKey, setUploadsResetKey] = useState(0)
  const [publicView, setPublicView] = useState<"form" | "preview">("form")
  const [documentCheckCarLicenseType, setDocumentCheckCarLicenseType] = useState(initialDocumentCheckCarLicenseType)
  const [documentChanges, setDocumentChanges] = useState<ApplicantDocumentChanges>({
    ...EMPTY_APPLICANT_DOCUMENT_CHANGES,
  })
  const honeypotRef = useRef<HTMLInputElement>(null)
  const modeRef = useRef<SaveMode>("submit")
  const form = useForm<ApplicantFormInput, unknown, ApplicantInput>({
    resolver: (values, context, options) =>
      zodResolver<ApplicantFormInput, unknown, ApplicantInput>(schemaFor(modeRef.current, publicMode))(
        values,
        context,
        options,
      ),
    defaultValues,
  })
  const { control } = form

  const [isPregnant, hasCriminalRecord, hasCarLicense, idCardIssuedAt, licenseIssuedAt, birthDate] = useWatch({
    control,
    name: ["isPregnant", "hasCriminalRecord", "hasCarLicense", "idCardIssuedAt", "licenseIssuedAt", "birthDate"],
  })
  const age = calculateAge(birthDate ?? undefined)

  const { isSubmitted } = form.formState
  useEffect(() => {
    if (isSubmitted) void form.trigger(["pregnancyMonths", "criminalRecordDetail", "idCardExpiresAt", "licenseExpiresAt"])
  }, [form, isSubmitted, isPregnant, hasCriminalRecord, idCardIssuedAt, licenseIssuedAt])

  /** ล้างไฟล์ที่เลือกไว้ทั้งหมด (เปลี่ยน key เพื่อล้างไฟล์ที่จำไว้ในกล่องแนบไฟล์ด้วย ไม่ให้ติดไปกับผู้สมัครคนถัดไป) */
  const clearSelectedFiles = useCallback(() => {
    setDocumentChanges({ ...EMPTY_APPLICANT_DOCUMENT_CHANGES })
    setUploadsResetKey((current) => current + 1)
  }, [])

  useEffect(() => {
    if (!publicMode || publicSuccessMessage || pending || ocrPending) return

    let idleTimeout: ReturnType<typeof setTimeout>
    const resetAfterIdle = () => {
      form.reset(defaultValues)
      clearSelectedFiles()
      setDocumentCheckCarLicenseType("")
      if (honeypotRef.current) honeypotRef.current.value = ""
      toast.info("ล้างข้อมูลที่กรอกเนื่องจากไม่มีการใช้งาน")
    }
    const scheduleReset = () => {
      clearTimeout(idleTimeout)
      idleTimeout = setTimeout(resetAfterIdle, PUBLIC_IDLE_TIMEOUT_MS)
    }

    const activityEvents = ["pointerdown", "keydown", "input", "touchstart"] as const
    for (const eventName of activityEvents) window.addEventListener(eventName, scheduleReset)
    scheduleReset()

    return () => {
      clearTimeout(idleTimeout)
      for (const eventName of activityEvents) window.removeEventListener(eventName, scheduleReset)
    }
  }, [clearSelectedFiles, defaultValues, form, publicMode, publicSuccessMessage, pending, ocrPending])

  function save(mode: SaveMode) {
    if (pending || ocrPending) return
    modeRef.current = mode
    void form.handleSubmit((values) => onValid(values, mode), onInvalid)()
  }

  function onValid(values: ApplicantInput, mode: SaveMode) {
    startTransition(async () => {
      const documents = new FormData()
      // รูปที่มาจากกล่องแนบไฟล์ส่งไปกับ attachment:PHOTO แล้ว ส่งซ้ำเฉพาะเมื่อเลือกรูปอื่นในช่องรูปถ่าย
      if (documentChanges.applicantPhoto && documentChanges.applicantPhoto !== documentChanges.publicAttachments.PHOTO) {
        documents.set("applicantPhoto", documentChanges.applicantPhoto)
      }
      if (documentChanges.removeApplicantPhoto) documents.set("removeApplicantPhoto", "1")
      if (documentChanges.idCard && !documentChanges.publicAttachments.ID_CARD) {
        documents.set("idCardDocument", documentChanges.idCard)
      }
      for (const [kind, file] of Object.entries(documentChanges.publicAttachments) as [AttachmentKind, File][]) {
        documents.set(`attachment:${kind}`, file)
      }
      for (const [kind, removed] of Object.entries(documentChanges.removedAttachments) as [AttachmentKind, boolean][]) {
        if (removed) documents.set(`removeAttachment:${kind}`, "1")
      }
      if (documentCheckCarLicenseType) {
        documents.set("documentCheckCarLicenseType", documentCheckCarLicenseType)
      }
      if (documentChanges.removeIdCard) documents.set("removeIdCard", "1")
      if (documentChanges.removeResume) documents.set("removeResume", "1")
      if (publicMode) documents.set("website", honeypotRef.current?.value ?? "")

      const sizeError = checkSubmissionFileSize(documents)
      if (sizeError) {
        toast.error(sizeError)
        return
      }

      const result = await runAction(
        () => publicMode
          ? submitPublicApplicant(values, documents)
          : applicantId
            ? updateApplicant(applicantId, values, mode, documents)
            : createApplicant(values, mode, documents),
        UPLOAD_REQUEST_ERROR,
      )
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof ApplicantInput, { message: messages[0] }, { shouldFocus: true })
        }
        return
      }
      if (publicMode) {
        form.reset(defaultValues)
        clearSelectedFiles()
        setDocumentCheckCarLicenseType("")
        if (honeypotRef.current) honeypotRef.current.value = ""
        setPublicSuccessMessage(result.message ?? "ส่งใบสมัครเรียบร้อยแล้ว")
        return
      }

      toast.success(result.message)
      clearSelectedFiles()
      if (mode === "submit") {
        // บันทึกใบสมัครแล้วไปหน้าดูใบสมัคร (A4) ให้เห็นผลที่แก้ทันที
        const savedId = applicantId ?? result.data?.id
        router.push(savedId ? `/applicants/${savedId}` : "/applicants")
        return
      }
      if (!applicantId && result.data?.id) {
        router.push(`/applicants/${result.data.id}/edit`)
        return
      }
      form.reset(values)
      if (applicantId) router.refresh()
    })
  }

  function onInvalid() {
    toast.error("กรุณาตรวจสอบช่องที่มีข้อความสีแดง")
  }

  function applyOcrFields(fields: ApplicantOcrFields) {
    let appliedCount = 0
    for (const field of Object.keys(fields) as (keyof ApplicantOcrFields)[]) {
      const suggestedValue = fields[field]
      const currentValue = form.getValues(field)
      if (field === "hasCarLicense" || field === "hasMotorcycleLicense") {
        if (suggestedValue === true && currentValue === false) {
          form.setValue(field, true, { shouldDirty: true, shouldValidate: true })
          appliedCount += 1
        }
        continue
      }
      if (typeof suggestedValue !== "string" || !suggestedValue.trim() || typeof currentValue !== "string" || currentValue.trim()) {
        continue
      }
      form.setValue(field, suggestedValue, { shouldDirty: true, shouldValidate: true })
      appliedCount += 1
    }
    return appliedCount
  }

  if (publicMode && publicSuccessMessage) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border bg-card p-6 text-center shadow-sm sm:p-8">
        <CheckCircle2 className="mx-auto size-12 text-primary" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold">ส่งใบสมัครเรียบร้อยแล้ว</h1>
        <p className="mt-2 text-sm text-muted-foreground">{publicSuccessMessage}</p>
        <Button type="button" size="lg" className="mt-6" onClick={() => setPublicSuccessMessage(null)}>
          เริ่มกรอกใบสมัครใหม่
        </Button>
      </div>
    )
  }

  return (
    <RequiredFieldsProvider isRequired={isRequiredField}>
      <form
        method="post"
        onSubmit={(e) => {
          e.preventDefault()
          save("submit")
        }}
        noValidate
        className="space-y-4 [&_input]:scroll-mt-44 [&_select]:scroll-mt-44 [&_textarea]:scroll-mt-44"
      >
        <UnsavedChangesGuard when={form.formState.isDirty || hasSelectedFiles(documentChanges)} />
        {publicMode && (
          <label aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
            เว็บไซต์
            <input ref={honeypotRef} type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        )}
        {publicMode && (
          <div role="tablist" aria-label="มุมมองใบสมัคร" className="grid grid-cols-2 gap-2 min-[90rem]:hidden">
            <Button
              type="button"
              role="tab"
              aria-selected={publicView === "form"}
              variant={publicView === "form" ? "default" : "outline"}
              onClick={() => setPublicView("form")}
            >
              <PencilLine />
              กรอกข้อมูล
            </Button>
            <Button
              type="button"
              role="tab"
              aria-selected={publicView === "preview"}
              variant={publicView === "preview" ? "default" : "outline"}
              onClick={() => setPublicView("preview")}
            >
              <Eye />
              ตัวอย่างเอกสาร
            </Button>
          </div>
        )}
        <div
          className={cn(
            publicMode &&
              "grid items-start gap-4 lg:grid-cols-[minmax(12rem,0.28fr)_minmax(0,1fr)] min-[90rem]:grid-cols-[minmax(11rem,0.23fr)_minmax(0,1.1fr)_minmax(0,210mm)]",
            publicMode && publicView === "preview" && "lg:grid-cols-1",
          )}
        >
          {publicMode && (
            <div
              className={cn(
                publicView === "preview" && "hidden min-[90rem]:block",
                "lg:sticky lg:top-[calc(var(--public-header-height)+1rem)] lg:max-h-[calc(100svh-var(--public-header-height)-2rem)] lg:self-start lg:overflow-y-auto",
              )}
            >
              <PublicApplicationSteps />
            </div>
          )}
          <div className={cn("min-w-0 space-y-4", publicMode && publicView === "preview" && "hidden min-[90rem]:block")}>
            <FormSection id="documents" icon={FileText} title="แนบเอกสารประกอบใบสมัคร">
              <ApplicantDocumentUploads
                key={uploadsResetKey}
                changes={documentChanges}
                existingAttachments={existingAttachments}
                publicMode={publicMode}
                honeypotRef={honeypotRef}
                onChange={setDocumentChanges}
                onApplyFields={applyOcrFields}
                onReadingChange={setOcrPending}
                documentCheckCarLicenseType={documentCheckCarLicenseType}
                onDocumentCheckCarLicenseTypeChange={setDocumentCheckCarLicenseType}
                disabled={pending || ocrPending}
              />
            </FormSection>

            {!publicMode && <SectionTabs tabs={TABS} label="หมวดของใบสมัคร" />}

            {/* ตำแหน่งที่สมัครและข้อมูลพื้นฐาน */}
            <FormSection id="basic" icon={ClipboardList} title="ตำแหน่งที่สมัครและข้อมูลพื้นฐาน">
              <div className={GRID_BASIC}>
                <Field className="min-w-0 gap-1.5 @4xl:col-span-6">
                  <FieldLabel htmlFor="applicantNo" className="text-[0.8rem] font-semibold">
                    เลขที่ (อ้างอิง)
                  </FieldLabel>
                  <Input id="applicantNo" value={applicantId ?? "อัตโนมัติ"} readOnly disabled />
                </Field>
                <DateField control={control} name="appliedAt" label="วันที่สมัคร" readOnly className="@4xl:col-span-6" />
                <SelectField
                  control={control}
                  name="position"
                  label="ตำแหน่งงาน"
                  options={POSITIONS}
                  placeholder="-- เลือกตำแหน่งงาน --"
                  className="@4xl:col-span-6"
                />
                <NumberField
                  control={control}
                  name="expectedSalary"
                  label="เงินเดือนที่ต้องการ"
                  decimal
                  suffix="บาท"
                  className="@4xl:col-span-6"
                />

                <SelectField
                  control={control}
                  name="titleTh"
                  label="คำนำหน้าชื่อ"
                  options={NAME_TITLES.map((t) => t.th)}
                  className="@4xl:col-span-4"
                />
                <TextField control={control} name="firstNameTh" label="ชื่อ (ไทย)" placeholder="กรอกชื่อ" className="@4xl:col-span-5" />
                <TextField control={control} name="lastNameTh" label="นามสกุล (ไทย)" placeholder="กรอกนามสกุล" className="@4xl:col-span-5" />
                <TextField
                  control={control}
                  name="firstNameEn"
                  label="ชื่อ (อังกฤษ)"
                  placeholder="Enter first name"
                  autoComplete="off"
                  className="@4xl:col-span-5"
                />
                <TextField
                  control={control}
                  name="lastNameEn"
                  label="นามสกุล (อังกฤษ)"
                  placeholder="Enter last name"
                  autoComplete="off"
                  className="@4xl:col-span-5"
                />
                {!publicMode && (
                  <ApplicantPhotoUpload
                    key={uploadsResetKey}
                    file={documentChanges.applicantPhoto}
                    existingUrl={existingDocuments.photoUrl}
                    removed={documentChanges.removeApplicantPhoto}
                    disabled={pending || ocrPending}
                    onSelect={(file) =>
                      setDocumentChanges((current) => ({ ...current, applicantPhoto: file, removeApplicantPhoto: false }))
                    }
                    onClearNew={() => setDocumentChanges((current) => ({ ...current, applicantPhoto: null }))}
                    onRemoveSaved={() => setDocumentChanges((current) => ({ ...current, removeApplicantPhoto: true }))}
                    onUndoRemove={() => setDocumentChanges((current) => ({ ...current, removeApplicantPhoto: false }))}
                  />
                )}

                <TextField
                  control={control}
                  name="nationalId"
                  label="เลขบัตรประชาชน"
                  placeholder="X-XXXX-XXXXX-XX-X"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={17}
                  format={formatNationalId}
                  parse={parseNationalId}
                  className="@4xl:col-span-8"
                />
                <DateField control={control} name="idCardIssuedAt" label="วันที่ออกบัตร" className="@4xl:col-span-8" />
                <DateField control={control} name="idCardExpiresAt" label="วันที่บัตรหมดอายุ" className="@4xl:col-span-8" />
                <TextareaField
                  control={control}
                  name="currentAddress"
                  label="ที่อยู่ที่ติดต่อได้"
                  rows={2}
                  placeholder="กรอกที่อยู่ที่ติดต่อได้"
                  className="@4xl:col-span-24"
                />

                <TextField
                  control={control}
                  name="homePhone"
                  label="โทรศัพท์บ้าน"
                  placeholder="กรอกเบอร์โทร"
                  type="tel"
                  inputMode="tel"
                  className="@4xl:col-span-3"
                />
                <TextField
                  control={control}
                  name="mobilePhone"
                  label="โทรศัพท์มือถือ"
                  placeholder="กรอกเบอร์มือถือ"
                  icon={Phone}
                  type="tel"
                  inputMode="tel"
                  className="@4xl:col-span-4"
                />
                <DateField control={control} name="birthDate" label="วันเกิด" className="@4xl:col-span-3" />
                <Field className="min-w-0 gap-1.5 @4xl:col-span-2">
                  <FieldLabel htmlFor="applicantAge" className="text-[0.8rem] font-semibold">
                    อายุ (ปี)
                  </FieldLabel>
                  <Input id="applicantAge" value={age} readOnly aria-readonly="true" />
                </Field>
                <NumberField control={control} name="weightKg" label="น้ำหนัก (กก.)" decimal className="@4xl:col-span-2" />
                <NumberField control={control} name="heightCm" label="ส่วนสูง (ซม.)" decimal className="@4xl:col-span-2" />
                <SelectField
                  control={control}
                  name="ethnicity"
                  label="เชื้อชาติ"
                  options={ETHNICITIES}
                  placeholder="-- เลือกเชื้อชาติ --"
                  className="@4xl:col-span-3"
                />
                <SelectField
                  control={control}
                  name="nationality"
                  label="สัญชาติ"
                  options={NATIONALITIES}
                  placeholder="-- เลือกสัญชาติ --"
                  className="@4xl:col-span-4"
                />
                <SelectField
                  control={control}
                  name="religion"
                  label="ศาสนา"
                  options={RELIGIONS}
                  placeholder="-- เลือกศาสนา --"
                  className="@4xl:col-span-3"
                />
              </div>
            </FormSection>

            <div className="grid gap-4 2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <FormSection id="personal" icon={UsersRound} title="ข้อมูลส่วนตัว" contentClassName="[--field-label-w:5.5rem]">
                <div className="grid gap-x-6 gap-y-3 @md:grid-cols-2">
                  <div className="space-y-3">
                    <TextField control={control} name="fatherName" label="ชื่อบิดา" placeholder="กรอกชื่อบิดา" layout="horizontal" />
                    <TextField control={control} name="motherName" label="ชื่อมารดา" placeholder="กรอกชื่อมารดา" layout="horizontal" />
                    <SelectField
                      control={control}
                      name="fatherOccupation"
                      label="บิดาอาชีพ"
                      options={OCCUPATIONS}
                      placeholder="-- เลือกอาชีพ --"
                      layout="horizontal"
                    />
                    <SelectField
                      control={control}
                      name="motherOccupation"
                      label="มารดาอาชีพ"
                      options={OCCUPATIONS}
                      placeholder="-- เลือกอาชีพ --"
                      layout="horizontal"
                    />
                    <TextField control={control} name="spouseName" label="ชื่อคู่สมรส" placeholder="กรอกชื่อคู่สมรส" layout="horizontal" />
                    <TextField
                      control={control}
                      name="spousePhone"
                      label="โทรคู่สมรส"
                      placeholder="กรอกเบอร์โทร"
                      type="tel"
                      inputMode="tel"
                      layout="horizontal"
                    />
                  </div>
                  <div className="space-y-3">
                    <NumberField control={control} name="siblingsCount" label="จำนวนพี่น้อง" stepper layout="horizontal" />
                    <NumberField control={control} name="birthOrder" label="เป็นคนที่" stepper layout="horizontal" />
                    <SelectField
                      control={control}
                      name="maritalStatus"
                      label="สถานภาพ"
                      options={MARITAL_STATUSES}
                      placeholder="-- เลือกสถานภาพ --"
                      layout="horizontal"
                    />
                    <NumberField control={control} name="childrenCount" label="จำนวนบุตร" stepper layout="horizontal" />
                    <SelectField
                      control={control}
                      name="militaryStatus"
                      label="ราชการทหาร"
                      options={MILITARY_STATUSES}
                      layout="horizontal"
                    />
                    <div className="flex items-start gap-3">
                      <CheckboxField control={control} name="isPregnant" label="ตั้งครรภ์" className="shrink-0" />
                      <NumberField
                        control={control}
                        name="pregnancyMonths"
                        label="(เดือน)"
                        stepper
                        disabled={!isPregnant}
                        required={isPregnant}
                        layout="horizontal"
                        className="flex-1 [--field-label-w:3.5rem]"
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid gap-3 border-t pt-3 @lg:grid-cols-[auto_minmax(0,1fr)] @lg:items-start">
                  <CheckboxField control={control} name="hasCriminalRecord" label="เคยต้องโทษคดี" className="@lg:mt-1.5" />
                  <TextareaField
                    control={control}
                    name="criminalRecordDetail"
                    label="ระบุคดี"
                    rows={1}
                    placeholder="ถ้าเคยต้องโทษ ให้ระบุคดี"
                    disabled={!hasCriminalRecord}
                    required={hasCriminalRecord}
                    layout="horizontal"
                    className="[--field-label-w:4rem]"
                  />
                </div>
              </FormSection>

              <FormSection id="education" icon={GraduationCap} title="ประวัติการศึกษา">
                <div className={GRID_EDUCATION}>
                  <SelectField
                    control={control}
                    name="educationLevel"
                    label="ระดับการศึกษา"
                    options={EDUCATION_LEVELS}
                    placeholder="-- เลือกระดับการศึกษา --"
                    className="@xl:col-span-6"
                  />
                  <TextField
                    control={control}
                    name="lastInstitution"
                    label="ชื่อสถานศึกษา (สุดท้าย)"
                    placeholder="กรอกชื่อสถานศึกษา"
                    className="@xl:col-span-8"
                  />
                  <SelectField
                    control={control}
                    name="institutionProvince"
                    label="จังหวัด"
                    options={PROVINCES}
                    placeholder="-- เลือกจังหวัด --"
                    className="@xl:col-span-6"
                  />
                  <NumberField control={control} name="gpa" label="เกรดเฉลี่ย" decimal className="@xl:col-span-4" />

                  <TextField control={control} name="major" label="สาขาวิชา" placeholder="กรอกสาขาวิชา" className="@xl:col-span-4" />
                  <TextField
                    control={control}
                    name="graduationYear"
                    label="ปีที่สำเร็จ"
                    placeholder="พ.ศ."
                    inputMode="numeric"
                    maxLength={4}
                    className="@xl:col-span-3"
                  />
                  <SelectField
                    control={control}
                    name="languageSkills"
                    label="ความสามารถด้านภาษา"
                    options={LANGUAGES}
                    placeholder="-- เลือกภาษา --"
                    className="@xl:col-span-5"
                  />
                  <SelectField control={control} name="speakLevel" label="พูด" options={LANGUAGE_LEVELS} placeholder="-- ระดับ --" className="@xl:col-span-4" />
                  <SelectField control={control} name="readLevel" label="อ่าน" options={LANGUAGE_LEVELS} placeholder="-- ระดับ --" className="@xl:col-span-4" />
                  <SelectField control={control} name="writeLevel" label="เขียน" options={LANGUAGE_LEVELS} placeholder="-- ระดับ --" className="@xl:col-span-4" />
                </div>

                <h3 className="mt-4 mb-2 border-t pt-3 text-sm font-bold text-brand-green-dark">ความสามารถพิเศษ</h3>
                <div className={GRID_EDUCATION}>
                  <NumberField control={control} name="thaiTypingWpm" label="พิมพ์ไทย (คำ/นาที)" className="@xl:col-span-5" />
                  <NumberField control={control} name="englishTypingWpm" label="พิมพ์ ENG (คำ/นาที)" className="@xl:col-span-5" />
                  <CheckboxGroup label="คอมพิวเตอร์" className="@xl:col-span-7">
                    <CheckboxField control={control} name="canUseWord" label="Word" />
                    <CheckboxField control={control} name="canUseExcel" label="Excel" />
                    <CheckboxField control={control} name="canUsePowerpoint" label="PowerPoint" />
                  </CheckboxGroup>
                  <TextField
                    control={control}
                    name="otherComputerSkills"
                    label="คอมพิวเตอร์อื่นๆ"
                    placeholder="ระบุโปรแกรมอื่น"
                    className="@xl:col-span-7"
                  />
                  <TextField
                    control={control}
                    name="otherSkills"
                    label="อื่นๆ (ระบุ)"
                    placeholder="ระบุความสามารถพิเศษอื่น"
                    className="@xl:col-span-7"
                  />

                  <CheckboxGroup label="ใบขับขี่" className="@xl:col-span-8">
                    <CheckboxField control={control} name="hasMotorcycleLicense" label="รถจักรยานยนต์" />
                    <CheckboxField control={control} name="hasCarLicense" label="รถยนต์" />
                  </CheckboxGroup>
                  <SelectField
                    control={control}
                    name="carLicenseType"
                    label="ชนิดใบขับขี่รถยนต์"
                    options={CAR_LICENSE_TYPES}
                    disabled={!hasCarLicense}
                    className="@xl:col-span-6"
                  />
                  <DateField control={control} name="licenseIssuedAt" label="วันที่ออกใบขับขี่" className="@xl:col-span-5" />
                  <DateField control={control} name="licenseExpiresAt" label="วันที่ใบขับขี่หมดอายุ" className="@xl:col-span-5" />
                </div>
              </FormSection>
            </div>

            <div className="grid gap-4 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <FormSection id="work" icon={Briefcase} title="ประวัติการทำงาน (ล่าสุด)">
                <div className={GRID_WORK}>
                  <TextField
                    control={control}
                    name="lastEmployer"
                    label="ชื่อหน่วยงานที่ทำงานล่าสุด"
                    placeholder="กรอกชื่อหน่วยงาน"
                    className="@2xl:col-span-6"
                  />
                  <TextField
                    control={control}
                    name="lastPosition"
                    label="ตำแหน่งงานล่าสุด"
                    placeholder="กรอกตำแหน่งงาน"
                    className="@2xl:col-span-5"
                  />
                  <NumberField control={control} name="lastSalary" label="เงินเดือน (บาท)" decimal className="@2xl:col-span-4" />
                  <TextField
                    control={control}
                    name="lastWorkDuration"
                    label="ระยะเวลาทำงาน (ปี)"
                    placeholder="เช่น 1 ปี 6 เดือน"
                    className="@2xl:col-span-5"
                  />
                  <SelectField
                    control={control}
                    name="leavingReason"
                    label="สาเหตุที่ออก"
                    options={LEAVING_REASONS}
                    placeholder="-- เลือกสาเหตุ --"
                    className="@2xl:col-span-4"
                  />
                </div>
              </FormSection>

              <FormSection id="contact" icon={Phone} title="การติดต่อฉุกเฉิน">
                <div className={GRID_CONTACT}>
                  <SelectField
                    control={control}
                    name="emergencyContactRelation"
                    label="ความสัมพันธ์"
                    options={EMERGENCY_RELATIONS}
                    placeholder="-- เลือกความสัมพันธ์ --"
                  />
                  <TextField
                    control={control}
                    name="emergencyContactName"
                    label="ผู้ติดต่อฉุกเฉิน"
                    placeholder="กรอกชื่อ-นามสกุล"
                  />
                  <TextField
                    control={control}
                    name="emergencyContactPhone"
                    label="โทรศัพท์"
                    placeholder="กรอกเบอร์โทรศัพท์"
                    icon={Phone}
                    type="tel"
                    inputMode="tel"
                  />
                  <TextField control={control} name="livingWith" label="ปัจจุบันพักอยู่กับ" placeholder="เช่น บิดามารดา" />
                  <TextField
                    control={control}
                    name="residencePhone"
                    label="โทรศัพท์ที่พัก"
                    placeholder="กรอกเบอร์โทร"
                    type="tel"
                    inputMode="tel"
                  />
                  <TextField control={control} name="jobSource" label="ทราบข่าวรับสมัครจาก" placeholder="เช่น Facebook" />
                </div>
              </FormSection>
            </div>

            <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_auto] 2xl:items-end">
              <FormSection id="consent" icon={FileText} title="เอกสารและความยินยอม">
                <ol className="space-y-2.5">
                  {CONSENT_ITEMS.map((item, i) => (
                    <ConsentRow
                      key={item.field}
                      control={control}
                      name={item.field}
                      index={i + 1}
                      text={item.text}
                      publicMode={publicMode}
                    />
                  ))}
                </ol>
                {publicMode && (
                  <div className="space-y-2 pt-3">
                    <p className="text-sm leading-relaxed">
                      หากต้องการดำเนินการตรวจประวัติอาชญากรรมด้วยตนเอง โปรดใช้ระบบภายนอกผ่านปุ่มด้านล่าง
                    </p>
                    <a
                      href="https://crd.go.th/crd-service-1/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center gap-2.5 rounded-t-lg bg-tint-blue px-4 py-2.5 text-left text-primary transition-colors hover:bg-tint-blue/80 focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <ExternalLink className="size-5 shrink-0" aria-hidden="true" />
                      กดที่นี่เพื่อดำเนินการตรวจประวัติอาชญากรรม
                    </a>
                  </div>
                )}
              </FormSection>

              <FormSection id="declaration" icon={FileText} title="คำรับรองและลายมือชื่อผู้สมัคร">
                <p className="text-sm leading-7 indent-8">
                  ข้าพเจ้าขอรับรองว่า ข้อความที่กล่าวไว้ข้างต้นทั้งหมดนี้ เป็นความจริงทุกประการ
                  หากตรวจพบภายหลังว่าข้อมูลใดไม่ตรงกับความจริง ข้าพเจ้ายินยอมให้บริษัทเลิกจ้างได้ทันที
                  โดยข้าพเจ้าจะไม่เรียกร้องสิทธิประโยชน์ใด ๆ
                  และยินยอมให้บริษัทใช้ข้อมูลของข้าพเจ้าเพื่อประโยชน์ในการสมัครงานเท่านั้น
                </p>
                <div className="mt-4 grid gap-3 @md:grid-cols-2">
                  <TextField control={control} name="applicantSignature" label="ลงชื่อผู้สมัคร" placeholder="กรอกชื่อผู้สมัคร" />
                  <DateField control={control} name="signatureDate" label="วันที่ลงลายมือชื่อ" />
                </div>
              </FormSection>

              <div className={publicMode ? "flex justify-end" : "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end"}>
                {!publicMode && (
                  <>
                    <Link href="/applicants" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 px-4")}>
                      <X />
                      ยกเลิก
                    </Link>
                    <ResetButton
                      onConfirm={() => {
                        form.reset()
                        clearSelectedFiles()
                        setDocumentCheckCarLicenseType(initialDocumentCheckCarLicenseType)
                      }}
                      disabled={pending || ocrPending}
                    />
                  </>
                )}
                {!publicMode && canSaveDraft && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={pending || ocrPending}
                    onClick={() => save("draft")}
                    className="h-10 border-primary px-4 text-primary hover:bg-secondary hover:text-primary"
                  >
                    <Save />
                    บันทึกร่าง
                  </Button>
                )}
                <Button
                  type="submit"
                  size="lg"
                  disabled={pending || ocrPending}
                  className={cn(
                    "h-10 px-4",
                    publicMode && "public-application-submit bg-brand-navy text-primary-foreground",
                  )}
                >
                  <Save />
                  {pending ? "กำลังบันทึก..." : "บันทึกใบสมัคร"}
                </Button>
              </div>
            </div>
          </div>
          {publicMode && (
            <aside
              className={cn(
                publicView === "form" &&
                  "hidden min-[90rem]:sticky min-[90rem]:top-[calc(var(--public-header-height)+1rem)] min-[90rem]:block min-[90rem]:max-h-[calc(100svh-var(--public-header-height)-2rem)] min-[90rem]:overflow-y-auto",
              )}
            >
              <ApplicantLivePreview control={control} photoFile={documentChanges.applicantPhoto} />
            </aside>
          )}
        </div>
      </form>
    </RequiredFieldsProvider>
  )
}

function calculateAge(birthDate: string | undefined) {
  if (!birthDate) return ""
  const [year, month, day] = birthDate.split("-").map(Number)
  if (!year || !month || !day) return ""

  const birth = new Date(year, month - 1, day)
  if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) return ""

  const today = new Date()
  let age = today.getFullYear() - year
  if (today.getMonth() < month - 1 || (today.getMonth() === month - 1 && today.getDate() < day)) age -= 1
  return age >= 0 ? String(age) : ""
}

function CheckboxGroup({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className={cn("min-w-0 space-y-1.5", className)}>
      <p className="text-[0.8rem] leading-snug font-semibold">{label}</p>
      <div className="flex min-h-8 flex-wrap items-center gap-x-5 gap-y-1">{children}</div>
    </div>
  )
}

function ConsentRow({
  control,
  name,
  index,
  text,
  publicMode,
}: {
  control: Control<ApplicantFormInput, unknown, ApplicantInput>
  name: (typeof CONSENT_ITEMS)[number]["field"]
  index: number
  text: string
  publicMode: boolean
}) {
  const selectId = `${name}-select`
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <li
          className={cn(
            "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2",
            !publicMode && "@2xl:grid-cols-[auto_minmax(0,1fr)_11rem] @2xl:items-center",
          )}
        >
          <Checkbox
            id={name}
            checked={field.value === "ยินยอม"}
            onCheckedChange={(checked) => field.onChange(checked ? "ยินยอม" : "")}
            aria-label={`ยินยอมข้อ ${index}`}
            aria-invalid={fieldState.invalid}
            aria-required={publicMode}
            className="mt-0.5 @2xl:mt-0"
          />
          <label htmlFor={name} className="text-sm leading-relaxed">
            <span className="font-semibold">{index}. </span>
            {text}
            {publicMode && <span className="text-destructive" aria-hidden="true"> *</span>}
          </label>
          {publicMode && <FieldError errors={[fieldState.error]} className="col-start-2 text-xs" />}
          {!publicMode && (
            <div className="col-start-2 @2xl:col-start-3">
              <NativeSelect
                id={selectId}
                name={field.name}
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                aria-label={`ความยินยอมข้อ ${index}`}
                aria-invalid={fieldState.invalid}
                className={cn("w-full", field.value === "" && "[&_select]:text-muted-foreground")}
              >
                <NativeSelectOption value="">-- เลือก --</NativeSelectOption>
                {field.value !== "" && !(CONSENT_OPTIONS as readonly string[]).includes(field.value) && (
                  <NativeSelectOption value={field.value}>{field.value}</NativeSelectOption>
                )}
                {CONSENT_OPTIONS.map((o) => (
                  <NativeSelectOption key={o} value={o}>
                    {o}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldError errors={[fieldState.error]} className="text-xs" />
            </div>
          )}
        </li>
      )}
    />
  )
}

function ResetButton({ onConfirm, disabled }: { onConfirm: () => void; disabled?: boolean }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            type="button"
            size="lg"
            disabled={disabled}
            className="h-10 bg-brand-orange px-4 text-primary-foreground hover:bg-brand-orange-dark"
          />
        }
      >
        <RotateCcw />
        ล้างข้อมูล
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>ล้างข้อมูล</AlertDialogTitle>
          <AlertDialogDescription>
            ข้อมูลที่กรอกแต่ยังไม่ได้บันทึกจะกลับเป็นค่าเดิมทั้งหมด ต้องการล้างข้อมูลใช่ไหม
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            ล้างข้อมูล
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}