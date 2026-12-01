import { FileCheck2 } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { auditView } from "@/lib/audit"
import { formatThaiDate, todayInputValue, toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { DocumentCheckForm } from "../../document-check-form"
import { DOCUMENT_CHECK_EDITORS } from "../../permissions"

export const metadata: Metadata = { title: "แก้ไขแบบตรวจเอกสารสมัครงาน" }

export default async function EditDocumentCheckPage({ params }: PageProps<"/document-checks/[id]/edit">) {
  const user = await requirePageRole(DOCUMENT_CHECK_EDITORS)
  const { id } = await params
  const documentCheckId = Number(id)
  if (!Number.isInteger(documentCheckId) || documentCheckId <= 0 || documentCheckId > 2_147_483_647) notFound()

  const record = await db.documentCheck.findUnique({ where: { id: documentCheckId } })
  if (!record) notFound()

  const [applicants, staffList, photo] = await Promise.all([
    db.applicant.findMany({
      where: { OR: [{ isDraft: false }, { id: record.applicantId }] },
      orderBy: { id: "desc" },
      select: { id: true, fullNameTh: true, position: true, appliedAt: true },
    }),
    db.staff.findMany({
      orderBy: [{ code: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true, position: true },
    }),
    // รูปถ่ายผู้สมัคร (หัวข้อที่ 1) เก็บไว้ 1 รูปต่อแบบตรวจ
    db.documentAttachment.findFirst({
      where: { documentCheckId: record.id, kind: "PHOTO" },
      orderBy: { uploadedAt: "desc" },
      select: { filePath: true, originalName: true },
    }),
  ])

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
        applicants={applicants.map((a) => ({
          id: a.id,
          fullNameTh: a.fullNameTh,
          position: a.position,
          appliedAtLabel: formatThaiDate(a.appliedAt),
        }))}
        staffList={staffList}
        existingPhotoUrl={uploadUrl(photo?.filePath)}
        existingPhotoName={photo?.originalName ?? null}
      />
    </>
  )
}