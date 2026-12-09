import type { Metadata } from "next"
import { getReferralParties, getStaffOptions } from "@/app/(app)/interview-referrals/data"
import { findInterviewOptions } from "@/app/(app)/interviews/options"
import { INTERVIEW_PASSED } from "@/app/(app)/interviews/schema"
import { auditView } from "@/lib/audit"
import { todayInputValue } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { parseId } from "@/lib/validators"
import { AssignmentForm } from "../assignment-form"
import { AssignmentFormHeader } from "../form-header"
import { ASSIGNMENT_EDITORS } from "../permissions"
import { assignmentPartyFields, emptyAssignment } from "../schema"

export const metadata: Metadata = { title: "ทำหนังสือส่งตัวเพื่อเข้าปฏิบัติงาน" }

export default async function NewAssignmentPage({ searchParams }: PageProps<"/assignment-letters/new">) {
  const user = await requirePageRole(ASSIGNMENT_EDITORS, "/assignment-letters", "edit")
  const { interviewId: interviewIdParam } = await searchParams
  const requestedId = parseId(interviewIdParam)

  // เลือกไว้ให้ได้เฉพาะการสัมภาษณ์ที่ผล "ผ่าน" (ตาม Access)
  const requested = requestedId
    ? await db.interview.findFirst({ where: { id: requestedId, result: INTERVIEW_PASSED }, select: { id: true } })
    : null
  const preselectedId = requested?.id ?? null

  const [interviewOptions, staffOptions, currentStaff] = await Promise.all([
    findInterviewOptions({ filter: { passedOnly: true }, includeId: preselectedId }),
    getStaffOptions(),
    // ผู้ทำหนังสือเริ่มต้น = พนักงานที่ผูกกับบัญชีที่ล็อกอินอยู่ (ถ้ามี)
    db.staff.findUnique({ where: { userId: user.id }, select: { id: true } }),
  ])

  const initialParties = preselectedId ? await getReferralParties(preselectedId) : null
  // มีเลขบัตรและที่อยู่ของผู้สมัครในตัวอย่างหนังสือ ต้องบันทึกประวัติการเปิดดู (PDPA)
  if (initialParties) await auditView(user, "applicant", initialParties.applicantId)

  const documentDate = todayInputValue()

  return (
    <>
      <AssignmentFormHeader
        crumb="ทำหนังสือใหม่"
        title="หนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน"
        description="เลือกการสัมภาษณ์ที่ผ่าน กรอกผู้รับหนังสือ แล้วบันทึกเพื่อพิมพ์"
      />
      <AssignmentForm
        defaultValues={{
          ...emptyAssignment,
          // เปิดจาก ?interviewId=: เติมข้อมูลพนักงานให้เลย (ฟอร์มจะไม่โหลดซ้ำเพราะเป็นการสัมภาษณ์เดิม)
          ...(initialParties ? assignmentPartyFields(initialParties, documentDate) : {}),
          interviewId: initialParties ? String(initialParties.interviewId) : "",
          documentDate,
          issuedById: currentStaff ? String(currentStaff.id) : "",
        }}
        interviewOptions={interviewOptions}
        staffOptions={staffOptions}
        initialParties={initialParties}
      />
    </>
  )
}
