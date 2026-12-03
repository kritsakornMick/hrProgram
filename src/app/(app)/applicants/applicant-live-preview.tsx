"use client"

import { useEffect, useMemo } from "react"
import { useWatch, type Control } from "react-hook-form"
import { A4Frame } from "@/components/document/a4-sheet"
import { ApplicantApplicationDocument } from "../documents/applicant-application-document"
import type { ApplicantFormInput, ApplicantInput } from "./schema"
import { toApplicantApplicationPreview } from "./applicant-preview-data"

type Props = {
  control: Control<ApplicantFormInput, unknown, ApplicantInput>
  photoFile: File | null
}

export function ApplicantLivePreview({ control, photoFile }: Props) {
  const values = useWatch({ control, compute: (formValues) => formValues })
  const photoUrl = useMemo(() => (photoFile ? URL.createObjectURL(photoFile) : null), [photoFile])
  useEffect(() => {
    if (!photoUrl) return
    return () => URL.revokeObjectURL(photoUrl)
  }, [photoUrl])

  const preview = toApplicantApplicationPreview(values, photoUrl)

  return (
    <div className="min-w-0 rounded-xl bg-muted p-3 sm:p-4 min-[90rem]:p-0">
      <div className="mb-3">
        <p className="font-semibold">ตัวอย่างใบสมัคร (A4)</p>
        <p className="text-xs text-muted-foreground">อัปเดตตามข้อมูลที่กำลังกรอก</p>
      </div>
      <A4Frame className="mx-auto w-full max-w-[210mm]">
        <ApplicantApplicationDocument applicant={preview} size="fit" />
      </A4Frame>
    </div>
  )
}
