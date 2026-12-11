import type { Metadata } from "next"
import { findInterviewOptions } from "@/app/(app)/interviews/options"
import { todayInputValue } from "@/lib/dates"
import { requirePageRole } from "@/lib/session"
import { BackgroundCheckForm } from "../background-check-form"
import { BackgroundCheckFormHeader } from "../form-header"
import { BACKGROUND_CHECK_EDITORS } from "../permissions"
import { emptyBackgroundCheck } from "../schema"

export const metadata: Metadata = { title: "ทำหนังสือมอบอำนาจ" }

export default async function NewBackgroundCheckPage() {
  await requirePageRole(BACKGROUND_CHECK_EDITORS, "/background-checks", "edit")
  const interviewOptions = await findInterviewOptions({})

  return (
    <>
      <BackgroundCheckFormHeader
        crumb="ทำหนังสือใหม่"
        title="หนังสือมอบอำนาจและตรวจประวัติ"
        description="เลือกการสัมภาษณ์ กรอกข้อมูลผู้รับมอบอำนาจ แล้วบันทึกเพื่อพิมพ์"
      />
      <BackgroundCheckForm
        defaultValues={{ ...emptyBackgroundCheck, documentDate: todayInputValue() }}
        interviewOptions={interviewOptions}
        initialParties={null}
      />
    </>
  )
}
