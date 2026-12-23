"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Building2, Eye, FileSignature, Loader2, PencilLine, Printer, Save, UserPen, UserRound, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition } from "react"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import type { ReferralParties, StaffOption } from "@/app/(app)/interview-referrals/types"
import { A4Frame } from "@/components/document/a4-sheet"
import { searchInterviewOptions } from "@/app/(app)/interviews/option-actions"
import {
  DateField,
  type SearchOption,
  SearchSelectField,
  SelectField,
  TextareaField,
  TextField,
} from "@/components/form/fields"
import { FormSection } from "@/components/form/form-section"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { runAction } from "@/lib/run-action"
import { createAssignment, loadAssignmentParties, updateAssignment } from "./actions"
import { AssignmentDocument } from "./assignment-document"
import {
  assignmentPartyFields,
  assignmentSchema,
  emptyAssignment,
  type AssignmentInput,
  type AssignmentPartyFields,
} from "./schema"

type Props = {
  /** มี recordId = แก้ไข, ไม่มี = เพิ่มใหม่ */
  recordId?: number
  defaultValues: AssignmentInput
  interviewOptions: SearchOption[]
  staffOptions: StaffOption[]
  /** ข้อมูลพนักงานของการสัมภาษณ์ที่บันทึกไว้ (หน้าแก้ไข / เปิดจาก ?interviewId=) */
  initialParties: ReferralParties | null
}

/**
 * ฟอร์มหนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน
 * ซ้าย = ช่องกรอก, ขวา = ตัวอย่างกระดาษ A4 ที่เปลี่ยนตามทันที (จอเล็กสลับดูด้วยแท็บ)
 * พิมพ์ได้หลังบันทึกแล้วเท่านั้น (เอกสารที่พิมพ์ต้องตรงกับที่เก็บในระบบ)
 */
