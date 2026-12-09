import { FileCheck2 } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import type { AttachmentKind } from "@/generated/prisma/enums"
import { auditView } from "@/lib/audit"
import { todayInputValue, toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"
import type { ExistingAttachment } from "../../attachments"
import { DocumentCheckForm } from "../../document-check-form"
import { findApplicantOptions } from "../../options"
import { DOCUMENT_CHECK_EDITORS } from "../../permissions"

export const metadata: Metadata = { title: "แก้ไขแบบตรวจเอกสารสมัครงาน" }

export default async function EditDocumentCheckPage({ params }: PageProps<"/document-checks/[id]/edit">) {
  const user = await requirePageRole(DOCUMENT_CHECK_EDITORS, "/document-checks", "edit")
  const { id } = await params
  const documentCheckId = Number(id)
  if (!isValidInt4Id(documentCheckId)) notFound()

  const record = await db.documentCheck.findUnique({ where: { id: documentCheckId } })
  if (!record) notFound()

  const [applicants, staffList, attachments] = await Promise.all([
    findApplicantOptions({ includeId: record.applicantId }),
    db.staff.findMany({
      orderBy: [{ code: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true, position: true },
    }),
    // ไฟล์แนบทุกช่อง (ช่องละ 1 ไฟล์ ถ้ามีข้อมูลเก่าซ้ำ ใช้ไฟล์ล่าสุด)
    db.documentAttachment.findMany({
      where: { documentCheckId: record.id },
      orderBy: { uploadedAt: "asc" },
      select: { kind: true, filePath: true, originalName: true, mimeType: true, sizeBytes: true },
    }),
  ])

  const existingAttachments: Partial<Record<AttachmentKind, ExistingAttachment>> = {}
  for (const a of attachments) {
    const url = uploadUrl(a.filePath)
    if (url) existingAttachments[a.kind] = { url, name: a.originalName, mimeType: a.mimeType, sizeBytes: a.sizeBytes }
  }

  await auditView(user, "document_check", record.id)

  return (
    <>
      <PageHeader
        icon={FileCheck2}
        title={`แก้ไขแบบตรวจเอกสาร DC-${String(record.id).padStart(4, "0")}`}
        description="ปรับปรุงรายการเอกสารที่ตรวจหรือสถานะความครบถ้วน"
      />
      <DocumentCheckForm
        documentCheckId={record.id}
        defaultValues={{
          applicantId: String(record.applicantId),
          checkedById: record.checkedById ? String(record.checkedById) : "",
          checkedAt: toDateInput(record.checkedAt) || todayInputValue(),
          hasPhoto: record.hasPhoto,
          hasIdCard: record.hasIdCard,
          hasHouseRegistration: record.hasHouseRegistration,
          hasEducationCert: record.hasEducationCert,
          hasCarLicense: record.hasCarLicense,
          carLicenseType: record.carLicenseType ?? "",
          hasMotorcycleLicense: record.hasMotorcycleLicense,
          hasDisabilityCard: record.hasDisabilityCard,
          hasMilitaryDoc: record.hasMilitaryDoc,
          hasOther: record.hasOther,
          isComplete: record.isComplete,
          comment: record.comment ?? "",
        }}
        applicants={applicants}
        staffList={staffList}
        existingAttachments={existingAttachments}
      />
    </>
  )
}