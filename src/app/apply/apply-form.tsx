"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { CheckCircle2, Loader2, ScanText, Send, TriangleAlert } from "lucide-react"
import { useRef, useState, useTransition } from "react"
import { Controller, useForm, useWatch, type Control } from "react-hook-form"
import { toast } from "sonner"
import {
  CONSENT_ITEMS,
  CONSENT_OPTIONS,
  EDUCATION_LEVELS,
  EMERGENCY_RELATIONS,
  ETHNICITIES,
  LEAVING_REASONS,
  CAR_LICENSE_TYPES,
  MARITAL_STATUSES,
  MILITARY_STATUSES,
  NAME_TITLES,
  NATIONALITIES,
  POSITIONS,
  PROVINCES,
  RELIGIONS,
} from "@/app/(app)/applicants/options"
import { isRequiredField } from "@/app/(app)/applicants/schema"
import { ATTACHMENT_SLOTS, type AttachmentSlot } from "@/app/(app)/document-checks/attachments"
import {
  CheckboxField,
  DateField,
  NumberField,
  RequiredFieldsProvider,
  SelectField,
  TextareaField,
  TextField,
} from "@/components/form/fields"
import { Button } from "@/components/ui/button"
import { FieldError } from "@/components/ui/field"
import { todayInputValue } from "@/lib/dates"
import { ageOn } from "@/lib/format"
import { runAction } from "@/lib/run-action"
import { isImageType } from "@/lib/upload-rules"
import { cn } from "@/lib/utils"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { submitApplication, uploadApplicationFile } from "./actions"
import { ApplyAttachment, type PickedFile } from "./apply-attachment"
import { ID_CARD_FIELD_LABELS, ID_CARD_FIELDS, parseThaiIdCard, type IdCardField } from "./id-card-ocr"
import { readIdCardText, type OcrProgress } from "./id-card-ocr-runner"
import { emptyPublicApply, publicApplySchema, type PublicApplyFormInput, type PublicApplyInput } from "./schema"

/*
 * ฟอร์มสมัครงานสำหรับผู้สมัคร (หน้าสาธารณะ /apply) หน้าเดียว เรียงหัวข้อตามแบบฟอร์มกระดาษของ HR
 * 1. แนบเอกสาร (9 ช่องเดียวกับหน้าตรวจเอกสาร) → ช่วยติ๊ก/กรอกบางช่องให้
 * 2. ข้อมูลส่วนตัว ที่อยู่ ครอบครัว การศึกษา ความสามารถ งานล่าสุด ผู้ติดต่อฉุกเฉิน
 * 3. ประวัติต้องโทษ ความยินยอม รับรองข้อมูล แล้วส่ง
 * ส่งแล้ว: ส่งใบสมัคร (submitApplication) แล้วส่งไฟล์ทีละช่อง (uploadApplicationFile) จากนั้นแสดงเลขอ้างอิง
 * ช่วยกรอกให้:
 * - แนบรูปบัตรประชาชน → อ่านตัวอักษร (OCR ในเบราว์เซอร์) แล้วเติมเฉพาะช่องที่ยังว่าง ช่องที่เติมมีป้ายให้ตรวจ
 *   (id-card-ocr.ts แยกข้อความ, id-card-ocr-runner.ts เรียก OCR)
 * - แนบใบขับขี่ = ติ๊กมีใบขับขี่, วันเกิด = อายุ
 */

type Picked = Partial<Record<AttachmentKind, PickedFile>>
type Done = { reference: string; failed: string[] }
type OcrState =
  | { status: "idle" }
  | { status: "pdf" }
  | { status: "running"; progress: OcrProgress | null }
  | { status: "done"; filled: IdCardField[]; skipped: IdCardField[]; text: string }
  | { status: "failed" }

const PHOTO_SLOT = ATTACHMENT_SLOTS.find((s) => s.kind === "PHOTO") as AttachmentSlot
const DOCUMENT_SLOTS = ATTACHMENT_SLOTS.filter((s) => s.kind !== "PHOTO")
/** ต้องแนบบัตรประชาชนทุกครั้ง (ใช้ยืนยันตัวตน) */
const REQUIRED_KINDS: AttachmentKind[] = ["ID_CARD"]

