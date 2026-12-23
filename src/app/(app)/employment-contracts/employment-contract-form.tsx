"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { FileSignature, Printer, Save, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { searchInterviewOptions } from "@/app/(app)/interviews/option-actions"
import { DateField, type SearchOption, SearchSelectField } from "@/components/form/fields"
import { FormSection } from "@/components/form/form-section"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { runAction } from "@/lib/run-action"
import { createEmploymentContract, updateEmploymentContract } from "./actions"
import { employmentContractSchema, type EmploymentContractInput } from "./schema"

type Props = {
  /** มี recordId = แก้ไข */
  recordId?: number
  defaultValues: EmploymentContractInput
  interviewOptions: SearchOption[]
  /** ลิงก์พิมพ์สัญญา (หน้า /documents) ของรายการที่บันทึกแล้ว */
  printHref?: string | null
}

export function EmploymentContractForm({ recordId, defaultValues, interviewOptions, printHref }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const form = useForm<EmploymentContractInput>({ resolver: zodResolver(employmentContractSchema), defaultValues })
  const { control } = form
  const { isDirty } = form.formState

  function onSubmit(values: EmploymentContractInput) {
    startTransition(async () => {
      const result = await runAction(() =>
        recordId ? updateEmploymentContract(recordId, values) : createEmploymentContract(values),
      )
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof EmploymentContractInput, { message: messages[0] }, { shouldFocus: true })
        }
        return
      }
      toast.success(result.message)
      form.reset(values)
      // สัญญาใหม่: ไปหน้าแก้ไข จะได้กดพิมพ์ต่อได้เลย
      if (!recordId && result.data && "id" in result.data) router.replace(`/employment-contracts/${result.data.id}/edit`)
      else router.refresh()
    })
  }

  // พิมพ์ได้เมื่อบันทึกแล้วและไม่มีการแก้ค้าง (เอกสารพิมพ์จากข้อมูลที่บันทึกแล้วเท่านั้น)
  const canPrint = Boolean(recordId && printHref) && !isDirty

  return (
    <form method="post"
      onSubmit={form.handleSubmit(onSubmit, () => toast.error("กรุณาตรวจสอบช่องที่มีข้อความสีแดง"))}
      noValidate
      className="space-y-4"
    >
      <UnsavedChangesGuard when={isDirty} />
      <FormSection icon={FileSignature} title="สัญญาจ้างงาน" contentClassName="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SearchSelectField
          control={control}
          name="interviewId"
          label="การสัมภาษณ์ที่ผ่าน (ลูกจ้าง)"
          required
          initialOptions={interviewOptions}
          search={(q) => searchInterviewOptions("/employment-contracts", q, { passedOnly: true })}
          placeholder="-- เลือกการสัมภาษณ์ --"
        />
        <DateField control={control} name="contractDate" label="วันที่ทำสัญญา" required />
      </FormSection>

      <div className="flex flex-wrap justify-end gap-2">
        {printHref &&
          (canPrint ? (
            <Link
              href={printHref}
              // ห้าม prefetch: หน้าพิมพ์บันทึก audit "export" ตอนเปิด
              prefetch={false}
              target="_blank"
              className={buttonVariants({ variant: "outline" })}
            >
              <Printer />
              พิมพ์สัญญา
            </Link>
          ) : (
            <Button type="button" variant="outline" disabled title="บันทึกก่อน จึงจะพิมพ์ได้">
              <Printer />
              พิมพ์สัญญา
            </Button>
          ))}
        <Link href="/employment-contracts" className={buttonVariants({ variant: "outline" })}>
          <X />
          ยกเลิก
        </Link>
        <Button type="submit" disabled={pending}>
          <Save />
          {pending ? "กำลังบันทึก..." : "บันทึก"}
        </Button>
      </div>
    </form>
  )
}
