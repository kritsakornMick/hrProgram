"use client"

import { Trash2 } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import type { ActionResult } from "@/lib/action-result"
import { runAction } from "@/lib/run-action"

type Props = {
  /** Server Action ที่ผูก id ไว้แล้ว เช่น deleteCompany.bind(null, company.id) */
  action: () => Promise<ActionResult>
  /** หัวข้อกล่องยืนยัน เช่น "ลบบริษัท" */
  title: string
  /** สิ่งที่จะลบ ต่อท้าย "ต้องการลบ" เช่น `ใบสมัครเลขที่ 12 “นายสมชาย”` */
  subject: string
  /** ข้อความสำหรับโปรแกรมอ่านหน้าจอ (ปุ่มเป็นไอคอนอย่างเดียว) */
  ariaLabel: string
}

/** ปุ่มถังขยะ + กล่องยืนยันก่อนลบ ใช้ร่วมกันทุกหน้ารายการ */
export function DeleteButton({ action, title, subject, ariaLabel }: Props) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  function onConfirm() {
    startTransition(async () => {
      const result = await runAction(action)
      setOpen(false)
      if (result.ok) toast.success(result.message)
      else toast.error(result.error)
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={ariaLabel} />}>
        <Trash2 className="text-destructive" />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>ต้องการลบ{subject} ใช่ไหม ลบแล้วกู้คืนไม่ได้</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending ? "กำลังลบ..." : "ลบ"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