export function ApplyForm() {
  const [pending, startTransition] = useTransition()
  const [files, setFiles] = useState<Picked>({})
  const [missingFiles, setMissingFiles] = useState<AttachmentKind[]>([])
  const [progress, setProgress] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)

  const form = useForm<PublicApplyFormInput, unknown, PublicApplyInput>({
    resolver: zodResolver(publicApplySchema),
    // วันที่สมัครไม่ได้ให้กรอก (server ใส่วันนี้เองเสมอ) ใส่ไว้ให้ผ่านกติกาช่องบังคับฝั่ง browser
    defaultValues: { ...emptyPublicApply, appliedAt: todayInputValue() },
  })
  const { control } = form
  const [birthDate, hasCarLicense, hasCriminalRecord, maritalStatus] = useWatch({
    control,
    name: ["birthDate", "hasCarLicense", "hasCriminalRecord", "maritalStatus"],
  })
  const age = ageOn(birthDate ?? "")
  const [ocr, setOcr] = useState<OcrState>({ status: "idle" })
  const [ocrFilled, setOcrFilled] = useState<ReadonlySet<IdCardField>>(new Set())
  // เปลี่ยน/เอารูปบัตรออกระหว่างอ่าน → ทิ้งผลของรูปเก่า
  const ocrRun = useRef(0)

  /** ป้ายใต้ช่องที่เติมจากรูปบัตร */
  const ocrHint = (name: IdCardField) =>
    ocrFilled.has(name) ? (
      <span className="inline-flex items-center gap-1 text-brand-orange">
        <ScanText className="size-3.5" aria-hidden />
        อ่านจากรูปบัตร กรุณาตรวจ
      </span>
    ) : undefined

  async function readIdCard(file: File) {
    const run = ++ocrRun.current
    if (!isImageType(file.type)) {
      setOcr({ status: "pdf" })
      return
    }
    setOcr({ status: "running", progress: null })
    try {
      const today = todayInputValue()
      const text = await readIdCardText(
        file,
        (firstPass) => !parseThaiIdCard(firstPass, today).nationalId,
        (progress) => {
          if (run === ocrRun.current) setOcr({ status: "running", progress })
        },
      )
      if (run !== ocrRun.current) return
      const data = parseThaiIdCard(text, today)
      const filled: IdCardField[] = []
      const skipped: IdCardField[] = []
      for (const name of ID_CARD_FIELDS) {
        const value = data[name]
        if (!value) continue
        // ไม่ทับช่องที่ผู้สมัครกรอกเองแล้ว
        if (form.getValues(name)) {
          if (form.getValues(name) !== value) skipped.push(name)
          continue
        }
        form.setValue(name, value, { shouldDirty: true, shouldValidate: true })
        filled.push(name)
      }
      setOcrFilled((prev) => new Set([...prev, ...filled]))
      setOcr({ status: "done", filled, skipped, text })
    } catch {
      if (run === ocrRun.current) setOcr({ status: "failed" })
    }
  }

  function pickFile(kind: AttachmentKind, value: PickedFile | null) {
    setFiles((prev) => {
      const next = { ...prev }
      if (value) next[kind] = value
      else delete next[kind]
      return next
    })
    if (value) setMissingFiles((prev) => prev.filter((k) => k !== kind))
    // แนบใบขับขี่ = มีใบขับขี่แน่นอน ติ๊กให้เลย
    if (value && kind === "CAR_LICENSE") form.setValue("hasCarLicense", true, { shouldDirty: true })
    if (value && kind === "MOTORCYCLE_LICENSE") form.setValue("hasMotorcycleLicense", true, { shouldDirty: true })
    if (kind === "ID_CARD") {
      if (value) void readIdCard(value.file)
      else {
        ocrRun.current++
        setOcr({ status: "idle" })
      }
    }
  }

  function onSubmit(data: PublicApplyInput) {
    const missing = REQUIRED_KINDS.filter((kind) => !files[kind])
    setMissingFiles(missing)
    if (missing.length) {
      toast.error("กรุณาแนบรูปบัตรประชาชน")
      document.getElementById("attachments")?.scrollIntoView({ behavior: "smooth" })
      return
    }

    startTransition(async () => {
      setProgress("กำลังส่งใบสมัคร…")
      const result = await runAction(() => submitApplication(data))
      if (!result.ok) {
        setProgress(null)
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof PublicApplyInput, { message: messages[0] }, { shouldFocus: true })
        }
        return
      }
      if (!result.data) return

      // ส่งไฟล์ทีละช่อง (ขนาดต่อครั้งไม่เกินที่ server รับ) ช่องที่ส่งไม่สำเร็จแจ้งไว้ในหน้าสุดท้าย
      const failed: string[] = []
      const slots = ATTACHMENT_SLOTS.filter((s) => files[s.kind])
      for (const [index, slot] of slots.entries()) {
        setProgress(`กำลังส่งไฟล์ ${index + 1}/${slots.length}: ${slot.label}`)
        const picked = files[slot.kind]
        if (!picked) continue
        const formData = new FormData()
        formData.set("file", picked.file)
        const upload = await runAction(() => uploadApplicationFile(result.data!.uploadToken, slot.kind, formData))
        if (!upload.ok) failed.push(slot.label)
      }
      setProgress(null)
      setDone({ reference: result.data.reference, failed })
      window.scrollTo({ top: 0 })
    })
  }

  if (done) return <DoneView done={done} />

  return (
    <form
      method="post"
      onSubmit={form.handleSubmit(onSubmit, () => toast.error("กรุณาตรวจสอบช่องที่มีข้อความสีแดง"))}
      noValidate
      className="space-y-5"
    >
      <RequiredFieldsProvider isRequired={isRequiredField}>
        {/* ตำแหน่ง + รูปถ่าย */}
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <SelectField control={control} name="position" label="ตำแหน่งที่สมัคร" options={POSITIONS} placeholder="-- เลือกตำแหน่ง --" />
            <NumberField control={control} name="expectedSalary" label="เงินเดือนที่ต้องการ (บาท)" decimal />
            <p className="text-sm text-muted-foreground sm:col-span-2">
              ช่องที่มี <span className="text-destructive">*</span> ต้องกรอก ช่องอื่นกรอกเท่าที่มี
            </p>
          </div>
          <ApplyAttachment
            slot={PHOTO_SLOT}
            variant="photo"
            value={files.PHOTO ?? null}
            onChange={(v) => pickFile("PHOTO", v)}
            disabled={pending}
          />
        </div>

        <Section id="attachments" title="แนบเอกสาร" note="แนบรูปบัตรประชาชนแล้วระบบช่วยกรอกข้อมูลส่วนตัวและที่อยู่ให้">
          <OcrNotice state={ocr} />
          <div className="grid gap-3 sm:grid-cols-2">
            {DOCUMENT_SLOTS.map((slot) => (
              <ApplyAttachment
                key={slot.kind}
                slot={slot}
                value={files[slot.kind] ?? null}
                onChange={(v) => pickFile(slot.kind, v)}
                required={REQUIRED_KINDS.includes(slot.kind)}
                error={missingFiles.includes(slot.kind) ? "กรุณาแนบไฟล์นี้" : undefined}
                disabled={pending}
              />
            ))}
          </div>
        </Section>

        <Section title="1. ข้อมูลส่วนตัว">
          <div className="grid gap-4 sm:grid-cols-6">
            <SelectField control={control} name="titleTh" description={ocrHint("titleTh")} label="คำนำหน้า" options={NAME_TITLES.map((t) => t.th)} placeholder="-- เลือก --" className="sm:col-span-2" />
            <TextField control={control} name="firstNameTh" description={ocrHint("firstNameTh")} label="ชื่อ (ไทย)" className="sm:col-span-2" />
            <TextField control={control} name="lastNameTh" description={ocrHint("lastNameTh")} label="นามสกุล (ไทย)" className="sm:col-span-2" />
            <TextField control={control} name="firstNameEn" description={ocrHint("firstNameEn")} label="ชื่อ (อังกฤษ)" className="sm:col-span-3" />
            <TextField control={control} name="lastNameEn" description={ocrHint("lastNameEn")} label="นามสกุล (อังกฤษ)" className="sm:col-span-3" />
            <TextField control={control} name="nationalId" description={ocrHint("nationalId")} label="เลขบัตรประชาชน" inputMode="numeric" maxLength={13} placeholder="ตัวเลข 13 หลัก" className="sm:col-span-2" />
            <DateField control={control} name="idCardIssuedAt" description={ocrHint("idCardIssuedAt")} label="วันออกบัตร" className="sm:col-span-2" />
            <DateField control={control} name="idCardExpiresAt" description={ocrHint("idCardExpiresAt")} label="วันบัตรหมดอายุ" className="sm:col-span-2" />
            <DateField control={control} name="birthDate" description={ocrHint("birthDate")} label="วันเกิด" className="sm:col-span-2" />
            <div className="flex flex-col gap-1.5 sm:col-span-1">
              <span className="text-[0.8rem] font-semibold">อายุ</span>
              <span className="flex h-9 items-center rounded-md bg-muted px-3 text-sm" aria-live="polite">
                {age === null ? "-" : `${age} ปี`}
              </span>
            </div>
            <NumberField control={control} name="weightKg" label="น้ำหนัก (กก.)" decimal className="sm:col-span-1" />
            <NumberField control={control} name="heightCm" label="ส่วนสูง (ซม.)" decimal className="sm:col-span-2" />
            <SelectField control={control} name="ethnicity" label="เชื้อชาติ" options={ETHNICITIES} className="sm:col-span-2" />
            <SelectField control={control} name="nationality" label="สัญชาติ" options={NATIONALITIES} className="sm:col-span-2" />
            <SelectField control={control} name="religion" description={ocrHint("religion")} label="ศาสนา" options={RELIGIONS} placeholder="-- เลือก --" className="sm:col-span-2" />
          </div>
        </Section>

        <Section title="2. ที่อยู่ที่ติดต่อได้">
          <div className="grid gap-4 sm:grid-cols-6">
            <TextField control={control} name="addressNo" description={ocrHint("addressNo")} label="บ้านเลขที่" className="sm:col-span-2" />
            <TextField control={control} name="moo" description={ocrHint("moo")} label="หมู่" className="sm:col-span-1" />
            <TextField control={control} name="road" description={ocrHint("road")} label="ถนน / ซอย" className="sm:col-span-3" />
            <TextField control={control} name="subdistrict" description={ocrHint("subdistrict")} label="ตำบล / แขวง" className="sm:col-span-2" />
            <TextField control={control} name="district" description={ocrHint("district")} label="อำเภอ / เขต" className="sm:col-span-2" />
            <SelectField control={control} name="province" description={ocrHint("province")} label="จังหวัด" options={PROVINCES} placeholder="-- เลือกจังหวัด --" className="sm:col-span-2" />
            <TextField control={control} name="mobilePhone" label="โทรศัพท์มือถือ" type="tel" inputMode="tel" placeholder="08x-xxx-xxxx" className="sm:col-span-3" />
            <TextField control={control} name="homePhone" label="โทรศัพท์บ้าน" type="tel" inputMode="tel" className="sm:col-span-3" />
          </div>
        </Section>

        <Section title="3. ข้อมูลครอบครัวและราชการทหาร" note="ไม่บังคับ">
          <div className="grid gap-4 sm:grid-cols-6">
            <SelectField control={control} name="maritalStatus" label="สถานภาพ" options={MARITAL_STATUSES} placeholder="-- เลือก --" className="sm:col-span-2" />
            {maritalStatus === "สมรส" && (
              <>
                <TextField control={control} name="spouseName" label="ชื่อคู่สมรส" className="sm:col-span-2" />
                <TextField control={control} name="spousePhone" label="โทรศัพท์คู่สมรส" type="tel" inputMode="tel" className="sm:col-span-2" />
              </>
            )}
            <NumberField control={control} name="childrenCount" label="จำนวนบุตร (คน)" className="sm:col-span-2" />
            <SelectField control={control} name="militaryStatus" label="ราชการทหาร" options={MILITARY_STATUSES} placeholder="-- เลือก --" className="sm:col-span-4" />
            <TextField control={control} name="fatherName" label="ชื่อบิดา" className="sm:col-span-3" />
            <TextField control={control} name="motherName" label="ชื่อมารดา" className="sm:col-span-3" />
          </div>
        </Section>

        <Section title="4. ประวัติการศึกษาล่าสุด">
          <div className="grid gap-4 sm:grid-cols-6">
            <SelectField control={control} name="educationLevel" label="ระดับการศึกษา" options={EDUCATION_LEVELS} placeholder="-- เลือก --" className="sm:col-span-2" />
            <TextField control={control} name="lastInstitution" label="ชื่อสถานศึกษา" className="sm:col-span-4" />
            <TextField control={control} name="major" label="สาขาวิชา" className="sm:col-span-2" />
            <NumberField control={control} name="gpa" label="เกรดเฉลี่ย" decimal className="sm:col-span-2" />
            <TextField control={control} name="graduationYear" label="ปีที่จบ (พ.ศ.)" inputMode="numeric" maxLength={4} placeholder="เช่น 2565" className="sm:col-span-2" />
          </div>
        </Section>

        <Section title="5. ความสามารถพิเศษ">
          <div className="grid gap-4 sm:grid-cols-6">
            <div className="flex flex-col gap-2 sm:col-span-3">
              <span className="text-[0.8rem] font-semibold">คอมพิวเตอร์</span>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <CheckboxField control={control} name="canUseWord" label="Word" />
                <CheckboxField control={control} name="canUseExcel" label="Excel" />
                <CheckboxField control={control} name="canUsePowerpoint" label="PowerPoint" />
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:col-span-3">
              <span className="text-[0.8rem] font-semibold">ใบขับขี่</span>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <CheckboxField control={control} name="hasMotorcycleLicense" label="รถจักรยานยนต์" />
                <CheckboxField control={control} name="hasCarLicense" label="รถยนต์" />
              </div>
            </div>
            {hasCarLicense && (
              <>
                <SelectField control={control} name="carLicenseType" label="ชนิดใบขับขี่รถยนต์" options={CAR_LICENSE_TYPES} placeholder="-- เลือก --" className="sm:col-span-2" />
                <DateField control={control} name="licenseIssuedAt" label="วันออกใบขับขี่" className="sm:col-span-2" />
                <DateField control={control} name="licenseExpiresAt" label="วันใบขับขี่หมดอายุ" className="sm:col-span-2" />
              </>
            )}
            <TextField control={control} name="languageSkills" label="ภาษาอื่นที่ใช้ได้" placeholder="เช่น อังกฤษ, จีน" className="sm:col-span-6" />
          </div>
        </Section>

        <Section title="6. ประสบการณ์ทำงานล่าสุด" note="ไม่มีประสบการณ์ ข้ามได้">
          <div className="grid gap-4 sm:grid-cols-6">
            <TextField control={control} name="lastEmployer" label="ชื่อที่ทำงาน" className="sm:col-span-3" />
            <TextField control={control} name="lastPosition" label="ตำแหน่ง" className="sm:col-span-3" />
            <NumberField control={control} name="lastSalary" label="เงินเดือน (บาท)" decimal className="sm:col-span-2" />
            <TextField control={control} name="lastWorkDuration" label="ทำงานมานาน" placeholder="เช่น 2 ปี" className="sm:col-span-2" />
            <SelectField control={control} name="leavingReason" label="สาเหตุที่ออก" options={LEAVING_REASONS} placeholder="-- เลือก --" className="sm:col-span-2" />
          </div>
        </Section>

        <Section title="7. ผู้ติดต่อกรณีฉุกเฉิน">
          <div className="grid gap-4 sm:grid-cols-6">
            <TextField control={control} name="emergencyContactName" label="ชื่อ-สกุล" className="sm:col-span-2" />
            <SelectField control={control} name="emergencyContactRelation" label="ความสัมพันธ์" options={EMERGENCY_RELATIONS} placeholder="-- เลือก --" className="sm:col-span-2" />
            <TextField control={control} name="emergencyContactPhone" label="โทรศัพท์" type="tel" inputMode="tel" className="sm:col-span-2" />
            <TextField control={control} name="jobSource" label="ทราบข่าวรับสมัครจาก" placeholder="เช่น Facebook, เพื่อนแนะนำ" className="sm:col-span-6" />
          </div>
        </Section>

        <Section title="8. ประวัติการต้องโทษ">
          <Controller
            control={control}
            name="hasCriminalRecord"
            render={({ field }) => (
              <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
                <legend className="sr-only">เคยต้องโทษคดีอาญาหรือไม่</legend>
                <RadioOption name="hasCriminalRecord" checked={!field.value} onSelect={() => field.onChange(false)} label="ไม่เคยต้องโทษคดีอาญา" />
                <RadioOption name="hasCriminalRecord" checked={field.value} onSelect={() => field.onChange(true)} label="เคยต้องโทษ" />
              </fieldset>
            )}
          />
          {hasCriminalRecord && (
            <TextareaField control={control} name="criminalRecordDetail" label="ระบุคดีที่เคยต้องโทษ" required rows={2} className="mt-3" />
          )}
        </Section>

        <Section title="9. ความยินยอมให้ใช้ข้อมูลส่วนบุคคล">
          {/* TODO(HR): ข้อความแจ้งการเก็บข้อมูลส่วนบุคคล (PDPA) ฉบับจริงต้องให้บริษัท/ฝ่ายกฎหมายอนุมัติก่อนเปิดใช้งานจริง */}
          <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
            บริษัทใช้ข้อมูลในใบสมัครนี้เพื่อพิจารณารับเข้าทำงานเท่านั้น ข้าพเจ้ายินยอมให้บริษัทใช้ข้อมูลเพื่อวัตถุประสงค์ต่อไปนี้
          </p>
          <div className="space-y-3">
            {CONSENT_ITEMS.map((item, index) => (
              <ConsentQuestion key={item.field} control={control} field={item.field} text={`${index + 1}. ${item.text}`} />
            ))}
          </div>
        </Section>

        <div className="space-y-4 rounded-lg border border-border bg-muted/40 p-4">
          <CheckboxField
            control={control}
            name="certify"
            label="ข้าพเจ้าขอรับรองว่าข้อมูลทั้งหมดเป็นความจริง หากตรวจพบภายหลังว่าไม่เป็นความจริง ยินยอมให้บริษัทเลิกจ้างได้ทันที"
          />
          {/* ช่องดักบอต: คนมองไม่เห็นและกด Tab ไม่ถึง ถ้ามีค่าแปลว่าบอตกรอก */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label htmlFor="website">Website</label>
            <input id="website" tabIndex={-1} autoComplete="off" {...form.register("website")} />
          </div>
        </div>
      </RequiredFieldsProvider>

      <div className="flex flex-col items-center gap-2">
        <Button type="submit" size="lg" disabled={pending} className="h-12 w-full max-w-xs text-base">
          {pending ? <Loader2 className="animate-spin" /> : <Send />}
          {pending ? "กำลังส่ง…" : "ส่งใบสมัคร"}
        </Button>
        {progress && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {progress}
          </p>
        )}
      </div>
    </form>
  )
}

