import { FileCheck2 } from "lucide-react"
import type { Metadata } from "next"
import { PageHeader } from "@/components/page-header"
import { todayInputValue } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { DocumentCheckForm } from "../document-check-form"
import { findApplicantOptions } from "../options"
import { DOCUMENT_CHECK_EDITORS } from "../permissions"
import { createEmptyDocumentCheck } from "../schema"

export const metadata: Metadata = { title: "เพิ่มแบบตรวจเอกสารสมัครงาน" }

export default async function NewDocumentCheckPage() {
  const user = await requirePageRole(DOCUMENT_CHECK_EDITORS, "/document-checks", "edit")

  const [applicants, staffList, currentStaff] = await Promise.all([
    findApplicantOptions({}),
    db.staff.findMany({
      orderBy: [{ code: "asc" }, { name: "asc" }],
      select: { id: true, code: true, name: true, position: true },
    }),
    db.staff.findUnique({
      where: { userId: user.id },
      select: { id: true },
    }),
  ])

  const defaultValues = createEmptyDocumentCheck(todayInputValue())
  if (currentStaff) {
    defaultValues.checkedById = String(currentStaff.id)
  }

  return (
    <>
      <PageHeader
        icon={FileCheck2}
        title="เพิ่มแบบตรวจเอกสารสมัครงาน"
        description="บันทึกผลการตรวจสอบเอกสารประกอบการสมัครงานของผู้สมัคร"
      />
      <DocumentCheckForm
        defaultValues={defaultValues}
        applicants={applicants}
        staffList={staffList}
      />
    </>
  )
}