import type { Metadata } from "next"
import { getInterviewOptions, getReferralParties, getStaffOptions } from "@/app/(app)/interview-referrals/data"
import { auditView } from "@/lib/audit"
import { todayInputValue } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { AssignmentForm } from "../assignment-form"
import { AssignmentFormHeader } from "../form-header"
import { ASSIGNMENT_EDITORS } from "../permissions"
import { emptyAssignment } from "../schema"

export const metadata: Metadata = { title: "ทำหนังสือส่งตัวเพื่อเข้าปฏิบัติงาน" }

/** ?interviewId=12 เลือกการสัมภาษณ์ไว้ให้ (เฉพาะที่ผล "ผ่าน" ซึ่งอยู่ในรายการให้เลือก) */
function parseInterviewId(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^\d{1,10}$/.test(value)) return null
  const id = Number(value)
  return id > 0 && id <= 2_147_483_647 ? id : null
}

export default async function NewAssignmentPage({ searchParams }: PageProps<"/assignment-letters/new">) {
  const user = await requirePageRole(ASSIGNMENT_EDITORS)
  const { interviewId: interviewIdParam } = await searchParams
  const requestedId = parseInterviewId(interviewIdParam)

  const [interviewOptions, staffOptions, currentStaff] = await Promise.all([
    getInterviewOptions({ passedOnly: true }),
    getStaffOptions(),
    // ผู้ทำหนังสือเริ่มต้น = พนักงานที่ผูกกับบัญชีที่ล็อกอินอยู่ (ถ้ามี)
    db.staff.findUnique({ where: { userId: user.id }, select: { id: true } }),
  ])

  const preselectedId =
    requestedId && interviewOptions.some((o) => o.value === String(requestedId)) ? requestedId : null
  const initialParties = preselectedId ? await getReferralParties(preselectedId) : null
  // มีเลขบัตรและที่อยู่ของผู้สมัครในตัวอย่างหนังสือ ต้องบันทึกประวัติการเปิดดู (PDPA)
  if (initialParties) await auditView(user, "applicant", initialParties.applicantId)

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
          interviewId: initialParties ? String(initialParties.interviewId) : "",
          documentDate: todayInputValue(),
          issuedById: currentStaff ? String(currentStaff.id) : "",
        }}
        interviewOptions={interviewOptions}
        staffOptions={staffOptions}
        initialParties={initialParties}
      />
    </>
  )
}
