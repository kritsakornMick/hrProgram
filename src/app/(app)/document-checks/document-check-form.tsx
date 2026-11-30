"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { CheckCircle2, Eye, FileCheck2, Paperclip, Save, UserCheck, UserRound, X } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { createDocumentCheck, updateDocumentCheck } from "./actions"
import {
  CAR_LICENSE_TYPES,
  documentCheckSchema,
  PHOTO_ALLOWED_MIME_TYPES,
  validatePhotoFile,
  type DocumentCheckInput,
} from "./schema"

export type ApplicantOption = {
  id: number
  fullNameTh: string
  position: string | null
  appliedAtLabel: string
}

export type StaffOption = {
  id: number
  code: string | null
  name: string
  position: string | null
}

type Props = {
  documentCheckId?: number
  defaultValues: DocumentCheckInput
  applicants: ApplicantOption[]
  staffList: StaffOption[]
  existingPhotoUrl?: string | null
  existingPhotoName?: string | null
  onPhotoFileChange?: (file: File | null) => void
}

const CHECKLIST_ITEMS = [
  { no: 1, name: "hasPhoto", label: "รูปถ่าย", attachmentLabel: "แนบรูปถ่าย" },
  { no: 2, name: "hasIdCard", label: "บัตร ปชช", attachmentLabel: "แนบสำเนาบัตร" },
  { no: 3, name: "hasHouseRegistration", label: "ทะเบียนบ้าน", attachmentLabel: "แนบทะเบียนบ้าน" },
  { no: 4, name: "hasEducationCert", label: "วุฒิการศึกษา", attachmentLabel: "แนบสำเนาวุฒิ" },
  { no: 5, name: "hasCarLicense", label: "ใบขับขี่รถยนต์", attachmentLabel: "แนบใบขับขี่รถยนต์" },
  { no: 6, name: "hasMotorcycleLicense", label: "ใบขับขี่มอเตอร์ไซต์", attachmentLabel: "แนบใบขับขี่มอเตอร์ไซต์" },
  { no: 7, name: "hasDisabilityCard", label: "บัตรคนพิการ", attachmentLabel: "แนบบัตรคนพิการ" },
  { no: 8, name: "hasMilitaryDoc", label: "บัตรผ่านเกณฑ์ทหาร", attachmentLabel: "แนบเอกสารทหาร" },
  { no: 9, name: "hasOther", label: "อื่นๆ", attachmentLabel: "เอกสารเพิ่มเติม" },
] as const

