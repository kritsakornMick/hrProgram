"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Building, Plus, Save, Trash2, UserCheck, Users, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { DateField, type SearchOption } from "@/components/form/fields"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { runAction } from "@/lib/run-action"
import { createCustomer, searchCustomerInterviewWorkerOptions, updateCustomer } from "./actions"
import { customerSchema, customerStatusOptions, type CustomerInput } from "./schema"

type CompanyOption = {
  id: number
  nameTh: string
}

type Props = {
  customerId?: number
  companies: CompanyOption[]
  interviewOptions?: SearchOption[]
  defaultValues: CustomerInput
}

type ActiveTab = "general" | "workers"

const EMPTY_CONTACT = { name: "", department: "", phone: "", email: "", note: "" }
const EMPTY_WORKER = {
  mode: "interview" as "interview" | "manual",
  interviewId: "",
  name: "",
  position: "",
  startDate: "",
  endDate: "",
  equipment: "",
  note: "",
}

function stripInterviewPosition(label: string) {
  const match = /^(.*?)\s*\([^)]+\)$/.exec(label)
  return (match?.[1] ?? label).trim()
}

function extractInterviewPosition(label: string) {
  const match = /\(([^)]+)\)$/.exec(label)
  return match?.[1]?.trim() ?? ""
}

