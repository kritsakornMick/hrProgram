import type { Metadata } from "next"
import { findInterviewOptions } from "@/app/(app)/interviews/options"
import { todayInputValue } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { getStaffOptions } from "../data"
import { ReferralFormHeader } from "../form-header"
import { REFERRAL_EDITORS } from "../permissions"
import { ReferralForm } from "../referral-form"
import { emptyReferral } from "../schema"

export const metadata: Metadata = { title: "ทำหนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบ" }

export default async function NewReferralPage() {
  const user = await requirePageRole(REFERRAL_EDITORS, "/interview-referrals", "edit")
  const [interviewOptions, staffOptions, currentStaff] = await Promise.all([
    findInterviewOptions({}),
    getStaffOptions(),
    // ผู้ทำหนังสือเริ่มต้น = พนักงานที่ผูกกับบัญชีที่ล็อกอินอยู่ (ถ้ามี)
    db.staff.findUnique({ where: { userId: user.id }, select: { id: true } }),
  ])

  return (
    <>
      <ReferralFormHeader
        crumb="ทำหนังสือใหม่"
        title="หนังสือส่งตัวพนักงานเพื่อสัมภาษณ์และทดสอบ"
        description="เลือกประเภทหนังสือและการสัมภาษณ์ กรอกผู้รับหนังสือ แล้วบันทึกเพื่อพิมพ์"
      />
      <ReferralForm
        defaultValues={{
          ...emptyReferral,
          documentDate: todayInputValue(),
          issuedById: currentStaff ? String(currentStaff.id) : "",
        }}
        interviewOptions={interviewOptions}
        staffOptions={staffOptions}
        initialParties={null}
      />
    </>
  )
}