import { Handshake } from "lucide-react"
import type { Metadata } from "next"
import { PageHeader } from "@/components/page-header"
import { db } from "@/lib/db"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { InterviewForm } from "../interview-form"
import { findDocumentCheckOptions, selectableCustomers } from "../options"
import { emptyInterview } from "../schema"

export const metadata: Metadata = { title: "บันทึกผลการสัมภาษณ์" }

export default async function NewInterviewPage() {
  await requirePageRole(HR_ROLES, "/interviews", "edit")

  const [documentChecks, companies, customers, staffList] = await Promise.all([
    findDocumentCheckOptions({}),
    db.company.findMany({
      select: { id: true, nameTh: true },
      orderBy: { id: "asc" },
    }),
    db.customer.findMany({
      where: selectableCustomers(),
      select: { id: true, name: true, jobName: true, companyId: true },
      orderBy: { name: "asc" },
    }),
    db.staff.findMany({
      select: { id: true, name: true, position: true },
      orderBy: { name: "asc" },
    }),
  ])

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Handshake}
        title="บันทึกผลการสัมภาษณ์"
        description="กรอกรายละเอียดการสัมภาษณ์งาน สังกัดหน่วยงาน และการประเมินผู้สมัครงาน"
      />
      <InterviewForm
        documentChecks={documentChecks}
        companies={companies}
        customers={customers}
        staffList={staffList}
        defaultValues={emptyInterview}
      />
    </div>
  )
}