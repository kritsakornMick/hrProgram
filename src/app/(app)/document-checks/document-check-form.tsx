"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { CheckCircle2, FileCheck2, Save, UserCheck, UserRound, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { SearchSelectField } from "@/components/form/fields"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { runAction } from "@/lib/run-action"
import { createDocumentCheck, saveDocumentCheckAttachment, updateDocumentCheck } from "./actions"
import { type AttachmentChange, AttachmentField, hasChange, NO_CHANGE } from "./attachment-field"
import { ATTACHMENT_SLOTS, type AttachmentSlot, type ExistingAttachment } from "./attachments"
import { searchApplicantOptions } from "./option-actions"
import type { ApplicantOption } from "./options"
import { CAR_LICENSE_TYPES, documentCheckSchema, type DocumentCheckInput } from "./schema"

export type StaffOption = {
  id: number
  code: string | null
  name: string
  position: string | null
}

type Props = {
  /** มี documentCheckId = แก้ไข, ไม่มี = เพิ่มใหม่ */
  documentCheckId?: number
  defaultValues: DocumentCheckInput
  applicants: ApplicantOption[]
  staffList: StaffOption[]
  /** ไฟล์แนบที่บันทึกไว้แล้วของแต่ละช่อง (URL ผ่าน /files เฉพาะ admin/hr) */
  existingAttachments?: Partial<Record<AttachmentKind, ExistingAttachment>>
}

export function DocumentCheckForm({
  documentCheckId,
  defaultValues,
  applicants,
  staffList,
  existingAttachments = {},
}: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  // ไฟล์แนบที่เลือก/ลบแต่ยังไม่บันทึก แยกตามช่อง
  const [changes, setChanges] = useState<Partial<Record<AttachmentKind, AttachmentChange>>>({})

  const form = useForm<DocumentCheckInput>({
    resolver: zodResolver(documentCheckSchema),
    defaultValues,
  })

  const selectedApplicantId = useWatch({ control: form.control, name: "applicantId" })
  const selectedStaffId = useWatch({ control: form.control, name: "checkedById" })
  const hasCarLicense = useWatch({ control: form.control, name: "hasCarLicense" })

  // ผู้สมัครที่เลือกจากผลค้นหา (อาจไม่อยู่ในรายการล่าสุดที่หน้าโหลดมา)
  const [pickedApplicant, setPickedApplicant] = useState<ApplicantOption | null>(null)
  const selectedApplicant =
    (pickedApplicant?.value === selectedApplicantId ? pickedApplicant : null) ??
    applicants.find((a) => a.value === selectedApplicantId)
  const selectedStaff = staffList.find((s) => String(s.id) === selectedStaffId)
  // Select ของ Base UI แสดง value ดิบ (รหัสภายใน เช่น "8") ถ้าไม่ได้ส่ง items มาให้จับคู่กับข้อความ
  const staffItems = staffList.map((staff) => ({
    value: String(staff.id),
    label: staff.code ? `${staff.code} — ${staff.name}` : staff.name,
  }))

  /** เลือกไฟล์ใหม่ = ติ๊กช่องนั้นให้ / ยกเลิกไฟล์ที่เลือก = คืนค่าเดิม */
  function onAttachmentChange(slot: AttachmentSlot, next: AttachmentChange) {
    setChanges((prev) => ({ ...prev, [slot.kind]: next }))
    if (next.file) form.setValue(slot.flag, true, { shouldDirty: true })
    else if (!next.removed) form.setValue(slot.flag, Boolean(defaultValues[slot.flag]), { shouldDirty: true })
  }

  function onSubmit(values: DocumentCheckInput) {
    startTransition(async () => {
      const result = await runAction(() =>
        documentCheckId ? updateDocumentCheck(documentCheckId, values) : createDocumentCheck(values),
      )
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof DocumentCheckInput, { message: messages[0] })
        }
        return
      }

      // บันทึกไฟล์แนบหลังบันทึกแบบตรวจสำเร็จ (แบบตรวจใหม่ต้องมี id ก่อนจึงเก็บไฟล์ได้) ส่งทีละช่องทีละไฟล์
      const id = documentCheckId ?? (result.data && "id" in result.data ? result.data.id : undefined)
      const failed: string[] = []
      for (const slot of ATTACHMENT_SLOTS) {
        const change = changes[slot.kind]
        if (!id || !change || !hasChange(change)) continue
        const data = new FormData()
        if (change.file) data.set("file", change.file)
        if (change.removed) data.set("remove", "1")
        const saved = await runAction(() => saveDocumentCheckAttachment(id, slot.kind, data))
        if (saved.ok) setChanges((prev) => ({ ...prev, [slot.kind]: NO_CHANGE }))
        else failed.push(saved.error)
      }
      if (id && failed.length > 0) {
        // ข้อมูลแบบตรวจบันทึกแล้ว ให้อยู่หน้าแก้ไขเพื่อแนบไฟล์ที่ไม่สำเร็จใหม่
        toast.error(`บันทึกข้อมูลแล้ว แต่บันทึกไฟล์แนบไม่สำเร็จ: ${failed.join(" / ")}`)
        if (!documentCheckId) router.replace(`/document-checks/${id}/edit`)
        else router.refresh()
        return
      }

      toast.success(result.message)
      router.push("/document-checks")
    })
  }

  return (
    <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-6">
      {/* การ์ดที่ 1: ข้อมูลแบบตรวจและผู้สมัครงาน */}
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

            <SearchSelectField
              control={form.control}
              name="applicantId"
              label="เลขที่ผู้สมัคร / ชื่อผู้สมัคร"
              required
              initialOptions={applicants}
              search={searchApplicantOptions}
              onOptionChange={setPickedApplicant}
              placeholder="-- เลือกผู้สมัครงาน --"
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

      {/* การ์ดที่ 2: รายการตรวจสอบเอกสารประกอบการสมัครงาน */}
      <Card className="overflow-hidden pt-0">
        <div className="flex items-center gap-2.5 bg-primary px-6 py-3.5 text-primary-foreground">
          <FileCheck2 className="size-5 shrink-0" />
          <h2 className="font-semibold">รายการตรวจสอบเอกสารประกอบการสมัครงาน</h2>
        </div>
        <CardContent className="space-y-4 pt-6">
          <div className="divide-y divide-border rounded-lg border border-border">
            {ATTACHMENT_SLOTS.map((item) => (
              <div
                key={item.kind}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                    {item.no}
                  </span>
                  <Controller
                    control={form.control}
                    name={item.flag}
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

                <div className="flex w-full flex-col items-start gap-3 sm:w-auto sm:flex-row sm:items-start sm:justify-end">
                    {item.flag === "hasCarLicense" && (
                      <div className="w-full pl-9 sm:w-56 sm:pl-0">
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
                      </div>
                    )}

                    <AttachmentField
                      slot={item}
                      existing={existingAttachments[item.kind] ?? null}
                      value={changes[item.kind] ?? NO_CHANGE}
                      onChange={(next) => onAttachmentChange(item, next)}
                      disabled={pending}
                    />
                  </div>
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

      {/* การ์ดที่ 3: ผลการตรวจและเจ้าหน้าที่ผู้ตรวจ */}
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
                  <Select items={staffItems} value={field.value || ""} onValueChange={field.onChange}>
                    <SelectTrigger id="checkedById" className="w-full" aria-invalid={fieldState.invalid}>
                      <SelectValue placeholder="เลือกพนักงานผู้ตรวจ" />
                    </SelectTrigger>
                    <SelectContent>
                      {staffItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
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

      {/* ปุ่มท้ายฟอร์ม */}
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
  )
}
