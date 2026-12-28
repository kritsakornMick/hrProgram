"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Plus, Save, Trash2, UserCheck } from "lucide-react"
import { useTransition } from "react"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { DateField, SearchSelectField, TextField } from "@/components/form/fields"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldError } from "@/components/ui/field"
import { formatThaiDate } from "@/lib/dates"
import { runAction } from "@/lib/run-action"
import { saveCustomerWorkers, searchCustomerInterviewOptions } from "./actions"
import type { CustomerInterviewOption } from "./options"
import { customerWorkersSchema, type CustomerWorkersInput, emptyCustomerWorker } from "./schema"

type Props = {
  customerId: number
  /** จำนวนพนักงานหลักตามสัญญา */
  headcount: number | null
  interviewOptions: CustomerInterviewOption[]
  canEdit: boolean
  /** เวอร์ชันของรายชื่อตอนเปิดหน้า */
  version: string
  defaultValues: CustomerWorkersInput
}

/** พนักงานประจำหน่วยงานและอุปกรณ์ที่แจก ส่วนเดียวของหน่วยงานลูกค้าที่ HR กรอกเอง */
export function CustomerWorkers({ canEdit, ...props }: Props) {
  return canEdit ? <WorkersForm {...props} /> : <WorkersList {...props} />
}

function WorkersCard({ count, headcount, children }: { count: number; headcount: number | null; children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden pt-0 shadow-sm">
      <CardHeader className="bg-primary py-3.5 text-primary-foreground">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <UserCheck className="size-4 shrink-0" />
            พนักงานและอุปกรณ์ที่แจก
          </span>
          <span className="text-sm font-medium">
            {count}
            {headcount ? ` จาก ${headcount}` : ""} คน
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-6">{children}</CardContent>
    </Card>
  )
}

function WorkersList({ headcount, defaultValues: { workers } }: Omit<Props, "canEdit">) {
  return (
    <WorkersCard count={workers.length} headcount={headcount}>
      {workers.length === 0 && <p className="text-sm text-muted-foreground">ยังไม่มีพนักงานในหน่วยงานนี้</p>}
      {workers.map((worker) => (
        <div key={worker.id} className="rounded-lg border p-3 text-sm">
          <p className="font-medium break-words">{[worker.name, worker.position].filter(Boolean).join(" · ")}</p>
          <p className="break-words text-muted-foreground">
            {[
              worker.startDate && `เริ่มงาน ${formatThaiDate(worker.startDate)}`,
              worker.endDate && `สิ้นสุด ${formatThaiDate(worker.endDate)}`,
              worker.equipment && `อุปกรณ์ ${worker.equipment}`,
              worker.note,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      ))}
    </WorkersCard>
  )
}

function WorkersForm({ customerId, version, headcount, interviewOptions, defaultValues }: Omit<Props, "canEdit">) {
  const [pending, startTransition] = useTransition()
  const form = useForm<CustomerWorkersInput>({ resolver: zodResolver(customerWorkersSchema), defaultValues })
  const { control } = form
  const { fields, append, remove } = useFieldArray({ control, name: "workers" })
  const workers = useWatch({ control, name: "workers" })
  const { errors, isDirty } = form.formState
  // ช่องเลือกแยกจากฟอร์มหลัก: เลือกแล้วเพิ่มลงรายชื่อทันที จึงไม่มีค่าค้างที่ลืมกดเพิ่ม
  const picker = useForm({ defaultValues: { workerInterviewId: "" } })

  const usedInterviewIds = new Set(workers.map((worker) => worker.interviewId))
  const availableOptions = interviewOptions.filter((option) => !usedInterviewIds.has(option.value))

  function handlePick(option: CustomerInterviewOption | null) {
    if (!option) return
    picker.reset()
    const name = option.name.trim().toLowerCase()
    if (usedInterviewIds.has(option.value) || workers.some((worker) => worker.name.trim().toLowerCase() === name)) {
      toast.error(`${option.name} อยู่ในรายชื่อของหน่วยงานนี้แล้ว`)
      return
    }
    append(
      {
        ...emptyCustomerWorker,
        interviewId: option.value,
        name: option.name,
        position: option.position,
        startDate: option.startDate,
      },
      { focusName: `workers.${workers.length}.equipment` },
    )
  }

  function onSubmit(values: CustomerWorkersInput) {
    startTransition(async () => {
      const result = await runAction(() => saveCustomerWorkers(customerId, values, version))
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      form.reset(values)
      toast.success(result.message)
    })
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit(onSubmit, () => toast.error("กรุณาตรวจสอบช่องที่มีข้อความสีแดง"))}
    >
      <UnsavedChangesGuard when={isDirty} />
      <WorkersCard count={workers.length} headcount={headcount}>
        <SearchSelectField
          control={picker.control}
          name="workerInterviewId"
          label="เพิ่มจากคนที่ผ่านสัมภาษณ์ของหน่วยงานนี้"
          initialOptions={availableOptions}
          search={(query) => searchCustomerInterviewOptions(customerId, query)}
          onOptionChange={handlePick}
          placeholder="-- เลือกแล้วเพิ่มลงรายชื่อทันที --"
          searchPlaceholder="พิมพ์ชื่อหรือตำแหน่งเพื่อค้นหา"
          className="max-w-xl"
        />

        {fields.map((item, index) => {
          const name = workers[index]?.name.trim() || `คนที่ ${index + 1}`
          return (
            <div key={item.id} className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-foreground">
                  คนที่ {index + 1}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {item.interviewId ? `จากการสัมภาษณ์ #${item.interviewId}` : "พิมพ์ชื่อเอง"}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => remove(index)}
                  aria-label={`ลบพนักงาน ${name}`}
                >
                  <Trash2 className="text-destructive" />
                </Button>
              </div>
              <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-12">
                <TextField control={control} name={`workers.${index}.name`} label="ชื่อพนักงาน" required className="xl:col-span-4" />
                <TextField control={control} name={`workers.${index}.position`} label="ตำแหน่ง" className="xl:col-span-4" />
                <DateField control={control} name={`workers.${index}.startDate`} label="วันเริ่มงาน" className="xl:col-span-2" />
                <DateField control={control} name={`workers.${index}.endDate`} label="วันสิ้นสุด" className="xl:col-span-2" />
                <TextField
                  control={control}
                  name={`workers.${index}.equipment`}
                  label="อุปกรณ์ที่แจก"
                  placeholder="เช่น เสื้อ 2 ตัว, หมวก 1 ใบ"
                  className="xl:col-span-7"
                />
                <TextField control={control} name={`workers.${index}.note`} label="หมายเหตุ" className="xl:col-span-5" />
              </div>
            </div>
          )
        })}
        {fields.length === 0 && (
          <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
            ยังไม่มีพนักงานในหน่วยงานนี้
          </div>
        )}
        <FieldError errors={[errors.workers?.root, { message: errors.workers?.message }]} />
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="outline" onClick={() => append(emptyCustomerWorker)}>
            <Plus />
            เพิ่มพนักงาน (พิมพ์ชื่อเอง)
          </Button>
          <Button type="submit" disabled={pending || !isDirty}>
            <Save />
            {pending ? "กำลังบันทึก..." : "บันทึกรายชื่อพนักงาน"}
          </Button>
        </div>
      </WorkersCard>
    </form>
  )
}
