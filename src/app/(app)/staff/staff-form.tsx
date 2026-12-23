"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Briefcase, Landmark, PenLine, PhoneCall, Save, UserRound, UsersRound, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { Controller, useForm, type UseFormReturn } from "react-hook-form"
import { toast } from "sonner"
import { DateField } from "@/components/form/fields"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { runAction } from "@/lib/run-action"
import { createStaff, saveStaffImages, updateStaff } from "./actions"
import {
  BANK_ACCOUNT_TYPES,
  BANK_NAMES,
  STAFF_DEPARTMENTS,
  STAFF_POSITIONS,
  STAFF_STATUSES,
  staffSchema,
  type StaffFormInput,
  type StaffInput,
} from "./schema"
import { hasImageChange, type ImageChange, NO_IMAGE_CHANGE, StaffImagePicker } from "./staff-image-picker"

type Props = {
  /** มี staffId = แก้ไข, ไม่มี = เพิ่มใหม่ */
  staffId?: number
  defaultValues: StaffInput
  /** รูปพนักงาน / ลายเซ็นที่บันทึกไว้แล้ว (URL ผ่าน /files/...) */
  photoUrl?: string | null
  signatureUrl?: string | null
}

/** ฟอร์มเดียวใช้ทั้งเพิ่มและแก้ไข (แบ่ง 4 การ์ด: ข้อมูลส่วนตัว + การทำงาน + ธนาคาร + ผู้ติดต่อฉุกเฉิน) */
export function StaffForm({ staffId, defaultValues, photoUrl = null, signatureUrl = null }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [photo, setPhoto] = useState<ImageChange>(NO_IMAGE_CHANGE)
  const [signature, setSignature] = useState<ImageChange>(NO_IMAGE_CHANGE)
  const form = useForm<StaffFormInput, unknown, StaffInput>({ resolver: zodResolver(staffSchema), defaultValues })

  function onSubmit(values: StaffInput) {
    startTransition(async () => {
      const result = await runAction(() => (staffId ? updateStaff(staffId, values) : createStaff(values)))
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof StaffInput, { message: messages[0] })
        }
        return
      }

      // บันทึกรูปหลังบันทึกข้อมูลสำเร็จ (พนักงานใหม่ต้องมี id ก่อนจึงเก็บไฟล์ได้)
      const id = staffId ?? (result.data && "id" in result.data ? result.data.id : undefined)
      if (id && (hasImageChange(photo) || hasImageChange(signature))) {
        const images = new FormData()
        if (photo.file) images.set("photo", photo.file)
        if (photo.removed) images.set("removePhoto", "1")
        if (signature.file) images.set("signature", signature.file)
        if (signature.removed) images.set("removeSignature", "1")
        const imageResult = await runAction(() => saveStaffImages(id, images))
        if (!imageResult.ok) {
          // ข้อมูลพนักงานบันทึกแล้ว ให้อยู่หน้าแก้ไขเพื่อเลือกรูปใหม่
          toast.error(`บันทึกข้อมูลแล้ว แต่บันทึกรูปไม่สำเร็จ: ${imageResult.error}`)
          if (!staffId) router.replace(`/staff/${id}/edit`)
          return
        }
      }

      toast.success(result.message)
      router.push("/staff")
    })
  }

  return (
    <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-6">
      <UnsavedChangesGuard when={form.formState.isDirty || hasImageChange(photo) || hasImageChange(signature)} />
      {/* การ์ดที่ 1: ข้อมูลส่วนตัวพนักงาน */}
      <Card className="overflow-hidden pt-0">
        <div className="flex items-center gap-2.5 bg-primary px-6 py-3.5 text-primary-foreground">
          <UserRound className="size-5 shrink-0" />
          <h2 className="font-semibold">ข้อมูลส่วนตัวพนักงาน</h2>
        </div>

        <CardContent className="pt-6">
          <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
            {/* รูปพนักงานและลายเซ็น (บันทึกจริงตอนกดบันทึกฟอร์ม เก็บไฟล์ผ่าน src/lib/storage.ts) */}
            <div className="flex flex-col items-center gap-5 rounded-xl border border-dashed border-border bg-muted/50 p-4 text-center">
              <StaffImagePicker
                label="รูปพนักงาน"
                icon={UsersRound}
                variant="photo"
                currentUrl={photoUrl}
                value={photo}
                onChange={setPhoto}
              />
              <StaffImagePicker
                label="ลายเซ็น (ใช้ในเอกสาร)"
                icon={PenLine}
                variant="signature"
                currentUrl={signatureUrl}
                value={signature}
                onChange={setSignature}
              />
              <p className="text-[11px] text-muted-foreground">JPG, PNG หรือ WEBP ไม่เกิน 5 MB</p>
            </div>

            {/* ฟิลด์ข้อมูลหลักด้านขวา */}
            <FieldGroup className="grid gap-5 md:grid-cols-2">
              <TextField form={form} name="code" label="รหัสพนักงาน" placeholder="เช่น EMP001" />
              <TextField form={form} name="name" label="ชื่อพนักงาน" required placeholder="ระบุชื่อ-นามสกุล" />
              <SelectField form={form} name="position" label="ตำแหน่งงาน" options={STAFF_POSITIONS} placeholder="เลือกตำแหน่งงาน" />
              <SelectField
                form={form}
                name="department"
                label="ประจำหน่วยงาน"
                options={STAFF_DEPARTMENTS}
                placeholder="เลือกหน่วยงาน"
              />
            </FieldGroup>
          </div>
        </CardContent>
      </Card>

      {/* ส่วนล่างแบ่ง 2 คอลัมน์: ซ้าย = ข้อมูลการทำงาน / ขวา = ข้อมูลธนาคาร + ผู้ติดต่อฉุกเฉิน */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* การ์ดที่ 2: ข้อมูลการทำงาน */}
        <Card className="overflow-hidden pt-0">
          <div className="flex items-center gap-2.5 bg-primary px-6 py-3.5 text-primary-foreground">
            <Briefcase className="size-5 shrink-0" />
            <h2 className="font-semibold">ข้อมูลการทำงาน</h2>
          </div>
          <CardContent className="pt-6">
            <FieldGroup className="grid gap-5 sm:grid-cols-2">
              <TextField
                form={form}
                name="nationalId"
                label="หมายเลขบัตรประชาชน"
                description="ตัวเลข 13 หลัก"
                inputMode="numeric"
              />
              <SelectField form={form} name="status" label="สถานะการทำงาน" options={STAFF_STATUSES} placeholder="เลือกสถานะ" />
              <Controller
                control={form.control}
                name="address"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid} className="sm:col-span-2">
                    <FieldLabel htmlFor="address">ที่อยู่ (ติดต่อได้)</FieldLabel>
                    <Textarea id="address" rows={3} aria-invalid={fieldState.invalid} {...field} />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <TextField form={form} name="phone" label="หมายเลขโทรศัพท์" inputMode="tel" />
              <TextField form={form} name="email" label="อีเมล" type="email" />
              <DateField control={form.control} name="startDate" label="วันที่เข้างาน" />
              <DateField control={form.control} name="endDate" label="วันที่ลาออก" />
            </FieldGroup>
          </CardContent>
        </Card>

        {/* คอลัมน์ขวา: ข้อมูลธนาคาร + ผู้ติดต่อฉุกเฉิน */}
        <div className="space-y-6">
          {/* การ์ดที่ 3: ข้อมูลธนาคาร */}
          <Card className="overflow-hidden pt-0">
            <div className="flex items-center gap-2.5 bg-primary px-6 py-3.5 text-primary-foreground">
              <Landmark className="size-5 shrink-0" />
              <h2 className="font-semibold">ข้อมูลธนาคาร</h2>
            </div>
            <CardContent className="pt-6">
              <FieldGroup className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <SelectField form={form} name="bankName" label="บัญชีธนาคาร" options={BANK_NAMES} placeholder="เลือกธนาคาร" />
                </div>
                <SelectField
                  form={form}
                  name="bankAccountType"
                  label="ประเภทบัญชีธนาคาร"
                  options={BANK_ACCOUNT_TYPES}
                  placeholder="เลือกประเภทบัญชี"
                />
                <TextField form={form} name="bankAccountNo" label="เลขบัญชีธนาคาร" inputMode="numeric" />
              </FieldGroup>
            </CardContent>
          </Card>

          {/* การ์ดที่ 4: ผู้ติดต่อฉุกเฉิน */}
          <Card className="overflow-hidden pt-0">
            <div className="flex items-center gap-2.5 bg-primary px-6 py-3.5 text-primary-foreground">
              <PhoneCall className="size-5 shrink-0" />
              <h2 className="font-semibold">ผู้ติดต่อฉุกเฉิน</h2>
            </div>
            <CardContent className="pt-6">
              <FieldGroup className="grid gap-5 sm:grid-cols-2">
                <TextField form={form} name="emergencyContact" label="กรณีฉุกเฉินติดต่อ" />
                <TextField form={form} name="contactPhone" label="โทรศัพท์ฉุกเฉิน" inputMode="tel" />
                <div className="sm:col-span-2">
                  <TextField form={form} name="workplace" label="สถานที่ทำงาน" />
                </div>
                <Controller
                  control={form.control}
                  name="note"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid} className="sm:col-span-2">
                      <FieldLabel htmlFor="note">หมายเหตุ</FieldLabel>
                      <Textarea id="note" rows={2} aria-invalid={fieldState.invalid} {...field} />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
              </FieldGroup>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* แถบปุ่มดำเนินการด้านล่าง */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Button type="submit" disabled={pending} className="min-w-32 gap-2">
          <Save className="size-4" />
          {pending ? "กำลังบันทึก..." : "บันทึก"}
        </Button>
        <Link
          href="/staff"
          className={buttonVariants({
            className: "min-w-32 gap-2 !bg-destructive text-primary-foreground hover:!bg-destructive/90",
          })}
        >
          <X className="size-4" />
          ยกเลิก
        </Link>
      </div>
    </form>
  )
}

/** ช่องกรอกข้อความ 1 ช่อง */
function TextField({
  form,
  name,
  label,
  description,
  required,
  ...inputProps
}: {
  form: UseFormReturn<StaffFormInput, unknown, StaffInput>
  name: keyof StaffFormInput
  label: string
  description?: string
  required?: boolean
} & Omit<React.ComponentProps<typeof Input>, "form" | "name">) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>
            {label}
            {required && <span className="text-destructive">*</span>}
          </FieldLabel>
          <Input id={name} aria-invalid={fieldState.invalid} {...inputProps} {...field} value={field.value ?? ""} />
          {description && <FieldDescription>{description}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

/** ช่องเลือก dropdown 1 ช่อง */
function SelectField({
  form,
  name,
  label,
  options,
  placeholder,
  required,
}: {
  form: UseFormReturn<StaffFormInput, unknown, StaffInput>
  name: keyof StaffFormInput
  label: string
  options: readonly string[]
  placeholder?: string
  required?: boolean
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>
            {label}
            {required && <span className="text-destructive">*</span>}
          </FieldLabel>
          <Select value={field.value || ""} onValueChange={field.onChange}>
            <SelectTrigger id={name} className="w-full" aria-invalid={fieldState.invalid}>
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}