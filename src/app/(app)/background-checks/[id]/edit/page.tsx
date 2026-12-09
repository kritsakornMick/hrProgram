import type { Metadata } from "next"
import { findInterviewOptions } from "@/app/(app)/interviews/options"
import { notFound } from "next/navigation"
import { auditView } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { BackgroundCheckForm } from "../../background-check-form"
import { getDocumentParties, toBackgroundCheckInput } from "../../data"
import { BackgroundCheckFormHeader } from "../../form-header"
import { BACKGROUND_CHECK_EDITORS } from "../../permissions"

export const metadata: Metadata = { title: "แก้ไขหนังสือมอบอำนาจ" }

export default async function EditBackgroundCheckPage({ params }: PageProps<"/background-checks/[id]/edit">) {
  const user = await requirePageRole(BACKGROUND_CHECK_EDITORS, "/background-checks", "edit")
  const { id } = await params
  const recordId = Number(id)
  if (!isValidInt4Id(recordId)) notFound()

  const record = await db.backgroundCheckAuthorization.findUnique({ where: { id: recordId } })
  if (!record) notFound()

  const [parties, interviewOptions] = await Promise.all([getDocumentParties(record.interviewId), findInterviewOptions({ includeId: record.interviewId })])

  // หนังสือมีเลขบัตรและที่อยู่ของผู้สมัคร ต้องบันทึกประวัติการเปิดดู (PDPA)
  await auditView(user, "background_check", record.id)

  return (
    <>
      <BackgroundCheckFormHeader
        crumb={`เลขที่ ${record.id}`}
        title={`หนังสือมอบอำนาจ เลขที่ ${record.id}`}
        description={parties?.grantor.fullName}
      />
      <BackgroundCheckForm
        key={record.id}
        recordId={record.id}
        defaultValues={toBackgroundCheckInput(record, parties)}
        interviewOptions={interviewOptions}
        initialParties={parties}
      />
    </>
  )
}
