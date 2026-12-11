import type { Metadata } from "next"
import { notFound } from "next/navigation"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { auditView } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"
import type { ExistingAttachment } from "../../../document-checks/attachments"
import { ApplicantForm } from "../../applicant-form"
import { ApplicantFormHeader } from "../../form-header"
import { toApplicantInput } from "../../mapping"
import { APPLICANT_EDITORS } from "../../permissions"

export const metadata: Metadata = { title: "แก้ไขใบสมัครงาน" }

export default async function EditApplicantPage({ params }: PageProps<"/applicants/[id]/edit">) {
  const user = await requirePageRole(APPLICANT_EDITORS, "/applicants", "edit")
  const { id } = await params
  const applicantId = Number(id)
  if (!isValidInt4Id(applicantId)) notFound()

  const applicant = await db.applicant.findUnique({
    where: { id: applicantId },
    include: {
      documentChecks: {
        orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
        take: 1,
        include: { attachments: true },
      },
    },
  })
  if (!applicant) notFound()

  // เปิดดูข้อมูลส่วนบุคคล (เลขบัตร ประวัติคดี) ต้องบันทึกประวัติการเข้าถึง (PDPA)
  await auditView(user, "applicant", applicant.id)

  const latestCheck = applicant.documentChecks[0]
  const existingAttachments: Partial<Record<AttachmentKind, ExistingAttachment>> = {}
  if (latestCheck) {
    for (const attachment of latestCheck.attachments) {
      const url = uploadUrl(attachment.filePath)
      if (url) {
        existingAttachments[attachment.kind] = {
          url,
          name: attachment.originalName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
        }
      }
    }
  }

  return (
    <>
      <ApplicantFormHeader
        crumb={`แก้ไขเลขที่ ${applicant.id}`}
        backHref={`/applicants/${applicant.id}`}
        title={`ใบสมัครงาน เลขที่ ${applicant.id}`}
        description={applicant.isDraft ? `${applicant.fullNameTh} (ร่าง)` : applicant.fullNameTh}
      />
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
        existingAttachments={existingAttachments}
        initialDocumentCheckCarLicenseType={latestCheck?.carLicenseType ?? ""}
      />
    </>
  )
}