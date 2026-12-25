"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Building, Plus, Save, Trash2, Users, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { DateField } from "@/components/form/fields"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { runAction } from "@/lib/run-action"
import { createCustomer, updateCustomer } from "./actions"
import {
  customerJobTypeOptions,
  customerSchema,
  customerStatusOptions,
  customerTypeOptions,
  penaltyUnitOptions,
  workingDayOptions,
  type CustomerInput,
} from "./schema"

type CompanyOption = {
  id: number
  nameTh: string
}

type Props = {
  customerId?: number
  companies: CompanyOption[]
  defaultValues: CustomerInput
}

const EMPTY_CONTACT = { name: "", department: "", phone: "", email: "", note: "" }

export function CustomerForm({ customerId, companies, defaultValues }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const form = useForm<CustomerInput>({
    resolver: zodResolver(customerSchema),
    defaultValues,
  })
  const startDate = useWatch({ control: form.control, name: "startDate" })
  const jobType = useWatch({ control: form.control, name: "jobType" })
  const workingDays = useWatch({ control: form.control, name: "workingDays" })
  const workingStartTime = useWatch({ control: form.control, name: "workingStartTime" })
  const workingEndTime = useWatch({ control: form.control, name: "workingEndTime" })
  const workingScheduleSummary =
    Array.isArray(workingDays) && workingDays.length > 0
      ? `${workingDayOptions
          .filter((day) => workingDays.includes(day))
          .join(", ")}${workingStartTime && workingEndTime ? ` เวลา ${workingStartTime}-${workingEndTime} น.` : ""}`
      : ""
  /** ปี/เดือนที่ได้งานชุดล่าสุดที่ระบบเติมให้ ใช้แยกจากค่าที่ผู้ใช้กรอกเองหรือบันทึกไว้แล้ว */
  const autoFilledAwardRef = useRef<{ year: string; month: string } | null>(null)

  // เติมปี/เดือนที่ได้งานจากวันเริ่มงาน เฉพาะตอนที่ว่างทั้งคู่ หรือยังเป็นค่าที่ระบบเติมให้
  // ถ้าผู้ใช้กรอกเองแม้แค่ช่องเดียวจะไม่แตะอีกช่อง ไม่อย่างนั้นจะได้ปีกับเดือนที่ไม่ตรงกัน
  useEffect(() => {
    const match = /^(\d{4})-(\d{2})/.exec(startDate)
    if (!match) return
    const [year, month] = form.getValues(["awardedYear", "awardedMonth"])
    const autoFilled = autoFilledAwardRef.current
    const isEmpty = !year && !month
    const isAutoFilled = autoFilled !== null && year === autoFilled.year && month === autoFilled.month
    if (!isEmpty && !isAutoFilled) return

    const next = { year: String(Number(match[1]) + 543), month: String(Number(match[2])) }
    form.setValue("awardedYear", next.year, { shouldDirty: false })
    form.setValue("awardedMonth", next.month, { shouldDirty: false })
    autoFilledAwardRef.current = next
  }, [startDate, form])

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "contacts",
  })

  const [newContact, setNewContact] = useState(EMPTY_CONTACT)
  const newContactNameRef = useRef<HTMLInputElement>(null)
  const hasNewContact = Object.values(newContact).some((value) => value.trim() !== "")
  const contactErrors = form.formState.errors.contacts

  /** ย้ายผู้ติดต่อจากแถวกรอกลงตาราง คืน false ถ้ายังไม่ได้กรอกชื่อ */
  function handleAddContact() {
    if (!newContact.name.trim()) {
      toast.error("กรุณาระบุชื่อผู้ติดต่อก่อนเพิ่มรายการ")
      newContactNameRef.current?.focus()
      return false
    }
    append({
      name: newContact.name.trim(),
      department: newContact.department.trim(),
      phone: newContact.phone.trim(),
      email: newContact.email.trim(),
      note: newContact.note.trim(),
    })
    setNewContact(EMPTY_CONTACT)
    return true
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    // พิมพ์ผู้ติดต่อไว้แต่ลืมกด "เพิ่มผู้ติดต่อ" ให้เพิ่มลงตารางก่อน ไม่อย่างนั้นข้อมูลจะหายโดยไม่มีใครรู้
    if (hasNewContact && !handleAddContact()) return
    void form.handleSubmit(onSubmit, () => toast.error("กรุณาตรวจสอบช่องที่มีข้อความสีแดง"))()
  }

  function onSubmit(values: CustomerInput) {
    startTransition(async () => {
      const result = await runAction(() => (customerId ? updateCustomer(customerId, values) : createCustomer(values)))
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof CustomerInput, { message: messages[0] })
        }
        return
      }
      toast.success(result.message)
      router.push("/customers")
    })
  }

  return (
    <form method="post" onSubmit={handleSubmit} noValidate className="space-y-6">
      <UnsavedChangesGuard when={form.formState.isDirty || hasNewContact} />
      {/* การ์ดที่ 1: รายละเอียดหน่วยงานลูกค้าในเครือ */}
      <Card className="overflow-hidden pt-0">
        <CardHeader className="bg-primary py-3.5 text-primary-foreground">
          <CardTitle className="flex items-center gap-2 text-base">
            <Building className="size-4" />
            รายละเอียดหน่วยงานลูกค้าในเครือ
          </CardTitle>
        </CardHeader>

        <CardContent className="pt-6">
          <FieldGroup className="grid gap-5 md:grid-cols-12">
            {/* แถวที่ 1: ID Customer | สถานะ | ภายใต้บริษัท */}
            <Field className="md:col-span-4">
              <FieldLabel htmlFor="customerCode">ID Customer</FieldLabel>
              <Input
                id="customerCode"
                value={customerId ? `CUST${String(customerId).padStart(3, "0")}` : "(สร้างอัตโนมัติ)"}
                disabled
                className="bg-muted"
              />
            </Field>

            <Controller
              control={form.control}
              name="status"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="md:col-span-4">
                  <FieldLabel htmlFor="status">
                    สถานะ <span className="text-destructive">*</span>
                  </FieldLabel>
                  <select
                    id="status"
                    aria-invalid={fieldState.invalid}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    {...field}
                  >
                    {customerStatusOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="companyId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="md:col-span-4">
                  <FieldLabel htmlFor="companyId">
                    ภายใต้บริษัท <span className="text-destructive">*</span>
                  </FieldLabel>
                  <select
                    id="companyId"
                    aria-invalid={fieldState.invalid}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    {...field}
                  >
                    <option value="">-- เลือกบริษัทในเครือ --</option>
                    {companies.map((company) => (
                      <option key={company.id} value={String(company.id)}>
                        {company.nameTh}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            {/* แถวที่ 2: ชื่อหน่วยงาน | ชื่องาน */}
            <TextField form={form} name="name" label="ชื่อหน่วยงาน" required className="md:col-span-7" />
            <TextField form={form} name="jobName" label="ชื่องาน" className="md:col-span-5" />

            <Controller
              control={form.control}
              name="jobType"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="md:col-span-6">
                  <FieldLabel htmlFor="jobType">ประเภทงาน</FieldLabel>
                  <select
                    id="jobType"
                    aria-invalid={fieldState.invalid}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    {...field}
                  >
                    <option value="">-- เลือกประเภทงาน --</option>
                    {customerJobTypeOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            {jobType === "อื่นๆ" && (
              <TextField form={form} name="jobTypeOther" label="ระบุประเภทงานอื่นๆ" className="md:col-span-6" />
            )}
            <Controller
              control={form.control}
              name="customerType"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="md:col-span-6">
                  <FieldLabel htmlFor="customerType">ประเภทลูกค้า</FieldLabel>
                  <select
                    id="customerType"
                    aria-invalid={fieldState.invalid}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    {...field}
                  >
                    <option value="">-- เลือกประเภทลูกค้า --</option>
                    {customerTypeOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <div className="grid items-end gap-3 md:col-span-12 md:grid-cols-[minmax(0,1fr)_7rem_7rem]">
              <div className="text-sm font-medium md:col-span-3">วันและเวลาทำงาน</div>
              <Controller
                control={form.control}
                name="workingDays"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel>วันทำงาน</FieldLabel>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2 xl:grid-cols-4">
                      {workingDayOptions.map((day) => {
                        const selectedDays = Array.isArray(field.value) ? field.value : []
                        const checked = selectedDays.includes(day)
                        return (
                          <label key={day} className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => {
                                field.onChange(
                                  event.target.checked
                                    ? [...selectedDays, day]
                                    : selectedDays.filter((value) => value !== day),
                                )
                              }}
                            />
                            {day}
                          </label>
                        )
                      })}
                    </div>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <TextField form={form} name="workingStartTime" label="เวลาเริ่มงาน" type="time" />
              <TextField form={form} name="workingEndTime" label="เวลาออกงาน" type="time" />
              <Field className="md:col-span-3">
                <FieldLabel htmlFor="workingScheduleSummary">สรุปวันทำงานและเวลาเข้าออก</FieldLabel>
                <Input
                  id="workingScheduleSummary"
                  value={workingScheduleSummary || "ยังไม่ได้เลือกวันทำงานและเวลา"}
                  readOnly
                  className="bg-muted"
                />
              </Field>
            </div>

            {/* แถวที่ 3: ที่อยู่หน่วยงาน */}
            <Controller
              control={form.control}
              name="address"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="md:col-span-12">
                  <FieldLabel htmlFor="address">ที่อยู่หน่วยงาน</FieldLabel>
                  <Textarea id="address" rows={2} aria-invalid={fieldState.invalid} {...field} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            {/* แถวที่ 4: โทรศัพท์ | อีเมล | วันเริ่มงาน | วันสิ้นสุดงาน */}
            <TextField form={form} name="phone" label="โทรศัพท์หน่วยงาน" inputMode="tel" className="md:col-span-3" />
            <TextField form={form} name="email" label="อีเมล์หน่วยงาน" type="email" className="md:col-span-3" />
            <DateField control={form.control} name="startDate" label="วันเริ่มงาน" className="md:col-span-3" />
            <DateField control={form.control} name="endDate" label="วันสิ้นสุดงาน" className="md:col-span-3" />

            {/* แถวที่ 5: ปี/เดือนที่ได้งาน (แสดง พ.ศ.; บันทึก ค.ศ.) */}
            <TextField form={form} name="awardedYear" label="ปีที่ได้งาน (พ.ศ.)" type="number" className="md:col-span-3" />
            <Controller
              control={form.control}
              name="awardedMonth"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="md:col-span-3">
                  <FieldLabel htmlFor="awardedMonth">เดือนที่ได้งาน</FieldLabel>
                  <select
                    id="awardedMonth"
                    aria-invalid={fieldState.invalid}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    {...field}
                  >
                    <option value="">-- ไม่ระบุ --</option>
                    {[
                      "มกราคม",
                      "กุมภาพันธ์",
                      "มีนาคม",
                      "เมษายน",
                      "พฤษภาคม",
                      "มิถุนายน",
                      "กรกฎาคม",
                      "สิงหาคม",
                      "กันยายน",
                      "ตุลาคม",
                      "พฤศจิกายน",
                      "ธันวาคม",
                    ].map((month, index) => (
                      <option key={month} value={String(index + 1)}>
                        {month}
                      </option>
                    ))}
                  </select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            {/* แถวที่ 6: มูลค่าของงาน | ค่าปรับ | จำนวนพนักงาน | พนักงานสำรอง */}
            <MoneyField form={form} name="contractValue" label="มูลค่าของงาน (บาท)" className="md:col-span-4" />
            <PenaltyField form={form} className="md:col-span-4" />
            <IntegerField form={form} name="headcount" label="จำนวนพนักงาน (คน)" className="md:col-span-2" />
            <IntegerField
              form={form}
              name="reserveHeadcount"
              label="พนักงานสำรอง (คน)"
              className="md:col-span-2"
            />

            {/* แถวที่ 6: หมายเหตุ */}
            <Controller
              control={form.control}
              name="note"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="md:col-span-12">
                  <FieldLabel htmlFor="note">หมายเหตุอื่น ๆ (เช่น ค่าครองชีพ)</FieldLabel>
                  <Textarea id="note" rows={2} aria-invalid={fieldState.invalid} {...field} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>
        </CardContent>
      </Card>

      {/* การ์ดที่ 2: รายชื่อผู้ติดต่อ */}
      <Card className="overflow-hidden pt-0">
        <CardHeader className="bg-primary py-3.5 text-primary-foreground">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4" />
            รายชื่อผู้ติดต่อ
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4 pt-6">
          {/* แถวกรอกเพิ่มผู้ติดต่อ */}
          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-3">
              <Input
                ref={newContactNameRef}
                placeholder="ชื่อผู้ติดต่อ"
                value={newContact.name}
                onChange={(e) => setNewContact((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2">
              <Input
                placeholder="ฝ่าย"
                value={newContact.department}
                onChange={(e) => setNewContact((prev) => ({ ...prev, department: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2">
              <Input
                placeholder="เบอร์โทรติดต่อ"
                inputMode="tel"
                value={newContact.phone}
                onChange={(e) => setNewContact((prev) => ({ ...prev, phone: e.target.value }))}
              />
            </div>
            <div className="md:col-span-3">
              <Input
                placeholder="อีเมลผู้ติดต่อ"
                type="email"
                value={newContact.email}
                onChange={(e) => setNewContact((prev) => ({ ...prev, email: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2">
              <Button
                type="button"
                onClick={handleAddContact}
                className="w-full bg-brand-orange text-white hover:bg-brand-orange/90"
              >
                <Plus />
                เพิ่มผู้ติดต่อ
              </Button>
            </div>
          </div>

          {/* ตารางรายชื่อผู้ติดต่อ */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ชื่อผู้ติดต่อ</TableHead>
                <TableHead>ฝ่าย</TableHead>
                <TableHead>เบอร์โทรติดต่อ</TableHead>
                <TableHead>อีเมลผู้ติดต่อ</TableHead>
                <TableHead className="hidden md:table-cell">หมายเหตุ</TableHead>
                <TableHead className="w-16 text-center">ลบ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fields.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    ยังไม่มีรายชื่อผู้ติดต่อ (กรอกข้อมูลด้านบนแล้วกดปุ่ม “เพิ่มผู้ติดต่อ”)
                  </TableCell>
                </TableRow>
              )}
              {fields.map((item, index) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Input
                      {...form.register(`contacts.${index}.name`)}
                      aria-invalid={Boolean(contactErrors?.[index]?.name)}
                      className="h-8"
                    />
                    <FieldError errors={[contactErrors?.[index]?.name]} className="text-xs" />
                  </TableCell>
                  <TableCell>
                    <Input
                      {...form.register(`contacts.${index}.department`)}
                      aria-invalid={Boolean(contactErrors?.[index]?.department)}
                      className="h-8"
                    />
                    <FieldError errors={[contactErrors?.[index]?.department]} className="text-xs" />
                  </TableCell>
                  <TableCell>
                    <Input
                      {...form.register(`contacts.${index}.phone`)}
                      aria-invalid={Boolean(contactErrors?.[index]?.phone)}
                      className="h-8"
                    />
                    <FieldError errors={[contactErrors?.[index]?.phone]} className="text-xs" />
                  </TableCell>
                  <TableCell>
                    <Input
                      {...form.register(`contacts.${index}.email`)}
                      aria-invalid={Boolean(contactErrors?.[index]?.email)}
                      className="h-8"
                    />
                    <FieldError errors={[contactErrors?.[index]?.email]} className="text-xs" />
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <Input {...form.register(`contacts.${index}.note`)} placeholder="หมายเหตุ" className="h-8" />
                  </TableCell>
                  <TableCell className="text-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => remove(index)}
                      aria-label={`ลบผู้ติดต่อ ${item.name}`}
                    >
                      <Trash2 className="text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* ปุ่มบันทึกข้อมูล */}
      <div className="flex items-center justify-center gap-4 pb-6">
        <Button type="submit" disabled={pending} size="lg" className="min-w-36 rounded-xl">
          <Save />
          {pending ? "กำลังบันทึก..." : "บันทึก"}
        </Button>
        <Link
          href="/customers"
          className={buttonVariants({
            variant: "ghost",
            size: "lg",
            className: "min-w-36 rounded-xl bg-destructive text-primary-foreground hover:bg-destructive/90",
          })}
        >
          <X />
          ยกเลิก
        </Link>
      </div>
    </form>
  )
}

function TextField({
  form,
  name,
  label,
  required,
  className,
  ...inputProps
}: {
  form: ReturnType<typeof useForm<CustomerInput>>
  name: Exclude<keyof CustomerInput, "contacts">
  label: string
  required?: boolean
} & Omit<React.ComponentProps<typeof Input>, "form" | "name">) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className={className}>
          <FieldLabel htmlFor={name}>
            {label}
            {required && <span className="text-destructive">*</span>}
          </FieldLabel>
          <Input id={name} aria-invalid={fieldState.invalid} {...inputProps} {...field} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

function IntegerField({
  form,
  name,
  label,
  className,
}: {
  form: ReturnType<typeof useForm<CustomerInput>>
  name: "headcount" | "reserveHeadcount"
  label: string
  className?: string
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className={className}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input
            id={name}
            type="text"
            inputMode="numeric"
            aria-invalid={fieldState.invalid}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            name={field.name}
            ref={field.ref}
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

function PenaltyField({
  form,
  className,
}: {
  form: ReturnType<typeof useForm<CustomerInput>>
  className?: string
}) {
  const unit = useWatch({ control: form.control, name: "penaltyUnit" })

  return (
    <div className={className}>
      <div className="grid gap-2 sm:grid-cols-[7rem_1fr]">
        <Controller
          control={form.control}
          name="penaltyUnit"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="penaltyUnit">หน่วยค่าปรับ</FieldLabel>
              <select
                id="penaltyUnit"
                aria-invalid={fieldState.invalid}
                className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                value={field.value}
                onBlur={field.onBlur}
                name={field.name}
                ref={field.ref}
                onChange={(event) => {
                  const nextUnit = event.target.value as "บาท" | "%"
                  field.onChange(nextUnit)
                  if (nextUnit === "%") form.setValue("dailyPenalty", "", { shouldDirty: true })
                  if (nextUnit === "บาท") form.setValue("dailyPenaltyPercent", "", { shouldDirty: true })
                }}
              >
                {penaltyUnitOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />

        {unit === "%" ? (
          <Controller
            control={form.control}
            name="dailyPenaltyPercent"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="dailyPenaltyPercent">ค่าปรับ (%)</FieldLabel>
                <Input
                  id="dailyPenaltyPercent"
                  type="text"
                  inputMode="decimal"
                  aria-invalid={fieldState.invalid}
                  value={field.value}
                  onChange={(event) => {
                    const normalized = event.target.value
                    if (!/^\d*(?:\.\d*)?$/.test(normalized)) return
                    const numeric = Number(normalized)
                    if (normalized === "" || (Number.isFinite(numeric) && numeric <= 100)) field.onChange(normalized)
                  }}
                  onBlur={field.onBlur}
                  name={field.name}
                  ref={field.ref}
                  className="text-right"
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        ) : (
          <MoneyField form={form} name="dailyPenalty" label="ค่าปรับ (บาท)" />
        )}
      </div>
    </div>
  )
}

function formatMoneyInput(value: string) {
  const cleaned = value.replaceAll(",", "").trim()
  if (!cleaned) return ""
  const [integer = "", decimal] = cleaned.split(".")
  const formattedInteger = integer.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return decimal === undefined ? formattedInteger : `${formattedInteger}.${decimal.replace(/\D/g, "").slice(0, 2)}`
}

function MoneyField({
  form,
  name,
  label,
  className,
}: {
  form: ReturnType<typeof useForm<CustomerInput>>
  name: "contractValue" | "dailyPenalty"
  label: string
  className?: string
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className={className}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input
            id={name}
            type="text"
            inputMode="decimal"
            aria-invalid={fieldState.invalid}
            value={formatMoneyInput(field.value)}
            onChange={(event) => {
              const raw = event.target.value
              if (!/^[\d,]*(?:\.\d{0,2})?$/.test(raw)) return
              field.onChange(formatMoneyInput(raw))
            }}
            onBlur={field.onBlur}
            name={field.name}
            ref={field.ref}
            className="text-right"
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}