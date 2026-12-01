"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Ban, KeyRound, ShieldCheck } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { TextField } from "@/components/form/fields"
import { FormSection } from "@/components/form/form-section"
import { Button } from "@/components/ui/button"
import { runAction } from "@/lib/run-action"
import { resetUserPassword, setUserBanned } from "./actions"
import { MIN_PASSWORD_LENGTH, resetPasswordSchema, type ResetPasswordInput } from "./schema"

/** ระงับ/เปิดใช้บัญชี และตั้งรหัสผ่านใหม่ (หน้าแก้ไขผู้ใช้) */
export function AccountPanel({ userId, banned, isSelf }: { userId: string; banned: boolean; isSelf: boolean }) {
  const router = useRouter()
  const [banPending, startBan] = useTransition()
  const [passwordPending, startPassword] = useTransition()
  const form = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: "" } })

  function toggleBan() {
    startBan(async () => {
      const result = await runAction(() => setUserBanned(userId, !banned))
      if (!result.ok) return void toast.error(result.error)
      toast.success(result.message)
      router.refresh()
    })
  }

  function onResetPassword(values: ResetPasswordInput) {
    startPassword(async () => {
      const result = await runAction(() => resetUserPassword(userId, values))
      if (!result.ok) {
        toast.error(result.error)
        const message = result.fieldErrors?.password?.[0]
        if (message) form.setError("password", { message })
        return
      }
      toast.success(result.message)
      form.reset({ password: "" })
    })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <FormSection icon={KeyRound} title="ตั้งรหัสผ่านใหม่" tone="orange">
        <form method="post" onSubmit={form.handleSubmit(onResetPassword)} noValidate className="space-y-3">
          <TextField
            control={form.control}
            name="password"
            label="รหัสผ่านใหม่"
            type="password"
            required
            autoComplete="new-password"
            description={`อย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร ${isSelf ? "" : "ผู้ใช้จะถูกออกจากระบบทุกเครื่อง"}`}
          />
          <Button type="submit" variant="outline" disabled={passwordPending}>
            <KeyRound />
            {passwordPending ? "กำลังบันทึก..." : "ตั้งรหัสผ่านใหม่"}
          </Button>
        </form>
      </FormSection>

      <FormSection icon={banned ? ShieldCheck : Ban} title={banned ? "บัญชีถูกระงับ" : "ระงับบัญชี"} tone="orange">
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            {banned
              ? "ผู้ใช้นี้เข้าสู่ระบบไม่ได้ กดเปิดใช้เมื่อต้องการให้กลับมาใช้งาน"
              : "ใช้เมื่อพนักงานลาออกหรือย้ายงาน ระบบจะออกจากระบบทุกเครื่องทันที ประวัติการใช้งานยังเก็บไว้ครบ (ไม่ลบบัญชี)"}
          </p>
          <Button
            type="button"
            variant={banned ? "default" : "destructive"}
            onClick={toggleBan}
            disabled={banPending || isSelf}
          >
            {banned ? <ShieldCheck /> : <Ban />}
            {banPending ? "กำลังบันทึก..." : banned ? "เปิดใช้บัญชี" : "ระงับบัญชี"}
          </Button>
          {isSelf && <p className="text-xs text-muted-foreground">ระงับบัญชีของตัวเองไม่ได้</p>}
        </div>
      </FormSection>
    </div>
  )
}