/** สถานะการอ่านรูปบัตรประชาชน (แสดงเหนือช่องแนบไฟล์) */
function OcrNotice({ state }: { state: OcrState }) {
  const box = "mb-3 flex gap-2 rounded-lg border p-3 text-sm"
  const labels = (fields: IdCardField[]) => fields.map((f) => ID_CARD_FIELD_LABELS[f]).join(", ")

  switch (state.status) {
    case "idle":
      return (
        <p className={cn(box, "border-border bg-muted/40 text-muted-foreground")}>
          <ScanText className="mt-0.5 size-4 shrink-0" aria-hidden />
          ถ่ายรูปบัตรด้านหน้าให้ตรง เต็มกรอบ ตัวอักษรชัด ไม่มีแสงสะท้อน ระบบจะอ่านแล้วกรอกให้ (รูปอ่านในเครื่องของคุณ ไม่ถูกส่งไปที่อื่น)
        </p>
      )
    case "running": {
      const progress = state.progress
      const text =
        !progress || progress.stage === "loading"
          ? "กำลังเตรียมตัวอ่าน (ครั้งแรกอาจใช้เวลาสักครู่)…"
          : `กำลังอ่านข้อมูลจากบัตร… ${progress.percent}%`
      return (
        <p role="status" className={cn(box, "border-primary/40 bg-tint-green/50")}>
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" aria-hidden />
          <span>
            {text} <span className="text-muted-foreground">กรอกช่องอื่นไปก่อนได้</span>
          </span>
        </p>
      )
    }
    case "done":
      return (
        <>
          {state.filled.length ? (
            <p role="status" className={cn(box, "border-primary/40 bg-tint-green/50")}>
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span>
                กรอกจากรูปบัตรให้แล้ว: {labels(state.filled)}{" "}
                <strong className="text-brand-orange">กรุณาตรวจให้ตรงกับบัตรอีกครั้ง</strong>
                {state.skipped.length > 0 && (
                  <span className="text-muted-foreground"> (ไม่ได้แก้ช่องที่คุณกรอกไว้แล้ว: {labels(state.skipped)})</span>
                )}
              </span>
            </p>
          ) : (
            <p role="status" className={cn(box, "border-brand-orange/40 bg-tint-orange text-brand-orange")}>
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {state.skipped.length
                ? "ช่องที่อ่านได้ คุณกรอกไว้แล้ว ระบบไม่ได้แก้ให้"
                : "อ่านข้อมูลจากรูปบัตรไม่ได้ กรุณากรอกเอง หรือลองถ่ายรูปใหม่ให้ตรงและชัดขึ้น"}
            </p>
          )}
          {/* ตอนพัฒนาเท่านั้น (npm run dev): ดูข้อความดิบที่ OCR อ่านได้ ไว้ปรับ id-card-ocr.ts ขึ้น server จริงไม่แสดง */}
          {process.env.NODE_ENV === "development" && (
            <details className="mb-3 rounded-lg border border-dashed border-border p-3 text-xs">
              <summary className="cursor-pointer font-semibold text-muted-foreground">
                ข้อความที่ OCR อ่านได้ (เห็นเฉพาะตอนพัฒนา)
              </summary>
              <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono">{state.text || "(ว่าง)"}</pre>
            </details>
          )}
        </>
      )
    case "pdf":
      return (
        <p role="status" className={cn(box, "border-border bg-muted/40 text-muted-foreground")}>
          <ScanText className="mt-0.5 size-4 shrink-0" aria-hidden />
          ไฟล์ PDF ยังอ่านอัตโนมัติไม่ได้ กรุณากรอกข้อมูลเอง (แนบเป็นรูปถ่ายบัตรแทน ระบบจะช่วยกรอกให้)
        </p>
      )
    case "failed":
      return (
        <p role="status" className={cn(box, "border-brand-orange/40 bg-tint-orange text-brand-orange")}>
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          อ่านรูปบัตรไม่สำเร็จ (อาจเพราะอินเทอร์เน็ต) กรุณากรอกเอง หรือลองแนบรูปใหม่
        </p>
      )
  }
}