export function CustomerForm({ customerId, companies, interviewOptions = [], defaultValues }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [activeTab, setActiveTab] = useState<ActiveTab>("general")
  const [options, setOptions] = useState<SearchOption[]>(interviewOptions)
  const [query, setQuery] = useState("")

  const form = useForm<CustomerInput>({
    resolver: zodResolver(customerSchema),
    defaultValues,
  })

  const startDate = useWatch({ control: form.control, name: "startDate" })
  const headcountValue = useWatch({ control: form.control, name: "headcount" })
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

  useEffect(() => {
    if (!customerId || activeTab !== "workers") return
    let cancelled = false
    const timer = setTimeout(() => {
      void searchCustomerInterviewWorkerOptions(customerId, query).then((res) => {
        if (!cancelled && res.ok && res.data) setOptions(res.data)
      })
    }, 200)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [customerId, activeTab, query])

  const contactArray = useFieldArray({ control: form.control, name: "contacts" })
  const workerArray = useFieldArray({ control: form.control, name: "workers" })

  const [newContact, setNewContact] = useState(EMPTY_CONTACT)
  const newContactNameRef = useRef<HTMLInputElement>(null)
  const hasNewContact = Object.values(newContact).some((value) => value.trim() !== "")
  const contactErrors = form.formState.errors.contacts

  const [newWorker, setNewWorker] = useState(EMPTY_WORKER)
  const workerErrors = form.formState.errors.workers

  const targetHeadcount = Number(headcountValue)
  const currentWorkers = useWatch({ control: form.control, name: "workers" }) ?? []
  const usedInterviewIds = new Set(currentWorkers.map((w) => w.interviewId.trim()).filter(Boolean))
  const usedNames = new Set(currentWorkers.map((w) => w.name.trim().toLowerCase()).filter(Boolean))

  function handleAddContact() {
    if (!newContact.name.trim()) {
      toast.error("กรุณาระบุชื่อผู้ติดต่อก่อนเพิ่มรายการ")
      newContactNameRef.current?.focus()
      return false
    }
    contactArray.append({
      name: newContact.name.trim(),
      department: newContact.department.trim(),
      phone: newContact.phone.trim(),
      email: newContact.email.trim(),
      note: newContact.note.trim(),
    })
    setNewContact(EMPTY_CONTACT)
    return true
  }

  function handleSelectInterview(interviewId: string) {
    const picked = options.find((opt) => opt.value === interviewId)
    setNewWorker((prev) => ({
      ...prev,
      interviewId,
      name: picked ? stripInterviewPosition(picked.label) : prev.name,
      position: picked ? extractInterviewPosition(picked.label) || prev.position : prev.position,
    }))
  }

  function handleAddWorker() {
    const trimmedInterviewId = newWorker.interviewId.trim()
    const trimmedName = newWorker.name.trim()

    if (newWorker.mode === "interview" && !trimmedInterviewId) {
      toast.error("กรุณาเลือกผู้ผ่านสัมภาษณ์ของหน่วยงานนี้ก่อนเพิ่มรายการ")
      return
    }
    if (!trimmedName) {
      toast.error("กรุณาระบุชื่อพนักงานก่อนเพิ่มรายการ")
      return
    }
    if (trimmedInterviewId && usedInterviewIds.has(trimmedInterviewId)) {
      toast.error("เลือกพนักงานจากการสัมภาษณ์คนเดิมซ้ำในหน่วยงานเดียวกันไม่ได้")
      return
    }
    if (usedNames.has(trimmedName.toLowerCase())) {
      toast.error("มีชื่อพนักงานนี้ในหน่วยงานเดียวกันแล้ว ไม่สามารถเพิ่มซ้ำได้")
      return
    }
    if (newWorker.startDate && newWorker.endDate && newWorker.endDate < newWorker.startDate) {
      toast.error("วันสิ้นสุดต้องไม่ก่อนวันเริ่มงาน")
      return
    }

    workerArray.append({
      interviewId: newWorker.mode === "interview" ? trimmedInterviewId : "",
      name: trimmedName,
      position: newWorker.position.trim(),
      startDate: newWorker.startDate,
      endDate: newWorker.endDate,
      equipment: newWorker.equipment.trim(),
      note: newWorker.note.trim(),
    })
    setNewWorker((prev) => ({
      ...EMPTY_WORKER,
      mode: prev.mode,
    }))
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (hasNewContact && !handleAddContact()) return
    void form.handleSubmit(onSubmit, (errors) => {
      const hasGeneralError = Object.keys(errors).some((key) => key !== "workers")
      if (hasGeneralError) {
        setActiveTab("general")
      } else if (errors.workers) {
        setActiveTab("workers")
      }
      toast.error("กรุณาตรวจสอบช่องที่มีข้อความสีแดง")
    })()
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

      {/* แถบสลับหน้าแก้ไข */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        <Button
          type="button"
          variant={activeTab === "general" ? "default" : "outline"}
          onClick={() => setActiveTab("general")}
        >
          <Building className="size-4" />
          รายละเอียดและผู้ติดต่อ
        </Button>
        <Button
          type="button"
          variant={activeTab === "workers" ? "default" : "outline"}
          onClick={() => setActiveTab("workers")}
        >
          <UserCheck className="size-4" />
          พนักงาน ({currentWorkers.length}
          {Number.isFinite(targetHeadcount) && targetHeadcount > 0 ? ` จาก ${targetHeadcount} คน` : " คน"})
        </Button>
      </div>

      {activeTab === "general" ? (
        <>
          <Card className="overflow-hidden pt-0">
            <CardHeader className="bg-primary py-3.5 text-primary-foreground">
              <CardTitle className="flex items-center gap-2 text-base">
                <Building className="size-4" />
                รายละเอียดหน่วยงานลูกค้าในเครือ
              </CardTitle>
            </CardHeader>

            <CardContent className="pt-6">
              <FieldGroup className="grid gap-5 md:grid-cols-12">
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

                <TextField form={form} name="name" label="ชื่อหน่วยงาน" required className="md:col-span-7" />
                <TextField form={form} name="jobName" label="ชื่องาน" className="md:col-span-5" />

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

                <TextField form={form} name="phone" label="โทรศัพท์หน่วยงาน" inputMode="tel" className="md:col-span-3" />
                <TextField form={form} name="email" label="อีเมล์หน่วยงาน" type="email" className="md:col-span-3" />
                <DateField control={form.control} name="startDate" label="วันเริ่มงาน" className="md:col-span-3" />
                <DateField control={form.control} name="endDate" label="วันสิ้นสุดงาน" className="md:col-span-3" />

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

                <MoneyField form={form} name="contractValue" label="มูลค่าของงาน (บาท)" className="md:col-span-4" />
                <MoneyField form={form} name="dailyPenalty" label="ค่าปรับต่อวัน (บาท)" className="md:col-span-4" />
                <IntegerField form={form} name="headcount" label="จำนวนพนักงาน (คน)" className="md:col-span-2" />
                <IntegerField
                  form={form}
                  name="reserveHeadcount"
                  label="พนักงานสำรอง (คน)"
                  className="md:col-span-2"
                />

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

          <Card className="overflow-hidden pt-0">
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
                  {contactArray.fields.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        ยังไม่มีรายชื่อผู้ติดต่อ (กรอกข้อมูลด้านบนแล้วกดปุ่ม “เพิ่มผู้ติดต่อ”)
                      </TableCell>
                    </TableRow>
                  )}
                  {contactArray.fields.map((item, index) => (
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
                          onClick={() => contactArray.remove(index)}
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
        </>
      ) : (
        <Card className="overflow-hidden pt-0">
          <CardHeader className="bg-primary py-3.5 text-primary-foreground">
            <CardTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2">
                <UserCheck className="size-4" />
                พนักงานประจำหน่วยงานและอุปกรณ์ที่แจก
              </span>
              <span className="rounded-md bg-background/15 px-2.5 py-1 text-xs font-medium">
                {currentWorkers.length}
                {Number.isFinite(targetHeadcount) && targetHeadcount > 0 ? ` จาก ${targetHeadcount} คน` : " คน"}
              </span>
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-4 pt-6">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={newWorker.mode === "interview" ? "default" : "outline"}
                onClick={() => setNewWorker((prev) => ({ ...prev, mode: "interview" }))}
              >
                เลือกจากคนที่ผ่านสัมภาษณ์ของหน่วยงานนี้
              </Button>
              <Button
                type="button"
                size="sm"
                variant={newWorker.mode === "manual" ? "default" : "outline"}
                onClick={() => setNewWorker((prev) => ({ ...prev, mode: "manual", interviewId: "" }))}
              >
                พิมพ์ชื่อเอง
              </Button>
            </div>

            <div className="grid gap-3 md:grid-cols-12">
              {newWorker.mode === "interview" ? (
                <>
                  <div className="md:col-span-3">
                    <Input
                      placeholder="ค้นหาชื่อผู้ผ่านสัมภาษณ์..."
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <select
                      aria-label="เลือกผู้ผ่านสัมภาษณ์ของหน่วยงานนี้"
                      className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                      value={newWorker.interviewId}
                      onChange={(e) => handleSelectInterview(e.target.value)}
                    >
                      <option value="">-- เลือกผู้ผ่านสัมภาษณ์ --</option>
                      {options.map((opt) => (
                        <option key={opt.value} value={opt.value} disabled={usedInterviewIds.has(opt.value)}>
                          {opt.label}
                          {usedInterviewIds.has(opt.value) ? " (เลือกแล้ว)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <div className="md:col-span-7">
                  <Input
                    placeholder="ชื่อพนักงาน (พิมพ์เอง)"
                    value={newWorker.name}
                    onChange={(e) => setNewWorker((prev) => ({ ...prev, name: e.target.value }))}
                  />
                </div>
              )}

              <div className="md:col-span-3">
                <Input
                  placeholder="ตำแหน่ง"
                  value={newWorker.position}
                  onChange={(e) => setNewWorker((prev) => ({ ...prev, position: e.target.value }))}
                />
              </div>
              <div className="md:col-span-2">
                <Button
                  type="button"
                  onClick={handleAddWorker}
                  className="w-full bg-brand-orange text-white hover:bg-brand-orange/90"
                >
                  <Plus />
                  เพิ่มพนักงาน
                </Button>
              </div>

              <div className="md:col-span-3">
                <Input
                  type="date"
                  aria-label="วันเริ่มงานพนักงาน"
                  value={newWorker.startDate}
                  onChange={(e) => setNewWorker((prev) => ({ ...prev, startDate: e.target.value }))}
                />
              </div>
              <div className="md:col-span-3">
                <Input
                  type="date"
                  aria-label="วันสิ้นสุดงานพนักงาน"
                  value={newWorker.endDate}
                  onChange={(e) => setNewWorker((prev) => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
              <div className="md:col-span-3">
                <Input
                  placeholder="อุปกรณ์ที่แจก เช่น เสื้อ 2 ตัว, หมวก 1 ใบ"
                  value={newWorker.equipment}
                  onChange={(e) => setNewWorker((prev) => ({ ...prev, equipment: e.target.value }))}
                />
              </div>
              <div className="md:col-span-3">
                <Input
                  placeholder="หมายเหตุ"
                  value={newWorker.note}
                  onChange={(e) => setNewWorker((prev) => ({ ...prev, note: e.target.value }))}
                />
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ชื่อ</TableHead>
                  <TableHead>ตำแหน่ง</TableHead>
                  <TableHead>วันเริ่ม</TableHead>
                  <TableHead>วันสิ้นสุด</TableHead>
                  <TableHead>อุปกรณ์ที่แจก</TableHead>
                  <TableHead>หมายเหตุ</TableHead>
                  <TableHead className="w-16 text-center">ลบ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workerArray.fields.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      ยังไม่มีพนักงานในหน่วยงานนี้
                    </TableCell>
                  </TableRow>
                )}
                {workerArray.fields.map((item, index) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Input
                        {...form.register(`workers.${index}.name`)}
                        aria-invalid={Boolean(workerErrors?.[index]?.name)}
                        className="h-8"
                      />
                      <FieldError errors={[workerErrors?.[index]?.name]} className="text-xs" />
                      <FieldError errors={[workerErrors?.[index]?.interviewId]} className="text-xs" />
                    </TableCell>
                    <TableCell>
                      <Input {...form.register(`workers.${index}.position`)} className="h-8" />
                    </TableCell>
                    <TableCell>
                      <Input type="date" {...form.register(`workers.${index}.startDate`)} className="h-8" />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="date"
                        {...form.register(`workers.${index}.endDate`)}
                        aria-invalid={Boolean(workerErrors?.[index]?.endDate)}
                        className="h-8"
                      />
                      <FieldError errors={[workerErrors?.[index]?.endDate]} className="text-xs" />
                    </TableCell>
                    <TableCell>
                      <Input
                        {...form.register(`workers.${index}.equipment`)}
                        placeholder="เสื้อ 2 ตัว, หมวก 1 ใบ"
                        className="h-8"
                      />
                    </TableCell>
                    <TableCell>
                      <Input {...form.register(`workers.${index}.note`)} placeholder="หมายเหตุ" className="h-8" />
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => workerArray.remove(index)}
                        aria-label={`ลบพนักงาน ${item.name}`}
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
      )}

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
  name: Exclude<keyof CustomerInput, "contacts" | "workers">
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
            onChange={(event) => field.onChange(formatMoneyInput(event.target.value))}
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