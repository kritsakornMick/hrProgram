import type { Metadata } from "next"
import { todayDate } from "@/lib/dates"
import { requirePageRole } from "@/lib/session"
import { ApplicantForm } from "../applicant-form"
import { ApplicantFormHeader } from "../form-header"
import { APPLICANT_EDITORS } from "../permissions"
import { emptyApplicant } from "../schema"

export const metadata: Metadata = { title: "เพิ่มใบสมัครงาน" }

export default async function NewApplicantPage() {
  await requirePageRole(APPLICANT_EDITORS, "/applicants", "edit")

  return (
    <>
      <ApplicantFormHeader
        crumb="เพิ่มใบสมัครงาน"
        title="เพิ่มใบสมัครงาน"
        description="กรอกข้อมูลและแนบเอกสารประกอบใบสมัครสำหรับผู้สมัครงาน"
      />
      <ApplicantForm
        canSaveDraft
        defaultValues={{
          ...emptyApplicant,
          appliedAt: todayDate().toISOString().slice(0, 10),
        }}
      />
    </>
  )
}