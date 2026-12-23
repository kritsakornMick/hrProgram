"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Building2, Eye, FileSignature, Loader2, PencilLine, Printer, Save, UserRound, UserRoundCheck, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition } from "react"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { A4Frame } from "@/components/document/a4-sheet"
import { searchInterviewOptions } from "@/app/(app)/interviews/option-actions"
import { DateField, type SearchOption, SearchSelectField, TextareaField, TextField } from "@/components/form/fields"
import { FormSection } from "@/components/form/form-section"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { runAction } from "@/lib/run-action"
import { createBackgroundCheck, loadDocumentParties, updateBackgroundCheck } from "./actions"
import { AuthorizationDocument } from "./authorization-document"
import {
  backgroundCheckSchema,
  emptyBackgroundCheck,
  partyFieldsFrom,
  type BackgroundCheckFormInput,
  type BackgroundCheckInput,
  type PartyFields,
} from "./schema"
import type { DocumentParties } from "./types"

type Props = {
  /** มี recordId = แก้ไข, ไม่มี = เพิ่มใหม่ */
  recordId?: number
  defaultValues: BackgroundCheckInput
  interviewOptions: SearchOption[]
  /** ข้อมูลผู้มอบอำนาจของการสัมภาษณ์ที่บันทึกไว้ (หน้าแก้ไข) */
  initialParties: DocumentParties | null
}

/**
 * ฟอร์มหนังสือมอบอำนาจและตรวจประวัติ
 * ซ้าย = ช่องกรอก, ขวา = ตัวอย่างกระดาษ A4 ที่เปลี่ยนตามทันที (จอเล็กสลับดูด้วยแท็บ)
 * พิมพ์ได้หลังบันทึกแล้วเท่านั้น (เอกสารที่พิมพ์ต้องตรงกับที่เก็บในระบบ)
 */
