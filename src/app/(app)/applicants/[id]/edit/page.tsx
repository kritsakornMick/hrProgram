import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { auditView } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"
import { ApplicantForm } from "../../applicant-form"
import { ApplicantFormHeader } from "../../form-header"
import { toApplicantInput } from "../../mapping"
import { APPLICANT_EDITORS } from "../../permissions"

export const metadata: Metadata = { title: "แก้ไขใบสมัครงาน" }

export default async function EditApplicantPage({ params }: PageProps<"/applicants/[id]/edit">) {
  const user = await requirePageRole(APPLICANT_EDITORS)
  const { id } = await params
  const applicantId = Number(id)
  if (!isValidInt4Id(applicantId)) notFound()

  const applicant = await db.applicant.findUnique({ where: { id: applicantId } })
  if (!applicant) notFound()

  // เปิดดูข้อมูลส่วนบุคคล (เลขบัตร ประวัติคดี) ต้องบันทึกประวัติการเข้าถึง (PDPA)
  await auditView(user, "applicant", applicant.id)

  return (
    <>
      <ApplicantFormHeader
        crumb={`แก้ไขเลขที่ ${applicant.id}`}
        title={`ใบสมัครงาน เลขที่ ${applicant.id}`}
        description={applicant.isDraft ? `${applicant.fullNameTh} (ร่าง)` : applicant.fullNameTh}
      />
      {/* key: บันทึกร่างใบใหม่แล้วย้ายมาหน้านี้ ให้ฟอร์มเริ่มใหม่ด้วยค่าจากฐานข้อมูล */}
      <ApplicantForm
        key={applicant.id}
        applicantId={applicant.id}
        canSaveDraft={applicant.isDraft}
        defaultValues={toApplicantInput(applicant)}
        existingDocuments={{
          idCardUrl: uploadUrl(applicant.idCardFilePath),
          resumeUrl: uploadUrl(applicant.resumeFilePath),
          photoUrl: uploadUrl(applicant.applicantPhotoFilePath),
        }}
      />
    </>
  )
}
