"use client"

import { useState } from "react"
import { A4Frame } from "@/components/document/a4-sheet"
import { parseSignatureMode, PrintToolbar, type SignatureMode } from "@/components/document/print-toolbar"

export function PrintableSignatureShell({
  title,
  autoPrint,
  initialMode,
  staffId,
  staffName,
  hasSignature,
  wetNode,
  electronicNode,
}: {
  title: string
  autoPrint?: boolean
  initialMode?: string
  staffId?: number | null
  staffName?: string | null
  hasSignature: boolean
  wetNode: React.ReactNode
  electronicNode: React.ReactNode
}) {
  const [mode, setMode] = useState<SignatureMode>(() => parseSignatureMode(initialMode))
  const showElectronic = mode === "electronic" && hasSignature

  return (
    <>
      <PrintToolbar
        title={title}
        autoPrint={autoPrint}
        signature={{
          mode,
          onChangeMode: setMode,
          staffId,
          staffName,
          hasSignature,
        }}
      />
      <A4Frame className="mx-auto w-[210mm] max-w-[calc(100vw-2rem)] print:w-auto print:max-w-none">
        {showElectronic ? electronicNode : wetNode}
      </A4Frame>
    </>
  )
}