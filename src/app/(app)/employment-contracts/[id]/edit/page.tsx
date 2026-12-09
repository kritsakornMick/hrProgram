import { FileBadge } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { findInterviewOptions } from "@/app/(app)/interviews/options"
import { PageHeader } from "@/components/page-header"
import { toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { parseId } from "@/lib/validators"
import { employmentContractPrintHref } from "../../data"
import { EmploymentContractForm } from "../../employment-contract-form"
import { EMPLOYMENT_CONTRACT_EDITORS } from "../../permissions"

export const metadata: Metadata = { title: "แก้ไขสัญญาจ้างงาน" }

export default async function EditEmploymentContractPage({ params }: PageProps<"/employment-contracts/[id]/edit">) {
  await requirePageRole(EMPLOYMENT_CONTRACT_EDITORS, "/employment-contracts", "edit")
  const { id } = await params
  const recordId = parseId(id)
  if (!recordId) notFound()

  const record = await db.employmentContract.findUnique({
    where: { id: recordId },
    select: {
      id: true,
      interviewId: true,
      contractDate: true,
      interview: { select: { documentCheck: { select: { applicantId: true, applicant: { select: { fullNameTh: true } } } } } },
    },
  })
  if (!record) notFound()

  const interviewOptions = await findInterviewOptions({ filter: { passedOnly: true }, includeId: record.interviewId })

  return (
    <>
      <PageHeader
        icon={FileBadge}
        title={`สัญญาจ้างงาน เลขที่ ${record.id}`}
        description={record.interview.documentCheck.applicant.fullNameTh}
      />
      <EmploymentContractForm
        recordId={record.id}
        defaultValues={{ interviewId: String(record.interviewId), contractDate: toDateInput(record.contractDate) }}
        interviewOptions={interviewOptions}
        printHref={employmentContractPrintHref(record.interview.documentCheck.applicantId)}
      />
    </>
  )
}
