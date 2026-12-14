"use client"

import { AlertTriangle, FileSignature, LoaderCircle, PenTool, Printer, X } from "lucide-react"
import Link from "next/link"
import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import type { SignatureMode } from "@/components/document/signature-mode"
import { cn } from "@/lib/utils"

export type PrintSignatureConfig = {
  /** โหมดที่เลือกใน URL (?sig=) */
  mode: SignatureMode
  onChangeMode: (mode: SignatureMode) => void
  /** กำลังโหลดเอกสารตามโหมดใหม่: ห้ามกดพิมพ์ระหว่างนี้ (จะได้ฉบับเดิม) */
  pending?: boolean
  staffName?: string | null
  staffId?: number | null
  hasSignature: boolean
}

/**
 * แถบปุ่มด้านบนหน้าพิมพ์ (ไม่ถูกพิมพ์)
 * autoPrint = เปิดหน้าต่างพิมพ์ให้เองหลังโหลดฟอนต์เสร็จ (ใช้ตอนกดปุ่ม "พิมพ์" จากฟอร์ม)
 * signature = ปุ่มเลือกลงนามสด / ลายเซ็นอิเล็กทรอนิกส์ (เฉพาะเอกสารที่รองรับ ดู PrintableSignatureShell)
 */
export function PrintToolbar({
  title,
  autoPrint,
  signature,
}: {
  title: string
  autoPrint?: boolean
  signature?: PrintSignatureConfig
}) {
  useEffect(() => {
    if (!autoPrint) return
    let cancelled = false
    void document.fonts.ready.then(() => {
      if (!cancelled) window.print()
    })
    return () => {
      cancelled = true
    }
  }, [autoPrint])

  const missingSignature = signature?.mode === "electronic" && !signature.hasSignature

  return (
    <div className="mx-auto mb-4 w-[210mm] max-w-[calc(100vw-2rem)] space-y-2 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 truncate font-medium">{title}</p>

        {signature && (
          <div role="group" aria-label="รูปแบบลายมือชื่อ" className="flex items-center rounded-lg border bg-muted/50 p-0.5 text-xs">
            <button
              type="button"
              aria-pressed={signature.mode === "wet"}
              disabled={signature.pending}
              onClick={() => signature.onChangeMode("wet")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium transition-colors",
                signature.mode === "wet"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <PenTool className="size-3.5" />
              เว้นช่องให้ลงนามสด
            </button>
            <button
              type="button"
              aria-pressed={signature.mode === "electronic"}
              disabled={signature.pending}
              onClick={() => signature.onChangeMode("electronic")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium transition-colors",
                signature.mode === "electronic"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <FileSignature className="size-3.5" />
              ใส่ลายเซ็นอิเล็กทรอนิกส์
            </button>
          </div>
        )}

        <Button variant="outline" onClick={() => window.close()}>
          <X />
          ปิด
        </Button>
        <Button onClick={() => window.print()} disabled={signature?.pending}>
          {signature?.pending ? <LoaderCircle className="animate-spin" /> : <Printer />}
          พิมพ์
        </Button>
      </div>

      {missingSignature && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-orange/40 bg-tint-orange px-3 py-2 text-xs text-brand-orange">
          <span className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="size-4 shrink-0" />
            {signature.staffName ? `${signature.staffName} ยังไม่ได้อัปโหลดลายเซ็น` : "พนักงานคนนี้ยังไม่ได้อัปโหลดลายเซ็น"}
          </span>
          {signature.staffId && (
            <Link href={`/staff/${signature.staffId}/edit`} className="underline underline-offset-2 hover:opacity-80">
              ไปอัปโหลดลายเซ็นพนักงาน
            </Link>
          )}
        </div>
      )}
    </div>
  )
}