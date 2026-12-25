"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { FileSpreadsheet, Loader2 } from "lucide-react"
import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { DateField, SelectField } from "@/components/form/fields"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { runAction } from "@/lib/run-action"
import { checkCustomerExport } from "./export-actions"
import { CUSTOMER_EXPORT_DATE_FIELDS, customerExportSchema, type CustomerExportInput } from "./export-schema"

export function CustomerExportButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <FileSpreadsheet />
        ส่งออก Excel (CSV)
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ส่งออกหน่วยงานลูกค้า</DialogTitle>
            <DialogDescription>
              ได้ทุกหน่วยงานที่วันเริ่มงานหรือวันสิ้นสุดงานอยู่ในช่วงที่เลือก ไม่เกี่ยวกับตัวกรองในหน้ารายการ
            </DialogDescription>
          </DialogHeader>
          <ExportForm onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function ExportForm({ onClose }: { onClose: () => void }) {
  const [pending, startTransition] = useTransition()
  const form = useForm<CustomerExportInput>({
    resolver: zodResolver(customerExportSchema),
    defaultValues: { dateField: "startDate", from: "", to: "" },
  })

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await runAction(() => checkCustomerExport(values))
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(result.message)
      // เป็นการดาวน์โหลดไฟล์ ไม่ใช่การเปลี่ยนหน้า จึงใช้ router.push ไม่ได้
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/customers/export?${new URLSearchParams(values)}`)
      onClose()
    })
  })

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <SelectField
        control={form.control}
        name="dateField"
        label="นับจาก"
        options={[...CUSTOMER_EXPORT_DATE_FIELDS]}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <DateField control={form.control} name="from" label="ตั้งแต่วันที่" required />
        <DateField control={form.control} name="to" label="ถึงวันที่" required />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          ยกเลิก
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />}
          ดาวน์โหลด
        </Button>
      </div>
    </form>
  )
}
