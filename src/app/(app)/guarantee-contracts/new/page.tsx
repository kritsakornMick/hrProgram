import { ArrowLeft, ShieldCheck } from "lucide-react"
import type { Metadata } from "next"
import { findInterviewOptions } from "@/app/(app)/interviews/options"
import Link from "next/link"
import { PageHeader } from "@/components/page-header"
import { buttonVariants } from "@/components/ui/button"
import { todayInputValue } from "@/lib/dates"
import { requirePageRole } from "@/lib/session"
import { parseId } from "@/lib/validators"
import { getGuaranteeContractParties } from "../data"
import { GuaranteeContractForm } from "../guarantee-contract-form"
import { GUARANTEE_CONTRACT_EDITORS } from "../permissions"
import { createEmptyGuaranteeContract, guaranteePartyFields } from "../schema"

export const metadata: Metadata = { title: "ทำสัญญาค้ำประกันบุคคลเข้าทำงาน" }

export default async function NewGuaranteeContractPage({
  searchParams,
}: PageProps<"/guarantee-contracts/new">) {
  await requirePageRole(GUARANTEE_CONTRACT_EDITORS, "/guarantee-contracts", "edit")
  const { interviewId: interviewIdParam } = await searchParams
  const preselectedId = parseId(interviewIdParam)

  const [interviewOptions, initialParties] = await Promise.all([
    findInterviewOptions({ includeId: preselectedId }),
    preselectedId ? getGuaranteeContractParties(preselectedId) : Promise.resolve(null),
  ])

  const today = todayInputValue()
  const defaultValues = {
    ...createEmptyGuaranteeContract(today),
    // เปิดจาก ?interviewId=: เติมข้อมูลผู้ถูกค้ำประกันให้เลย (ฟอร์มจะไม่โหลดซ้ำเพราะเป็นการสัมภาษณ์เดิม)
    ...(initialParties ? guaranteePartyFields(initialParties, today) : {}),
    interviewId: initialParties ? String(initialParties.interviewId) : "",
  }

  return (
    <>
      <PageHeader
        icon={ShieldCheck}
        title="ทำสัญญาค้ำประกันบุคคลเข้าทำงาน"
        description="บันทึกข้อมูลผู้ค้ำประกันและผู้ถูกค้ำประกัน"
        actions={
          <Link href="/guarantee-contracts" className={buttonVariants({ variant: "ghost" })}>
            <ArrowLeft />
            กลับ
          </Link>
        }
      />
      <GuaranteeContractForm
        defaultValues={defaultValues}
        interviewOptions={interviewOptions}
        initialParties={initialParties}
      />
    </>
  )
}