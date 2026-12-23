"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Save, UserCog, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { type FieldValues, type Path, useForm, type UseFormReturn } from "react-hook-form"
import { toast } from "sonner"
import { SelectField, type SelectOption, TextField } from "@/components/form/fields"
import { FormSection } from "@/components/form/form-section"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import type { ActionResult } from "@/lib/action-result"
import { ROLE_LABELS, ROLES } from "@/lib/permissions"
import { runAction } from "@/lib/run-action"
import { createUser, updateUser } from "./actions"
import {
  createUserSchema,
  type CreateUserInput,
  MIN_PASSWORD_LENGTH,
  updateUserSchema,
  type UpdateUserInput,
} from "./schema"

const ROLE_OPTIONS: SelectOption[] = ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))

const DEPARTMENT_HELP = "จำกัดเมนูที่ผู้ใช้เห็นตามที่ตั้งไว้ในเมนู ฝ่ายและสิทธิ์การใช้งาน (ไม่มีผลกับผู้ดูแลระบบ)"

const ROLE_HELP =
  "ผู้ดูแลระบบ = ทำได้ทุกอย่าง รวมถึงจัดการผู้ใช้ · เจ้าหน้าที่ HR = เพิ่ม/แก้ข้อมูลและออกเอกสาร · ดูอย่างเดียว = เห็นรายการ (เลขบัตรถูกซ่อน)"

function showErrors<T extends FieldValues>(form: UseFormReturn<T>, result: ActionResult<unknown>) {
  if (result.ok) return
  toast.error(result.error)
  for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
    if (messages?.[0]) form.setError(name as Path<T>, { message: messages[0] }, { shouldFocus: true })
  }
}

function FormButtons({ pending }: { pending: boolean }) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Link href="/settings/users" className={buttonVariants({ variant: "outline" })}>
        <X />
        ยกเลิก
      </Link>
      <Button type="submit" disabled={pending}>
        <Save />
        {pending ? "กำลังบันทึก..." : "บันทึก"}
      </Button>
    </div>
  )
}

/** ฟอร์มเพิ่มผู้ใช้ใหม่ (ตั้งรหัสผ่านเริ่มต้นให้ แล้วแจ้งผู้ใช้เปลี่ยนเอง) */
export function CreateUserForm({
  defaultValues,
  staffOptions,
  departmentOptions,
}: {
  defaultValues: CreateUserInput
  staffOptions: SelectOption[]
  departmentOptions: SelectOption[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const form = useForm<CreateUserInput>({ resolver: zodResolver(createUserSchema), defaultValues })
  const { control } = form

  function onSubmit(values: CreateUserInput) {
    startTransition(async () => {
      const result = await runAction(() => createUser(values))
      if (!result.ok) return showErrors(form, result)
      toast.success(result.message)
      router.push("/settings/users")
    })
  }

  return (
    <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
      <UnsavedChangesGuard when={form.formState.isDirty} />
      <FormSection icon={UserCog} title="ข้อมูลผู้ใช้" contentClassName="grid gap-4 sm:grid-cols-2">
        <TextField control={control} name="name" label="ชื่อ-สกุล" required autoComplete="off" />
        <TextField control={control} name="email" label="อีเมล (ใช้เข้าสู่ระบบ)" type="email" required autoComplete="off" />
        <TextField
          control={control}
          name="password"
          label="รหัสผ่านเริ่มต้น"
          type="password"
          required
          autoComplete="new-password"
          description={`อย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร แจ้งผู้ใช้ทางช่องทางที่ปลอดภัย ห้ามส่งในกลุ่มแชท`}
        />
        <SelectField control={control} name="role" label="สิทธิ์การใช้งาน" required options={ROLE_OPTIONS} description={ROLE_HELP} />
        <SelectField
          control={control}
          name="departmentId"
          label="ฝ่าย/แผนก"
          options={departmentOptions}
          placeholder="-- ไม่สังกัดฝ่าย (เห็นทุกเมนูตามสิทธิ์) --"
          description={DEPARTMENT_HELP}
        />
        <SelectField
          control={control}
          name="staffId"
          label="พนักงานที่ผูกกับบัญชีนี้"
          options={staffOptions}
          placeholder="-- ไม่ผูก --"
          description="ใช้เป็นผู้ตรวจ/ผู้ทำหนังสือเริ่มต้นในฟอร์มต่างๆ"
        />
      </FormSection>
      <FormButtons pending={pending} />
    </form>
  )
}

/** ฟอร์มแก้ไขสิทธิ์และพนักงานที่ผูก (ชื่อ/อีเมลแก้ไม่ได้จากหน้านี้) */
export function EditUserForm({
  userId,
  isSelf,
  defaultValues,
  staffOptions,
  departmentOptions,
}: {
  userId: string
  isSelf: boolean
  defaultValues: UpdateUserInput
  staffOptions: SelectOption[]
  departmentOptions: SelectOption[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const form = useForm<UpdateUserInput>({ resolver: zodResolver(updateUserSchema), defaultValues })
  const { control } = form

  function onSubmit(values: UpdateUserInput) {
    startTransition(async () => {
      const result = await runAction(() => updateUser(userId, values))
      if (!result.ok) return showErrors(form, result)
      toast.success(result.message)
      form.reset(values)
      router.refresh()
    })
  }

  return (
    <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
      <UnsavedChangesGuard when={form.formState.isDirty} />
      <FormSection icon={UserCog} title="สิทธิ์ ฝ่าย และพนักงานที่ผูก" contentClassName="grid gap-4 sm:grid-cols-2">
        <SelectField
          control={control}
          name="role"
          label="สิทธิ์การใช้งาน"
          required
          disabled={isSelf}
          options={ROLE_OPTIONS}
          description={isSelf ? "เปลี่ยนสิทธิ์ของบัญชีตัวเองไม่ได้ (กันระบบไม่เหลือผู้ดูแล)" : ROLE_HELP}
        />
        <SelectField
          control={control}
          name="departmentId"
          label="ฝ่าย/แผนก"
          options={departmentOptions}
          placeholder="-- ไม่สังกัดฝ่าย (เห็นทุกเมนูตามสิทธิ์) --"
          description={DEPARTMENT_HELP}
        />
        <SelectField
          control={control}
          name="staffId"
          label="พนักงานที่ผูกกับบัญชีนี้"
          options={staffOptions}
          placeholder="-- ไม่ผูก --"
          description="ใช้เป็นผู้ตรวจ/ผู้ทำหนังสือเริ่มต้นในฟอร์มต่างๆ"
        />
      </FormSection>
      <FormButtons pending={pending} />
    </form>
  )
}
