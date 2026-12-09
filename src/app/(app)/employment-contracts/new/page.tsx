import { FileBadge } from "lucide-react"
import type { Metadata } from "next"
import { findInterviewOptions } from "@/app/(app)/interviews/options"
import { INTERVIEW_PASSED } from "@/app/(app)/interviews/schema"
import { PageHeader } from "@/components/page-header"
import { todayInputValue } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { parseId } from "@/lib/validators"
import { EmploymentContractForm } from "../employment-contract-form"
import { EMPLOYMENT_CONTRACT_EDITORS } from "../permissions"
import { emptyEmploymentContract } from "../schema"

export const metadata: Metadata = { title: "ทำสัญญาจ้างงาน" }

/** ?interviewId=12 เลือกการสัมภาษณ์ไว้ให้ (เฉพาะผล "ผ่าน") */
export default async function NewEmploymentContractPage({ searchParams }: PageProps<"/employment-contracts/new">) {
  await requirePageRole(EMPLOYMENT_CONTRACT_EDITORS, "/employment-contracts", "edit")
  const { interviewId: interviewIdParam } = await searchParams
  const requestedId = parseId(interviewIdParam)
  const requested = requestedId
    ? await db.interview.findFirst({ where: { id: requestedId, result: INTERVIEW_PASSED }, select: { id: true } })
    : null

  const interviewOptions = await findInterviewOptions({ filter: { passedOnly: true }, includeId: requested?.id })

  return (
    <>
      <PageHeader icon={FileBadge} title="ทำสัญญาจ้างงาน" description="เลือกการสัมภาษณ์ที่ผ่าน ใส่วันที่ทำสัญญา แล้วบันทึกเพื่อพิมพ์" />
      <EmploymentContractForm
        defaultValues={{
          ...emptyEmploymentContract,
          interviewId: requested ? String(requested.id) : "",
          contractDate: todayInputValue(),
        }}
        interviewOptions={interviewOptions}
      />
    </>
  )
}
