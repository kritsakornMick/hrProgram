"use client"

import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { A4Frame } from "@/components/document/a4-sheet"
import { PrintToolbar } from "@/components/document/print-toolbar"
import type { SignatureMode } from "@/components/document/signature-mode"

/**
 * หน้าพิมพ์ที่เลือกได้ว่าจะเว้นช่องให้ลงนามสด หรือใส่ลายเซ็นอิเล็กทรอนิกส์ของพนักงานผู้ลงนาม
 * - เปลี่ยนโหมด = เปลี่ยน ?sig= ใน URL แล้วให้ server render เอกสารใหม่ (children)
 *   หน้าพิมพ์จึงบันทึก audit "export" พร้อมโหมดที่ใช้จริงทุกครั้ง: ลายเซ็นเอาไปปลอมแปลงได้
 *   ต้องตรวจย้อนได้ว่าใครพิมพ์เอกสารที่มีลายเซ็นของใคร (ห้ามสลับเอกสารฝั่งเบราว์เซอร์อย่างเดียว)
 * - mode = โหมดที่เลือกใน URL ถ้าเลือกอิเล็กทรอนิกส์แต่พนักงานยังไม่มีลายเซ็น เอกสารเป็นแบบลงนามสดและแสดงคำเตือน
 */
export function PrintableSignatureShell({
  title,
  autoPrint,
  mode,
  staffId,
  staffName,
  hasSignature,
  children,
}: {
  title: string
  autoPrint?: boolean
  mode: SignatureMode
  staffId?: number | null
  staffName?: string | null
  hasSignature: boolean
  /** เอกสารที่ server render ตามโหมดแล้ว */
  children: React.ReactNode
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function changeMode(next: SignatureMode) {
    if (next === mode) return
    const params = new URLSearchParams(window.location.search)
    params.set("sig", next)
    // สลับโหมดแล้วไม่ต้องเปิดหน้าต่างพิมพ์เองซ้ำ
    params.delete("auto")
    startTransition(() => router.replace(`${window.location.pathname}?${params.toString()}`, { scroll: false }))
  }

  return (
    <>
      <PrintToolbar
        title={title}
        autoPrint={autoPrint}
        signature={{ mode, onChangeMode: changeMode, pending, staffId, staffName, hasSignature }}
      />
      {/* กว้าง 210 มม. (ขนาดจริง) จอแคบย่อให้พอดี ตอนพิมพ์เป็นขนาดจริงเสมอ */}
      <A4Frame className="mx-auto w-[210mm] max-w-[calc(100vw-2rem)] print:w-auto print:max-w-none">{children}</A4Frame>
    </>
  )
}