export function DocumentCheckForm({
  documentCheckId,
  defaultValues,
  applicants,
  staffList,
  existingPhotoUrl = null,
  existingPhotoName = null,
  onPhotoFileChange,
}: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null)
  const [photoObjectUrl, setPhotoObjectUrl] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  const form = useForm<DocumentCheckInput>({
    resolver: zodResolver(documentCheckSchema),
    defaultValues,
  })

  const selectedApplicantId = useWatch({ control: form.control, name: "applicantId" })
  const selectedStaffId = useWatch({ control: form.control, name: "checkedById" })
  const hasPhoto = useWatch({ control: form.control, name: "hasPhoto" })
  const hasCarLicense = useWatch({ control: form.control, name: "hasCarLicense" })

  const selectedApplicant = applicants.find((a) => String(a.id) === selectedApplicantId)
  const selectedStaff = staffList.find((s) => String(s.id) === selectedStaffId)
  const previewUrl = photoObjectUrl ?? existingPhotoUrl
  const previewTitle = selectedPhoto
    ? selectedPhoto.name
    : existingPhotoName ?? "รูปถ่ายที่มีอยู่แล้วในระบบ"

  useEffect(() => {
    return () => {
      if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl)
    }
  }, [photoObjectUrl])

  function handleSelectPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const errorMsg = validatePhotoFile(file)
    if (errorMsg) {
      setPhotoError(errorMsg)
      e.target.value = ""
      return
    }

    if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl)
    const nextUrl = URL.createObjectURL(file)
    setPhotoError(null)
    setSelectedPhoto(file)
    setPhotoObjectUrl(nextUrl)
    form.setValue("hasPhoto", true, { shouldDirty: true })
    onPhotoFileChange?.(file)
  }

  function handleClearSelectedPhoto() {
    if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl)
    setPhotoObjectUrl(null)
    setSelectedPhoto(null)
    setPhotoError(null)
    if (!existingPhotoUrl) {
      setIsPreviewOpen(false)
    }
    onPhotoFileChange?.(null)
  }

  function onSubmit(values: DocumentCheckInput) {
    startTransition(async () => {
      const result = documentCheckId
        ? await updateDocumentCheck(documentCheckId, values)
        : await createDocumentCheck(values)
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof DocumentCheckInput, { message: messages[0] })
        }
        return
      }
      toast.success(result.message)
      router.push("/document-checks")
    })
  }

  return (
    <>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-6">
        <Card className="overflow-hidden pt-0">
          <div className="flex items-center gap-2.5 bg-primary px-6 py-3.5 text-primary-foreground">
            <UserRound className="size-5 shrink-0" />
            <h2 className="font-semibold">ข้อมูลแบบตรวจและผู้สมัครงาน</h2>
          </div>
          <CardContent className="pt-6">
            <FieldGroup className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="checkNo">เลขที่แบบตรวจ</FieldLabel>
                <Input
                  id="checkNo"
                  value={documentCheckId ? `DC-${String(documentCheckId).padStart(4, "0")}` : "(สร้างอัตโนมัติ)"}
                  readOnly
                  disabled
                />
              </Field>

              <Controller
                control={form.control}
                name="checkedAt"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="checkedAt">
                      วันที่ตรวจเอกสาร<span className="text-destructive">*</span>
                    </FieldLabel>
                    <Input id="checkedAt" type="date" aria-invalid={fieldState.invalid} {...field} />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Controller
                control={form.control}
                name="applicantId"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="applicantId">
                      เลขที่ผู้สมัคร / ชื่อผู้สมัคร<span className="text-destructive">*</span>
                    </FieldLabel>
                    <Select value={field.value || ""} onValueChange={field.onChange}>
                      <SelectTrigger id="applicantId" className="w-full" aria-invalid={fieldState.invalid}>
                        <SelectValue placeholder="เลือกผู้สมัครงาน" />
                      </SelectTrigger>
                      <SelectContent>
                        {applicants.map((applicant) => (
                          <SelectItem key={applicant.id} value={String(applicant.id)}>
                            #{applicant.id} — {applicant.fullNameTh}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Field>
                <FieldLabel htmlFor="applicantNameDisplay">คำนำหน้า-ชื่อ-สกุล (ไทย)</FieldLabel>
                <Input
                  id="applicantNameDisplay"
                  value={selectedApplicant?.fullNameTh ?? "-"}
                  readOnly
                  disabled
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="appliedAtDisplay">วันที่สมัคร</FieldLabel>
                <Input
                  id="appliedAtDisplay"
                  value={selectedApplicant?.appliedAtLabel ?? "-"}
                  readOnly
                  disabled
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="positionDisplay">ตำแหน่งงาน</FieldLabel>
                <Input
                  id="positionDisplay"
                  value={selectedApplicant?.position ?? "-"}
                  readOnly
                  disabled
                />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        <Card className="overflow-hidden pt-0">
          <div className="flex items-center gap-2.5 bg-primary px-6 py-3.5 text-primary-foreground">
            <FileCheck2 className="size-5 shrink-0" />
            <h2 className="font-semibold">รายการตรวจสอบเอกสารประกอบการสมัครงาน</h2>
          </div>
          <CardContent className="space-y-4 pt-6">
            <div className="divide-y divide-border rounded-lg border border-border">
              {CHECKLIST_ITEMS.map((item) => (
                <div
                  key={item.name}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                      {item.no}
                    </span>
                    <Controller
                      control={form.control}
                      name={item.name}
                      render={({ field }) => (
                        <label className="flex cursor-pointer items-center gap-2.5 select-none">
                          <Checkbox
                            checked={Boolean(field.value)}
                            onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                          />
                          <span className="font-medium">{item.label}</span>
                        </label>
                      )}
                    />
                  </div>

                  {item.no === 1 ? (
                    <div className="flex w-full flex-col items-start gap-2 pl-9 sm:w-auto sm:items-end sm:pl-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {(previewUrl || hasPhoto) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={pending || !previewUrl}
                            onClick={() => setIsPreviewOpen(true)}
                            title={previewUrl ? "ดูรูปถ่าย" : "ยังไม่มีไฟล์รูปถ่ายในระบบ"}
                          >
                            <Eye className="size-3.5" />
                            ดูรูปถ่าย
                          </Button>
                        )}

                        <label
                          className={`${buttonVariants({ variant: "outline", size: "sm" })} cursor-pointer`}
                        >
                          <Paperclip className="size-3.5" />
                          <span>{previewUrl ? "แนบรูปใหม่" : item.attachmentLabel}</span>
                          <input
                            type="file"
                            accept={PHOTO_ALLOWED_MIME_TYPES.join(",")}
                            className="sr-only"
                            disabled={pending}
                            onChange={handleSelectPhoto}
                          />
                        </label>

                        {selectedPhoto && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={pending}
                            onClick={handleClearSelectedPhoto}
                          >
                            <X className="size-3.5" />
                            ยกเลิกรูปที่เลือก
                          </Button>
                        )}
                      </div>

                      {previewUrl && (
                        <div className="flex max-w-full items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2">
                          <button
                            type="button"
                            onClick={() => setIsPreviewOpen(true)}
                            className="shrink-0 cursor-pointer rounded border border-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            aria-label="เปิดดูภาพพรีวิวขนาดใหญ่"
                          >
                            <Image
                              src={previewUrl}
                              alt="รูปถ่ายผู้สมัคร"
                              width={56}
                              height={56}
                              unoptimized
                              className="size-14 rounded object-cover"
                            />
                          </button>
                          <div className="min-w-0 text-xs">
                            <p className="truncate font-medium">{previewTitle}</p>
                            <p className="text-muted-foreground">
                              {selectedPhoto
                                ? `${(selectedPhoto.size / 1024).toFixed(0)} KB · รูปใหม่ (รอเชื่อมบันทึกไฟล์)`
                                : "รูปที่มีอยู่แล้วในระบบ · กดปุ่มดูรูปถ่ายเพื่อขยาย"}
                            </p>
                          </div>
                        </div>
                      )}

                      {photoError && <p className="text-xs text-destructive">{photoError}</p>}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 pl-9 sm:pl-0">
                      {item.name === "hasCarLicense" && (
                        <Controller
                          control={form.control}
                          name="carLicenseType"
                          render={({ field, fieldState }) => (
                            <Field data-invalid={fieldState.invalid} className="w-full sm:w-56">
                              <Select
                                value={field.value || ""}
                                onValueChange={field.onChange}
                                disabled={!hasCarLicense}
                              >
                                <SelectTrigger aria-invalid={fieldState.invalid} className="w-full">
                                  <SelectValue placeholder="เลือกชนิดใบขับขี่" />
                                </SelectTrigger>
                                <SelectContent>
                                  {CAR_LICENSE_TYPES.map((type) => (
                                    <SelectItem key={type} value={type}>
                                      {type}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FieldError errors={[fieldState.error]} />
                            </Field>
                          )}
                        />
                      )}

                      <span className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-border bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground">
                        <Paperclip className="size-3.5" />
                        {item.attachmentLabel} (รองรับในขั้นถัดไป)
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <Controller
              control={form.control}
              name="comment"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="comment">รายละเอียดเพิ่มเติม / ความคิดเห็น</FieldLabel>
                  <Textarea
                    id="comment"
                    rows={3}
                    placeholder="ระบุรายละเอียดเอกสารอื่นๆ หรือหมายเหตุการตรวจเอกสาร..."
                    aria-invalid={fieldState.invalid}
                    {...field}
                  />
                  <FieldDescription>หากเลือกข้อ 9 (อื่นๆ) กรุณาระบุรายละเอียดเอกสารในช่องนี้</FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </CardContent>
        </Card>

        <Card className="overflow-hidden pt-0">
          <div className="flex items-center gap-2.5 bg-primary px-6 py-3.5 text-primary-foreground">
            <UserCheck className="size-5 shrink-0" />
            <h2 className="font-semibold">สรุปผลการตรวจและผู้ตรวจ</h2>
          </div>
          <CardContent className="space-y-5 pt-6">
            <Controller
              control={form.control}
              name="isComplete"
              render={({ field }) => (
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-tint-green p-4 select-none">
                  <Checkbox
                    checked={Boolean(field.value)}
                    onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                  />
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-primary">
                      <CheckCircle2 className="size-4" />
                      ตรวจเอกสารครบถ้วนแล้ว
                    </div>
                    <p className="text-xs text-muted-foreground">
                      ยืนยันว่าผู้สมัครส่งเอกสารประกอบการสมัครงานครบถ้วนและพร้อมเข้าสู่ขั้นตอนสัมภาษณ์งาน
                    </p>
                  </div>
                </label>
              )}
            />

            <FieldGroup className="grid gap-5 md:grid-cols-2">
              <Controller
                control={form.control}
                name="checkedById"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="checkedById">ผู้ตรวจเอกสาร (รหัสพนักงาน)</FieldLabel>
                    <Select value={field.value || ""} onValueChange={field.onChange}>
                      <SelectTrigger id="checkedById" className="w-full" aria-invalid={fieldState.invalid}>
                        <SelectValue placeholder="เลือกพนักงานผู้ตรวจ" />
                      </SelectTrigger>
                      <SelectContent>
                        {staffList.map((staff) => (
                          <SelectItem key={staff.id} value={String(staff.id)}>
                            {staff.code ? `${staff.code} — ` : ""}
                            {staff.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Field>
                <FieldLabel htmlFor="staffNameDisplay">ชื่อพนักงานผู้ตรวจ</FieldLabel>
                <Input
                  id="staffNameDisplay"
                  value={
                    selectedStaff
                      ? `${selectedStaff.name}${selectedStaff.position ? ` (${selectedStaff.position})` : ""}`
                      : "-"
                  }
                  readOnly
                  disabled
                />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Link
            href="/document-checks"
            className={buttonVariants({
              className: "min-w-28 !bg-destructive text-primary-foreground hover:!bg-destructive/90",
            })}
          >
            <X />
            ยกเลิก
          </Link>
          <Button type="submit" disabled={pending} className="min-w-28">
            <Save />
            {pending ? "กำลังบันทึก..." : "บันทึก"}
          </Button>
        </div>
      </form>

      {isPreviewOpen && previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="พรีวิวรูปถ่ายผู้สมัคร"
          onClick={() => setIsPreviewOpen(false)}
        >
          <Card
            className="w-full max-w-lg overflow-hidden py-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border bg-card px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold">พรีวิวรูปถ่ายผู้สมัคร</h3>
                <p className="truncate text-xs text-muted-foreground">{previewTitle}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setIsPreviewOpen(false)}
                aria-label="ปิดหน้าต่างพรีวิวรูปถ่าย"
              >
                <X className="size-4" />
              </Button>
            </div>
            <CardContent className="flex flex-col items-center gap-4 p-4">
              <div className="flex max-h-[65vh] w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40 p-2">
                <Image
                  src={previewUrl}
                  alt="ตัวอย่างขนาดใหญ่ของรูปถ่ายผู้สมัคร"
                  width={480}
                  height={480}
                  unoptimized
                  className="max-h-[60vh] w-auto rounded object-contain"
                />
              </div>
              <div className="flex w-full justify-end">
                <Button type="button" variant="outline" size="sm" onClick={() => setIsPreviewOpen(false)}>
                  ปิดหน้าต่าง
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  )
}