function Section({ id, title, note, children }: { id?: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 border-t-2 border-brand-orange pt-3">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-heading text-lg font-semibold">{title}</h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  )
}

function RadioOption({ name, checked, onSelect, label }: { name: string; checked: boolean; onSelect: () => void; label: string }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="size-4 accent-primary" />
      {label}
    </label>
  )
}

function ConsentQuestion({
  control,
  field,
  text,
}: {
  control: Control<PublicApplyFormInput, unknown, PublicApplyInput>
  field: (typeof CONSENT_ITEMS)[number]["field"]
  text: string
}) {
  return (
    <Controller
      control={control}
      name={field}
      render={({ field: input, fieldState }) => (
        <fieldset
          className={cn("rounded-md border p-3", fieldState.error ? "border-destructive" : "border-border")}
          data-invalid={Boolean(fieldState.error)}
        >
          <legend className="sr-only">{text}</legend>
          <p className="mb-1 text-sm leading-relaxed" id={`${field}-text`}>
            {text}
          </p>
          <div className="flex flex-wrap gap-x-6" ref={input.ref} tabIndex={-1}>
            {CONSENT_OPTIONS.map((option) => (
              <RadioOption key={option} name={field} checked={input.value === option} onSelect={() => input.onChange(option)} label={option} />
            ))}
          </div>
          <FieldError errors={[fieldState.error]} className="text-xs" />
        </fieldset>
      )}
    />
  )
}

