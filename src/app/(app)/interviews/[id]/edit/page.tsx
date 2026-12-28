import { Handshake } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { auditView } from "@/lib/audit"
import { toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { InterviewForm } from "../../interview-form"
import { findDocumentCheckOptions, selectableCustomers } from "../../options"

export const metadata: Metadata = { title: "แก้ไขข้อมูลการสัมภาษณ์" }

export default async function EditInterviewPage({ params }: PageProps<"/interviews/[id]/edit">) {
  const user = await requirePageRole(HR_ROLES, "/interviews", "edit")
  const { id } = await params
  const interviewId = Number(id)
  if (!isValidInt4Id(interviewId)) notFound()

  const interview = await db.interview.findUnique({
    where: { id: interviewId },
    include: {
      documentCheck: {
        include: {
          applicant: { select: { fullNameTh: true } },
        },
      },
      customer: { select: { companyId: true } },
      allowances: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
    },
  })
  if (!interview) notFound()

  const [documentChecks, companies, customers, staffList] = await Promise.all([
    findDocumentCheckOptions({ includeId: interview.documentCheckId }),
    db.company.findMany({
      select: { id: true, nameTh: true },
      orderBy: { id: "asc" },
    }),
    db.customer.findMany({
      where: selectableCustomers(interview.customerId),
      select: { id: true, name: true, jobName: true, companyId: true },
      orderBy: { name: "asc" },
    }),
    db.staff.findMany({
      select: { id: true, name: true, position: true },
      orderBy: { name: "asc" },
    }),
  ])

  // หน้าแก้ไขแสดงเลขบัญชีธนาคาร ต้องบันทึกประวัติการเข้าถึงข้อมูลส่วนบุคคล (PDPA)
  await auditView(user, "interview", interview.id)

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Handshake}
        title="แก้ไขข้อมูลการสัมภาษณ์"
        description={interview.documentCheck.applicant.fullNameTh}
      />
      <InterviewForm
        interviewId={interview.id}
        documentChecks={documentChecks}
        companies={companies}
        customers={customers}
        staffList={staffList}
        defaultValues={{
          updatedAt: interview.updatedAt.toISOString(),
          documentCheckId: String(interview.documentCheckId),
          companyFilterId: interview.customer?.companyId ? String(interview.customer.companyId) : "",
          customerId: interview.customerId ? String(interview.customerId) : "",
          staffId: interview.staffId ? String(interview.staffId) : "",
          interviewedAt: toDateInput(interview.interviewedAt),
          result: interview.result ?? "",
          resultReason: interview.resultReason ?? "",
          employmentStatus: interview.employmentStatus ?? "",
          wageRate: interview.wageRate ? String(interview.wageRate) : "",
          wageType: interview.wageType ?? "",
          allowances: interview.allowances.map((item) => ({
            name: item.name,
            amount: String(item.amount),
            unit: item.unit ?? "",
          })),
          position: interview.position ?? "",
          startDate: toDateInput(interview.startDate),
          probationDays: interview.probationDays ? String(interview.probationDays) : "",
          probationStartDate: toDateInput(interview.probationStartDate),
          probationEndDate: toDateInput(interview.probationEndDate),
          comment: interview.comment ?? "",
          bankName: interview.bankName ?? "",
          bankAccountNo: interview.bankAccountNo ?? "",
        }}
      />
    </div>
  )
}