export function BackgroundCheckForm({ recordId, defaultValues, interviewOptions, initialParties }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [view, setView] = useState<"form" | "preview">("form")
  const form = useForm<BackgroundCheckFormInput, unknown, BackgroundCheckInput>({
    resolver: zodResolver(backgroundCheckSchema),
    defaultValues,
  })
  const { control } = form
  const watchedValues = useWatch({ control })
  const values = {
    ...emptyBackgroundCheck,
    ...watchedValues,
    grantorIdExpiresAt: watchedValues.grantorIdExpiresAt ?? "",
    granteeIdExpiresAt: watchedValues.granteeIdExpiresAt ?? "",
    effectiveDate: watchedValues.effectiveDate ?? "",
  }
  const { isDirty } = form.formState

  // ข้อมูลผู้มอบอำนาจจากใบสมัคร: โหลดเมื่อเปลี่ยนการสัมภาษณ์ แล้วเติมลงช่องในฟอร์ม (แก้ต่อได้)
  // หน้าแก้ไขเปิดมาด้วยการสัมภาษณ์เดิม ไม่โหลดซ้ำ จึงไม่ทับค่าที่บันทึกไว้
  const [loadedParties, setLoadedParties] = useState(initialParties)
  const loadingParties = values.interviewId !== "" && String(loadedParties?.interviewId) !== values.interviewId

  useEffect(() => {
    if (!values.interviewId || String(loadedParties?.interviewId) === values.interviewId) return
    let cancelled = false
    void runAction(() => loadDocumentParties(Number(values.interviewId))).then((result) => {
      if (cancelled) return
      if (result.ok && result.data) {
        setLoadedParties(result.data)
        const fields = partyFieldsFrom(result.data)
        for (const key of Object.keys(fields) as (keyof PartyFields)[]) {
          form.setValue(key, fields[key], { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
        }
      } else if (!result.ok) toast.error(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [values.interviewId, loadedParties?.interviewId, form])

  function onSubmit(data: BackgroundCheckInput) {
    startTransition(async () => {
      const result = await runAction(() => (recordId ? updateBackgroundCheck(recordId, data) : createBackgroundCheck(data)))
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof BackgroundCheckInput, { message: messages[0] }, { shouldFocus: true })
        }
        return
      }
      toast.success(result.message)
      form.reset(data)
      // ใบใหม่: ไปหน้าแก้ไขของเลขที่ที่ได้ จะได้กดพิมพ์ต่อได้เลย
      if (!recordId && result.data && "id" in result.data) router.replace(`/background-checks/${result.data.id}/edit`)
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
          <FormSection icon={FileSignature} title="หนังสือมอบอำนาจ" contentClassName="space-y-4">
            <SearchSelectField
              control={control}
              name="interviewId"
              label="การสัมภาษณ์ (ผู้มอบอำนาจ)"
              required
              initialOptions={interviewOptions}
              search={(q) => searchInterviewOptions("/background-checks", q)}
              placeholder="-- เลือกการสัมภาษณ์ --"
            />
            <PartiesNote loading={loadingParties} />
            <div className="grid gap-4 sm:grid-cols-2">
              <DateField control={control} name="documentDate" label="วันที่ทำหนังสือ" required />
              <TextField control={control} name="place" label="ทำที่" placeholder="เช่น ชื่อบริษัท" />
            </div>
          </FormSection>

          <FormSection icon={UserRound} title="ผู้มอบอำนาจ / ผู้ให้ความยินยอม" contentClassName="space-y-4">
            <TextField control={control} name="grantorName" label="ชื่อ-สกุล" required />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={control}
                name="grantorNationalId"
                label="เลขบัตรประชาชน"
                inputMode="numeric"
                maxLength={13}
                placeholder="ตัวเลข 13 หลัก"
              />
              <DateField control={control} name="grantorIdExpiresAt" label="บัตรหมดอายุ" />
            </div>
            <TextField
              control={control}
              name="grantorIdIssuedBy"
              label="บัตรออกให้ ณ"
              placeholder="เช่น อำเภอเมืองนนทบุรี"
            />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <TextField control={control} name="grantorAddressNo" label="บ้านเลขที่" />
              <TextField control={control} name="grantorMoo" label="หมู่" />
              <TextField control={control} name="grantorRoad" label="ถนน" />
              <TextField control={control} name="grantorSubdistrict" label="ตำบล/แขวง" />
              <TextField control={control} name="grantorDistrict" label="อำเภอ/เขต" />
              <TextField control={control} name="grantorProvince" label="จังหวัด" />
            </div>
            <TextField control={control} name="grantorPhone" label="โทรศัพท์" inputMode="tel" />
          </FormSection>

          <FormSection icon={UserRoundCheck} title="ผู้รับมอบอำนาจ" contentClassName="space-y-4">
            <TextField control={control} name="granteeName" label="ชื่อ-สกุล ผู้รับมอบอำนาจ" required />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={control}
                name="granteeNationalId"
                label="เลขบัตรประชาชน"
                inputMode="numeric"
                maxLength={13}
                placeholder="ตัวเลข 13 หลัก"
              />
              <DateField control={control} name="granteeIdExpiresAt" label="บัตรหมดอายุ" />
            </div>
            <TextField control={control} name="granteeIdIssuedBy" label="บัตรออกให้ ณ" />
          </FormSection>

          <FormSection icon={PencilLine} title="รายละเอียดการมอบอำนาจ" contentClassName="space-y-4">
            <TextareaField
              control={control}
              name="purpose"
              label="มอบอำนาจเพื่อ (ในการติดต่อ)"
              placeholder="เช่น ยื่นคำขอตรวจสอบประวัติอาชญากรรม ณ สำนักงานตำรวจแห่งชาติ"
            />
            <DateField control={control} name="effectiveDate" label="มีผลบังคับใช้ตั้งแต่" />
          </FormSection>

          <FormSection icon={Building2} title="หนังสือยินยอมตรวจประวัติ" contentClassName="space-y-4">
            <TextField control={control} name="consentToName" label="ยินยอมให้ (หน่วยงาน/บริษัท)" />
            <TextareaField control={control} name="consentToAddress" label="ตั้งอยู่ที่" />
          </FormSection>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Link href="/background-checks" className={buttonVariants({ variant: "outline", className: "min-w-28" })}>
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
            <AuthorizationDocument no={recordId ?? null} values={values} />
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
      href={`/background-checks/${recordId}/print?auto=1`}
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

/** บอกที่มาของข้อมูลผู้มอบอำนาจ และแสดงสถานะตอนกำลังดึงจากใบสมัคร */
function PartiesNote({ loading }: { loading: boolean }) {
  if (loading) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        กำลังดึงข้อมูลผู้มอบอำนาจจากใบสมัคร...
      </p>
    )
  }
  return (
    <p className="text-xs text-muted-foreground">
      เลือกการสัมภาษณ์แล้วระบบเติมชื่อ เลขบัตร ที่อยู่ และหน่วยงานจากใบสมัครให้ แก้ในหนังสือนี้ได้โดยไม่กระทบใบสมัคร
    </p>
  )
}