function DoneView({ done }: { done: Done }) {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center">
      <CheckCircle2 className="size-16 text-primary" aria-hidden />
      <h2 className="font-heading text-2xl font-semibold text-primary">ส่งใบสมัครเรียบร้อย</h2>
      <p className="max-w-md text-muted-foreground">
        ขอบคุณที่สนใจร่วมงานกับเรา เจ้าหน้าที่ฝ่ายบุคคลจะตรวจใบสมัครและติดต่อกลับทางเบอร์มือถือที่ให้ไว้
      </p>
      <div className="rounded-xl border border-border bg-background px-8 py-4">
        <p className="text-sm text-muted-foreground">เลขอ้างอิงใบสมัคร</p>
        <p className="font-heading text-3xl font-semibold tracking-wide">{done.reference}</p>
        <p className="text-sm text-muted-foreground">แจ้งเลขนี้เมื่อติดต่อเจ้าหน้าที่</p>
      </div>
      {done.failed.length > 0 && (
        <div role="alert" className="flex max-w-md gap-2 rounded-lg border border-brand-orange/40 bg-tint-orange p-3 text-left text-sm text-brand-orange">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>ส่งไฟล์ต่อไปนี้ไม่สำเร็จ: {done.failed.join(", ")} กรุณานำเอกสารตัวจริงมาในวันสัมภาษณ์ หรือแจ้งเจ้าหน้าที่</span>
        </div>
      )}
    </div>
  )
}
