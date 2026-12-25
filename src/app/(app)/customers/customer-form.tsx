"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Building, CarFront, Plus, Save, Trash2, Users, X } from "lucide-react"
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
  vehicleDriverOptions,
  vehicleTypeOptions,
  vehicleVatOptions,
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

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"

const EMPTY_CONTACT = { name: "", department: "", phone: "", email: "", note: "" }

export function CustomerForm({ customerId, companies, defaultValues }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const form = useForm<CustomerInput>({
    resolver: zodResolver(customerSchema),
    defaultValues,
  })
  const startDate = useWatch({ control: form.control, name: "startDate" })
  const endDate = useWatch({ control: form.control, name: "endDate" })
  const jobType = useWatch({ control: form.control, name: "jobType" })
  const workingDays = useWatch({ control: form.control, name: "workingDays" })
  const workingStartTime = useWatch({ control: form.control, name: "workingStartTime" })
  const workingEndTime = useWatch({ control: form.control, name: "workingEndTime" })
  const vehicleTypes = useWatch({ control: form.control, name: "vehicles" })
  const workingScheduleSummary =
    Array.isArray(workingDays) && workingDays.length > 0
      ? `${workingDayOptions
          .filter((day) => workingDays.includes(day))
          .join(", ")}${workingStartTime && workingEndTime ? ` เวลา ${workingStartTime}-${workingEndTime} น.` : ""}`
      : ""
  const workingDaysOther = useWatch({ control: form.control, name: "workingDaysOther" })
  const isRentalJob = jobType === "เช่ารถพร้อมคนขับ" || jobType === "เช่ารถอย่างเดียว"
  const contractDuration = formatContractDuration(startDate, endDate)

  /** ปี/เดือนที่ได้งานชุดล่าสุดที่ระบบเติมให้ ใช้แยกจากค่าที่ผู้ใช้กรอกเองหรือบันทึกไว้แล้ว */
  const autoFilledAwardRef = useRef<{ year: string; month: string } | null>(null)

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
  const {
    fields: vehicleFields,
    append: appendVehicle,
    remove: removeVehicle,
  } = useFieldArray({
    control: form.control,
    name: "vehicles",
  })
  const showVehicles = isRentalJob || vehicleFields.length > 0

  const [newContact, setNewContact] = useState(EMPTY_CONTACT)
  const newContactNameRef = useRef<HTMLInputElement>(null)
  const hasNewContact = Object.values(newContact).some((value) => value.trim() !== "")
  const contactErrors = form.formState.errors.contacts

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
      <Card className="overflow-hidden pt-0 shadow-sm">
        <CardHeader className="bg-primary py-3.5 text-primary-foreground">
          <CardTitle className="flex items-center gap-2 text-base">
            <Building className="size-4" />
            รายละเอียดหน่วยงานลูกค้าในเครือ
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          {/* ข้อมูลพื้นฐาน */}
          <FieldGroup className="grid gap-4 md:grid-cols-12">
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
                  <select id="status" aria-invalid={fieldState.invalid} className={SELECT_CLASS} {...field}>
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
                  <select id="companyId" aria-invalid={fieldState.invalid} className={SELECT_CLASS} {...field}>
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

            <TextField form={form} name="name" label="ชื่อหน่วยงาน" required className="md:col-span-7" />
            <TextField form={form} name="jobName" label="ชื่องาน" className="md:col-span-5" />

            <Controller
              control={form.control}
              name="jobType"
              render={({ field, fieldState }) => (
                <Field
                  data-invalid={fieldState.invalid}
                  className={jobType === "อื่นๆ" ? "md:col-span-4" : "md:col-span-6"}
                >
                  <FieldLabel htmlFor="jobType">ประเภทงาน</FieldLabel>
                  <select id="jobType" aria-invalid={fieldState.invalid} className={SELECT_CLASS} {...field}>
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
              <TextField form={form} name="jobTypeOther" label="ระบุประเภทงานอื่นๆ" className="md:col-span-4" />
            )}
            <Controller
              control={form.control}
              name="customerType"
              render={({ field, fieldState }) => (
                <Field
                  data-invalid={fieldState.invalid}
                  className={jobType === "อื่นๆ" ? "md:col-span-4" : "md:col-span-6"}
                >
                  <FieldLabel htmlFor="customerType">ประเภทลูกค้า</FieldLabel>
                  <select id="customerType" aria-invalid={fieldState.invalid} className={SELECT_CLASS} {...field}>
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
          </FieldGroup>

          {/* วันและเวลาทำงาน */}
          <div className="space-y-4 rounded-lg border bg-muted/25 p-4">
            <div className="text-sm font-semibold text-foreground">วันและเวลาทำงาน</div>
            <div className="grid items-end gap-4 md:grid-cols-12">
              <Controller
                control={form.control}
                name="workingDays"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid} className="md:col-span-3">
                    <FieldLabel>วันทำงาน</FieldLabel>
                    <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={workingDayOptions.every((day) =>
                          (Array.isArray(field.value) ? field.value : []).includes(day)
                        )}
                        onChange={(event) => {
                          field.onChange(event.target.checked ? [...workingDayOptions] : [])
                          if (event.target.checked) form.setValue("workingDaysOther", "", { shouldDirty: true })
                        }}
                      />
                      <span>ทุกวัน</span>
                    </label>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Controller
                control={form.control}
                name="workingDaysOther"
                render={({ field, fieldState }) => (
                  <Field
                    data-invalid={fieldState.invalid}
                    className="md:col-span-5"
                  >
                    <FieldLabel htmlFor="workingDaysOther">ระบุวันทำงานเอง</FieldLabel>
                    <Input
                      id="workingDaysOther"
                      placeholder="เช่น จันทร์ พุธ ศุกร์"
                      aria-invalid={fieldState.invalid}
                      {...field}
                      onChange={(event) => {
                        field.onChange(event.target.value)
                        if (event.target.value.trim()) form.setValue("workingDays", [], { shouldDirty: true })
                      }}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <TextField
                form={form}
                name="workingStartTime"
                label="เวลาเริ่มงาน"
                type="time"
                className="md:col-span-2"
              />
              <TextField
                form={form}
                name="workingEndTime"
                label="เวลาออกงาน"
                type="time"
                className="md:col-span-2"
              />

              <Field className="md:col-span-12">
                <FieldLabel htmlFor="workingScheduleSummary">สรุปวันทำงานและเวลาเข้าออก</FieldLabel>
                <Input
                  id="workingScheduleSummary"
                  value={
                    isRentalJob
                      ? workingDaysOther ||
                        (Array.isArray(workingDays) && workingDays.length > 0
                          ? workingDayOptions.filter((day) => workingDays.includes(day)).join(", ")
                          : "ยังไม่ได้เลือกวันทำงาน")
                        + (workingStartTime && workingEndTime ? ` เวลา ${workingStartTime}-${workingEndTime} น.` : "")
                      : workingDaysOther || workingScheduleSummary || "ยังไม่ได้เลือกวันทำงานและเวลา"
                  }
                  readOnly
                  className="bg-muted"
                />
              </Field>
            </div>
          </div>

          {/* ที่อยู่และการติดต่อ */}
          <FieldGroup className="grid gap-4 md:grid-cols-12">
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
            <TextField form={form} name="phone" label="โทรศัพท์หน่วยงาน" inputMode="tel" className="md:col-span-6" />
            <TextField form={form} name="email" label="อีเมล์หน่วยงาน" type="email" className="md:col-span-6" />
          </FieldGroup>

          {/* ข้อมูลสัญญาและงบประมาณ */}
          <div className="space-y-4 border-t pt-5">
            <div className="text-sm font-semibold text-foreground">ข้อมูลสัญญาและงบประมาณ</div>
            <FieldGroup className="grid gap-4 md:grid-cols-12">
              <DateField control={form.control} name="startDate" label="วันเริ่มงาน" className="md:col-span-4" />
              <DateField control={form.control} name="endDate" label="วันสิ้นสุดงาน" className="md:col-span-4" />
              <Field className="md:col-span-4">
                <FieldLabel htmlFor="contractDuration">ระยะเวลาสัญญา</FieldLabel>
                <Input id="contractDuration" value={contractDuration} readOnly className="bg-muted font-medium" />
              </Field>

              <TextField form={form} name="awardedYear" label="ปีที่ได้งาน (พ.ศ.)" type="number" className="md:col-span-3" />
              <Controller
                control={form.control}
                name="awardedMonth"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid} className="md:col-span-3">
                    <FieldLabel htmlFor="awardedMonth">เดือนที่ได้งาน</FieldLabel>
                    <select id="awardedMonth" aria-invalid={fieldState.invalid} className={SELECT_CLASS} {...field}>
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
              <MoneyField form={form} name="contractValue" label="มูลค่าของงาน (บาท)" className="md:col-span-6" />

              <PenaltyField form={form} className="md:col-span-6" />
              <IntegerField form={form} name="headcount" label="จำนวนพนักงาน (คน)" className="md:col-span-3" />
              <IntegerField form={form} name="reserveHeadcount" label="พนักงานสำรอง (คน)" className="md:col-span-3" />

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
          </div>
        </CardContent>
      </Card>

      {/* การ์ดข้อมูลรถ */}
      {showVehicles && (
        <Card className="overflow-hidden pt-0 shadow-sm">
          <CardHeader className="bg-primary py-3.5 text-primary-foreground">
            <CardTitle className="flex items-center gap-2 text-base">
              <CarFront className="size-4" />
              รถ
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-6">
            {vehicleFields.map((item, index) => {
              const errors = form.formState.errors.vehicles?.[index]
              const isOtherVehicleType = vehicleTypes?.[index]?.vehicleType === "อื่น ๆ"
              return (
                <div key={item.id} className="space-y-5 rounded-xl border bg-card p-5 shadow-xs">
                  <div className="flex items-center justify-between border-b pb-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <CarFront className="size-4 text-primary" />
                      รถคันที่ {index + 1}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => removeVehicle(index)}
                      aria-label={`ลบรถคันที่ ${index + 1}`}
                    >
                      <Trash2 className="text-destructive" />
                    </Button>
                  </div>

                  {/* ข้อมูลตัวรถ */}
                  <FieldGroup className="grid gap-4 md:grid-cols-12">
                    <VehicleTextField form={form} index={index} name="plateNo" label="ทะเบียน" required className="md:col-span-3" />
                    <VehicleTextField form={form} index={index} name="plateProvince" label="จังหวัด" className="md:col-span-3" />
                    <Controller
                      control={form.control}
                      name={`vehicles.${index}.vehicleType`}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid} className={isOtherVehicleType ? "md:col-span-3" : "md:col-span-6"}>
                          <FieldLabel htmlFor={`vehicles.${index}.vehicleType`}>ประเภทรถ</FieldLabel>
                          <select
                            id={`vehicles.${index}.vehicleType`}
                            aria-invalid={fieldState.invalid}
                            className={SELECT_CLASS}
                            {...field}
                          >
                            <option value="">-- เลือกประเภทรถ --</option>
                            {vehicleTypeOptions.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                          <FieldError errors={[fieldState.error]} />
                        </Field>
                      )}
                    />
                    {isOtherVehicleType && (
                      <VehicleTextField
                        form={form}
                        index={index}
                        name="vehicleTypeOther"
                        label="ระบุประเภทรถ"
                        required
                        className="md:col-span-3"
                      />
                    )}
                    <VehicleTextField form={form} index={index} name="brand" label="ยี่ห้อ" className="md:col-span-3" />
                    <VehicleTextField form={form} index={index} name="model" label="รุ่น" className="md:col-span-3" />
                    <VehicleTextField form={form} index={index} name="color" label="สี" className="md:col-span-3" />
                    <VehicleTextField form={form} index={index} name="modelYear" label="ปีรถ" inputMode="numeric" className="md:col-span-3" />
                    <VehicleTextField form={form} index={index} name="chassisNo" label="เลขตัวถัง" className="md:col-span-6" />
                    <VehicleTextField form={form} index={index} name="engineNo" label="เลขเครื่อง" className="md:col-span-6" />
                  </FieldGroup>

                  {/* คนขับและค่าเช่า */}
                  <div className="space-y-4 border-t pt-4">
                    <FieldGroup className="grid gap-4 md:grid-cols-12">
                      <Controller
                        control={form.control}
                        name={`vehicles.${index}.withDriver`}
                        render={({ field, fieldState }) => (
                          <Field data-invalid={fieldState.invalid} className="md:col-span-3">
                            <FieldLabel htmlFor={`vehicles.${index}.withDriver`}>พร้อมคนขับหรือไม่</FieldLabel>
                            <select
                              id={`vehicles.${index}.withDriver`}
                              aria-invalid={fieldState.invalid}
                              className={SELECT_CLASS}
                              {...field}
                            >
                              <option value="">-- ไม่ระบุ --</option>
                              {vehicleDriverOptions.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                            <FieldError errors={[fieldState.error]} />
                          </Field>
                        )}
                      />
                      <VehicleTextField form={form} index={index} name="driverName" label="ชื่อคนขับ" className="md:col-span-5" />
                      <Controller
                        control={form.control}
                        name={`vehicles.${index}.monthlyRent`}
                        render={({ field, fieldState }) => (
                          <Field data-invalid={fieldState.invalid} className="md:col-span-2">
                            <FieldLabel htmlFor={`vehicles.${index}.monthlyRent`}>ค่าเช่า/เดือน (บาท)</FieldLabel>
                            <Input
                              id={`vehicles.${index}.monthlyRent`}
                              inputMode="decimal"
                              className="text-right"
                              aria-invalid={fieldState.invalid}
                              value={formatMoneyInput(field.value ?? "")}
                              onChange={(event) => field.onChange(formatMoneyInput(event.target.value))}
                              onBlur={field.onBlur}
                              name={field.name}
                              ref={field.ref}
                            />
                            <FieldError errors={[fieldState.error]} />
                          </Field>
                        )}
                      />
                      <Controller
                        control={form.control}
                        name={`vehicles.${index}.vatType`}
                        render={({ field, fieldState }) => (
                          <Field data-invalid={fieldState.invalid} className="md:col-span-2">
                            <FieldLabel htmlFor={`vehicles.${index}.vatType`}>VAT</FieldLabel>
                            <select
                              id={`vehicles.${index}.vatType`}
                              aria-invalid={fieldState.invalid}
                              className={SELECT_CLASS}
                              {...field}
                            >
                              <option value="">-- ไม่ระบุ --</option>
                              {vehicleVatOptions.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                            <FieldError errors={[fieldState.error]} />
                          </Field>
                        )}
                      />
                    </FieldGroup>
                  </div>

                  {/* วันหมดอายุ พ.ร.บ. / ภาษี / ประกัน */}
                  <div className="space-y-4 border-t pt-4">
                    <FieldGroup className="grid gap-4 md:grid-cols-12">
                      <VehicleDateField
                        form={form}
                        index={index}
                        name="compulsoryInsuranceExpiresAt"
                        label="วันหมดอายุ พ.ร.บ."
                        className="md:col-span-4"
                      />
                      <VehicleDateField
                        form={form}
                        index={index}
                        name="taxExpiresAt"
                        label="วันหมดอายุภาษีรถ"
                        className="md:col-span-4"
                      />
                      <VehicleDateField
                        form={form}
                        index={index}
                        name="insuranceExpiresAt"
                        label="วันหมดอายุประกัน"
                        className="md:col-span-4"
                      />
                      <VehicleTextField form={form} index={index} name="insuranceCompany" label="บริษัทประกัน" className="md:col-span-6" />
                      <VehicleTextField form={form} index={index} name="insurancePolicyNo" label="เลขกรมธรรม์" className="md:col-span-6" />
                      <Controller
                        control={form.control}
                        name={`vehicles.${index}.note`}
                        render={({ field, fieldState }) => (
                          <Field data-invalid={fieldState.invalid} className="md:col-span-12">
                            <FieldLabel htmlFor={`vehicles.${index}.note`}>หมายเหตุ</FieldLabel>
                            <Textarea id={`vehicles.${index}.note`} rows={2} aria-invalid={fieldState.invalid} {...field} />
                            <FieldError errors={[fieldState.error]} />
                          </Field>
                        )}
                      />
                    </FieldGroup>
                  </div>

                  {errors?.plateNo && <div className="mt-2 text-sm text-destructive">{errors.plateNo.message}</div>}
                </div>
              )
            })}
            {vehicleFields.length === 0 && (
              <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                ยังไม่มีข้อมูลรถ
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                appendVehicle({
                  plateNo: "",
                  plateProvince: "",
                  vehicleType: "",
                  vehicleTypeOther: "",
                  brand: "",
                  model: "",
                  color: "",
                  modelYear: "",
                  chassisNo: "",
                  engineNo: "",
                  withDriver: "",
                  driverName: "",
                  monthlyRent: "",
                  vatType: "",
                  taxExpiresAt: "",
                  compulsoryInsuranceExpiresAt: "",
                  insuranceCompany: "",
                  insurancePolicyNo: "",
                  insuranceExpiresAt: "",
                  note: "",
                })
              }
            >
              <Plus />
              เพิ่มรถ
            </Button>
          </CardContent>
        </Card>
      )}

      {/* การ์ดที่ 2: รายชื่อผู้ติดต่อ */}
      <Card className="overflow-hidden pt-0 shadow-sm">
        <CardHeader className="bg-primary py-3.5 text-primary-foreground">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4" />
            รายชื่อผู้ติดต่อ
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4 pt-6">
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
  name: Exclude<keyof CustomerInput, "contacts" | "vehicles">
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
            {required && <span className="text-destructive"> *</span>}
          </FieldLabel>
          <Input id={name} aria-invalid={fieldState.invalid} {...inputProps} {...field} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

type VehicleFieldName =
  | "plateNo"
  | "plateProvince"
  | "vehicleTypeOther"
  | "brand"
  | "model"
  | "color"
  | "modelYear"
  | "chassisNo"
  | "engineNo"
  | "driverName"
  | "insuranceCompany"
  | "insurancePolicyNo"

function VehicleTextField({
  form,
  index,
  name,
  label,
  required,
  className,
  ...inputProps
}: {
  form: ReturnType<typeof useForm<CustomerInput>>
  index: number
  name: VehicleFieldName
  label: string
  required?: boolean
  className?: string
} & Omit<React.ComponentProps<typeof Input>, "form" | "name">) {
  return (
    <Controller
      control={form.control}
      name={`vehicles.${index}.${name}`}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className={className}>
          <FieldLabel htmlFor={`vehicles.${index}.${name}`}>
            {label}
            {required && <span className="text-destructive"> *</span>}
          </FieldLabel>
          <Input
            id={`vehicles.${index}.${name}`}
            aria-invalid={fieldState.invalid}
            {...inputProps}
            {...field}
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

function VehicleDateField({
  form,
  index,
  name,
  label,
  className,
}: {
  form: ReturnType<typeof useForm<CustomerInput>>
  index: number
  name: "taxExpiresAt" | "compulsoryInsuranceExpiresAt" | "insuranceExpiresAt"
  label: string
  className?: string
}) {
  return (
    <Controller
      control={form.control}
      name={`vehicles.${index}.${name}`}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className={className}>
          <FieldLabel htmlFor={`vehicles.${index}.${name}`}>{label}</FieldLabel>
          <Input
            id={`vehicles.${index}.${name}`}
            type="date"
            aria-invalid={fieldState.invalid}
            {...field}
          />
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
                className={SELECT_CLASS}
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

function formatContractDuration(startDate: string, endDate: string) {
  if (!startDate || !endDate) return "กรุณากรอกวันเริ่มงานและวันสิ้นสุดงาน"
  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return "ไม่สามารถคำนวณได้"
  }
  let months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth()
  if (end.getDate() < start.getDate()) months -= 1
  if (months < 0) months = 0
  const years = Math.floor(months / 12)
  const remainingMonths = months % 12
  return `${years} ปี ${remainingMonths} เดือน`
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