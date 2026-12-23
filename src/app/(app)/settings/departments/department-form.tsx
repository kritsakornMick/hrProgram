"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { KeyRound, Network, Save, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { Controller, type Path, useForm } from "react-hook-form"
import { toast } from "sonner"
import { TextareaField, TextField } from "@/components/form/fields"
import { FormSection } from "@/components/form/form-section"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { DEPARTMENT_MENU_GROUPS } from "@/lib/menu"
import { MENU_ACCESS_LABELS, MENU_ACCESS_LEVELS, type MenuAccessLevel } from "@/lib/permissions"
import { runAction } from "@/lib/run-action"
import { createDepartment, updateDepartment } from "./actions"
import { DEPARTMENT_MENUS, departmentSchema, type DepartmentInput } from "./schema"

type Props = {
  /** มี departmentId = แก้ไข, ไม่มี = เพิ่มใหม่ */
  departmentId?: number
  defaultValues: DepartmentInput
}

const OPTION =
  "flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-input bg-background px-2 text-center text-sm shadow-xs transition-colors has-checked:font-medium has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"

/** สีของตัวเลือกที่เลือกอยู่ แยกตามระดับ ให้มองทั้งตารางแล้วเห็นภาพรวมเร็ว */
const CHECKED: Record<MenuAccessLevel, string> = {
  none: "has-checked:border-destructive has-checked:bg-destructive/10 has-checked:text-destructive",
  view: "has-checked:border-brand-orange has-checked:bg-tint-orange",
  edit: "has-checked:border-primary has-checked:bg-tint-green",
}

/** ฟอร์มเดียวใช้ทั้งเพิ่มและแก้ไขฝ่าย: ชื่อฝ่าย + ตารางสิทธิ์รายเมนู */
export function DepartmentForm({ departmentId, defaultValues }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const form = useForm<DepartmentInput>({ resolver: zodResolver(departmentSchema), defaultValues })
  const { control } = form

  function setAll(level: MenuAccessLevel) {
    for (const href of DEPARTMENT_MENUS) {
      form.setValue(`permissions.${href}` as Path<DepartmentInput>, level, { shouldDirty: true })
    }
  }

  function onSubmit(values: DepartmentInput) {
    startTransition(async () => {
      const result = await runAction(() =>
        departmentId ? updateDepartment(departmentId, values) : createDepartment(values),
      )
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as Path<DepartmentInput>, { message: messages[0] })
        }
        return
      }
      toast.success(result.message)
      router.push("/settings/departments")
      router.refresh()
    })
  }

  return (
    <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
      <UnsavedChangesGuard when={form.formState.isDirty} />
      <FormSection icon={Network} title="ข้อมูลฝ่าย" contentClassName="grid gap-4 md:grid-cols-2">
        <TextField control={control} name="name" label="ชื่อฝ่าย" required autoComplete="off" />
        <TextareaField control={control} name="description" label="คำอธิบาย" rows={2} />
      </FormSection>

      <FormSection icon={KeyRound} title="สิทธิ์การใช้งานรายเมนู" contentClassName="space-y-5">
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>
            สิทธิ์ของฝ่ายใช้ <strong className="text-foreground">จำกัด</strong> ผู้ใช้ในฝ่าย ไม่เพิ่มสิทธิ์เกินระดับผู้ใช้ เช่น
            ผู้ใช้ระดับ &quot;ดูอย่างเดียว&quot; จะเพิ่ม/แก้ไขไม่ได้ แม้ฝ่ายตั้งเป็น &quot;เพิ่ม/แก้ไข&quot;
          </p>
          <p>ผู้ดูแลระบบไม่ถูกจำกัดด้วยฝ่าย · เมนูตั้งค่าระบบเห็นเฉพาะผู้ดูแลระบบ</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">ตั้งทุกเมนูเป็น</span>
          {MENU_ACCESS_LEVELS.map((level) => (
            <Button key={level} type="button" variant="outline" size="sm" onClick={() => setAll(level)}>
              {MENU_ACCESS_LABELS[level]}
            </Button>
          ))}
        </div>

        {DEPARTMENT_MENU_GROUPS.map((group) => (
          <fieldset key={group.key} className="space-y-2">
            <legend className="mb-2 flex items-center gap-2 font-heading font-semibold text-brand-green-dark">
              <group.icon className="size-5" />
              {group.title}
            </legend>
            <div className="divide-y rounded-lg border">
              {group.items.map((item) => (
                <Controller
                  key={item.href}
                  control={control}
                  name={`permissions.${item.href}` as Path<DepartmentInput>}
                  render={({ field }) => (
                    <div className="grid gap-2 p-3 sm:grid-cols-[1fr_minmax(0,22rem)] sm:items-center">
                      <span id={`perm-${item.href}`} className="text-sm font-medium">
                        {item.title}
                        {item.hidden && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            ไม่แสดงในเมนู เปิดได้ทางลิงก์ตามสิทธิ์
                          </span>
                        )}
                      </span>
                      <div role="radiogroup" aria-labelledby={`perm-${item.href}`} className="grid grid-cols-3 gap-1.5">
                        {MENU_ACCESS_LEVELS.map((level) => (
                          <label key={level} className={`${OPTION} ${CHECKED[level]}`}>
                            <input
                              type="radio"
                              name={field.name}
                              value={level}
                              checked={field.value === level}
                              onChange={() => field.onChange(level)}
                              onBlur={field.onBlur}
                              className="sr-only"
                            />
                            {MENU_ACCESS_LABELS[level]}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </FormSection>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <Link href="/settings/departments" className={buttonVariants({ variant: "outline", className: "min-w-28" })}>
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
