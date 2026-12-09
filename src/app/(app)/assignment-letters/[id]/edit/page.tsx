import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getReferralParties, getStaffOptions } from "@/app/(app)/interview-referrals/data"
import { findInterviewOptions } from "@/app/(app)/interviews/options"
import { auditView } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { AssignmentForm } from "../../assignment-form"
import { toAssignmentInput } from "../../data"
import { AssignmentFormHeader } from "../../form-header"
import { ASSIGNMENT_EDITORS } from "../../permissions"

export const metadata: Metadata = { title: "แก้ไขหนังสือส่งตัวเพื่อเข้าปฏิบัติงาน" }

export default async function EditAssignmentPage({ params }: PageProps<"/assignment-letters/[id]/edit">) {
  const user = await requirePageRole(ASSIGNMENT_EDITORS, "/assignment-letters", "edit")
  const { id } = await params
  const recordId = Number(id)
  if (!isValidInt4Id(recordId)) notFound()

  const record = await db.assignmentLetter.findUnique({ where: { id: recordId } })
  if (!record) notFound()

  const [parties, interviewOptions, staffOptions] = await Promise.all([
    getReferralParties(record.interviewId),
    // เฉพาะผล "ผ่าน" + การสัมภาษณ์ของหนังสือนี้ (เผื่อผลถูกเปลี่ยนภายหลัง)
    findInterviewOptions({ filter: { passedOnly: true }, includeId: record.interviewId }),
    getStaffOptions(),
  ])

  // หนังสือมีเลขบัตรและที่อยู่ของผู้สมัคร ต้องบันทึกประวัติการเปิดดู (PDPA)
  await auditView(user, "assignment_letter", record.id)

  return (
    <>
      <AssignmentFormHeader
        crumb={`ลำดับที่ ${record.id}`}
        title={`หนังสือส่งตัวเข้าปฏิบัติงาน ลำดับที่ ${record.id}`}
        description={parties?.employee.fullName}
      />
      <AssignmentForm
        key={record.id}
        recordId={record.id}
        defaultValues={toAssignmentInput(record, parties)}
        interviewOptions={interviewOptions}
        staffOptions={staffOptions}
        initialParties={parties}
      />
    </>
  )
}