export function AssignmentForm({ recordId, defaultValues, interviewOptions, staffOptions, initialParties }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [view, setView] = useState<"form" | "preview">("form")
  const form = useForm<AssignmentInput>({ resolver: zodResolver(assignmentSchema), defaultValues })
  const { control } = form
  const values = { ...emptyAssignment, ...useWatch({ control }) }
  const { isDirty } = form.formState

  // ข้อมูลพนักงานจากใบสมัคร/การสัมภาษณ์: โหลดเมื่อเปลี่ยนการสัมภาษณ์ แล้วเติมลงช่องในฟอร์ม (แก้ต่อได้)
  // หน้าแก้ไขเปิดมาด้วยการสัมภาษณ์เดิม ไม่โหลดซ้ำ จึงไม่ทับค่าที่บันทึกไว้
  const [loadedParties, setLoadedParties] = useState(initialParties)
  const parties = loadedParties && String(loadedParties.interviewId) === values.interviewId ? loadedParties : null
  const loadingParties = values.interviewId !== "" && !parties

  useEffect(() => {
    if (!values.interviewId || String(loadedParties?.interviewId) === values.interviewId) return
    let cancelled = false
    void runAction(() => loadAssignmentParties(Number(values.interviewId))).then((result) => {
      if (cancelled) return
      if (result.ok && result.data) {
        setLoadedParties(result.data)
        const fields = assignmentPartyFields(result.data, form.getValues("documentDate"))
        for (const key of Object.keys(fields) as (keyof AssignmentPartyFields)[]) {
          form.setValue(key, fields[key], { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
        }
      } else if (!result.ok) toast.error(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [values.interviewId, loadedParties?.interviewId, form])

  const issuer = staffOptions.find((s) => s.value === values.issuedById) ?? null

  function onSubmit(data: AssignmentInput) {
    startTransition(async () => {
      const result = await runAction(() => (recordId ? updateAssignment(recordId, data) : createAssignment(data)))
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof AssignmentInput, { message: messages[0] }, { shouldFocus: true })
        }
        return
      }
      toast.success(result.message)
      form.reset(data)
      // ใบใหม่: ไปหน้าแก้ไขของลำดับที่ที่ได้ จะได้กดพิมพ์ต่อได้เลย
      if (!recordId && result.data && "id" in result.data) router.replace(`/assignment-letters/${result.data.id}/edit`)
    })
  }

  const canPrint = Boolean(recordId) && !isDirty

  return (
    <form method="post"
      onSubmit={form.handleSubmit(onSubmit, () => toast.error("กรุณาตรวจสอบช่องที่มีข้อความสีแดง"))}
      noValidate
      className="space-y-4"
    >
      <UnsavedChangesGuard when={isDirty} />
      {/* จอเล็ก: สลับระหว่างฟอร์มกับตัวอย่าง */}
      <div role="tablist" aria-label="มุมมอง" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 xl:hidden">
        {(
          [
            ["form", PencilLine, "กรอกข้อมูล"],
            ["preview", Eye, "ตัวอย่างเอกสาร"],
          ] as const
        ).map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground",
              view === key && "bg-card text-foreground shadow-xs",
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
        {/* ---------- ซ้าย: ฟอร์ม ---------- */}
        <div className={cn("min-w-0 space-y-4", view === "preview" && "hidden xl:block")}>
          <FormSection icon={FileSignature} title="หนังสือส่งตัว" contentClassName="space-y-4">
            <SearchSelectField
              control={control}
              name="interviewId"
              label="การสัมภาษณ์ที่ผ่าน (พนักงานที่ส่งตัว)"
              required
              initialOptions={interviewOptions}
              search={(q) => searchInterviewOptions("/assignment-letters", q, { passedOnly: true })}
              placeholder="-- เลือกการสัมภาษณ์ --"
            />
            <PartiesNote loading={loadingParties} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={control} name="letterNo" label="เลขที่หนังสือ" placeholder="เช่น สพ.001/2569" />
              <DateField control={control} name="documentDate" label="วันที่ทำหนังสือ" required />
            </div>
            <TextField
              control={control}
              name="addressedTo"
              label="เรียน"
              required
              placeholder="เช่น ผู้จัดการฝ่ายบุคคล"
            />
          </FormSection>

          <FormSection icon={Building2} title="บริษัท ตำแหน่ง และหน่วยงาน" contentClassName="space-y-4">
            <TextField control={control} name="companyName" label="บริษัทผู้ส่งตัว" />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField control={control} name="position" label="ตำแหน่ง" />
              <TextField control={control} name="customerName" label="ประจำที่หน่วยงาน" />
            </div>
            <DateField control={control} name="startDate" label="วันที่เริ่มงาน" />
          </FormSection>

          <FormSection icon={UserRound} title="รายละเอียดผู้เข้าปฏิบัติงาน" contentClassName="space-y-4">
            <TextField control={control} name="employeeName" label="ชื่อ" required />
            <TextareaField control={control} name="employeeAddress" label="ที่อยู่" />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={control}
                name="employeeNationalId"
                label="เลขที่บัตรประชาชน"
                inputMode="numeric"
                maxLength={13}
                placeholder="ตัวเลข 13 หลัก"
              />
              <TextField control={control} name="employeeAge" label="อายุ (ปี)" inputMode="numeric" maxLength={3} />
              <TextField control={control} name="educationLevel" label="วุฒิการศึกษา" />
              <TextField control={control} name="employeePhone" label="หมายเลขโทรศัพท์" inputMode="tel" />
            </div>
          </FormSection>

          <FormSection icon={UserPen} title="ผู้ทำหนังสือ" contentClassName="space-y-4">
            <SelectField
              control={control}
              name="issuedById"
              label="พนักงานทำหนังสือ (ลงชื่อท้ายหนังสือ)"
              options={staffOptions}
              placeholder="-- เลือกพนักงาน --"
            />
          </FormSection>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Link href="/assignment-letters" className={buttonVariants({ variant: "outline", className: "min-w-28" })}>
              <X />
              ยกเลิก
            </Link>
            <Button type="submit" disabled={pending} className="min-w-28">
              {pending ? <Loader2 className="animate-spin" /> : <Save />}
              {pending ? "กำลังบันทึก..." : "บันทึก"}
            </Button>
          </div>
        </div>

        {/* ---------- ขวา: ตัวอย่าง A4 ---------- */}
        <div
          className={cn(
            "min-w-0 rounded-xl bg-muted p-3 sm:p-4 xl:sticky xl:top-[calc(var(--header-height)+1rem)]",
            "xl:max-h-[calc(100svh-var(--header-height)-2rem)] xl:overflow-y-auto",
            view === "form" && "hidden xl:block",
          )}
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">ตัวอย่างเอกสาร (A4)</p>
              <p className="text-xs text-muted-foreground">
                {canPrint ? "ตรงกับข้อมูลที่บันทึกไว้ กดพิมพ์ได้เลย" : "บันทึกก่อน จึงจะพิมพ์ได้"}
              </p>
            </div>
            <PrintButton recordId={recordId} enabled={canPrint} />
          </div>
          <A4Frame>
            <AssignmentDocument no={recordId ?? null} values={values} parties={parties} issuer={issuer} />
          </A4Frame>
        </div>
      </div>
    </form>
  )
}

/** ปุ่มพิมพ์: เปิดหน้าพิมพ์ (ข้อมูลที่บันทึกแล้ว) ในแท็บใหม่ และเปิดหน้าต่างพิมพ์ให้เอง */
function PrintButton({ recordId, enabled }: { recordId?: number; enabled: boolean }) {
  if (!recordId || !enabled) {
    return (
      <Button type="button" disabled>
        <Printer />
        พิมพ์
      </Button>
    )
  }
  return (
    <Link
      href={`/assignment-letters/${recordId}/print?auto=1`}
      // ห้าม prefetch: หน้าพิมพ์บันทึก audit "export" ตอนเปิด ถ้า prefetch จะนับว่าพิมพ์ทั้งที่ยังไม่ได้กด
      prefetch={false}
      target="_blank"
      rel="noopener"
      className={buttonVariants()}
    >
      <Printer />
      พิมพ์
    </Link>
  )
}

/** บอกที่มาของข้อมูลพนักงาน และแสดงสถานะตอนกำลังดึงจากใบสมัคร */
function PartiesNote({ loading }: { loading: boolean }) {
  if (loading) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        กำลังดึงข้อมูลพนักงานจากใบสมัคร...
      </p>
    )
  }
  return (
    <p className="text-xs text-muted-foreground">
      เลือกการสัมภาษณ์แล้วระบบเติมข้อมูลพนักงาน ตำแหน่ง หน่วยงาน บริษัท และวันที่เริ่มงานให้
      แก้ในหนังสือนี้ได้โดยไม่กระทบใบสมัคร
    </p>
  )
}
