import { UsersRound } from "lucide-react"
import type { Metadata } from "next"
import { PageHeader } from "@/components/page-header"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { emptyStaff } from "../schema"
import { StaffForm } from "../staff-form"

export const metadata: Metadata = { title: "เพิ่มพนักงานบริษัท" }

export default async function NewStaffPage() {
  await requirePageRole(HR_ROLES, "/staff", "edit")
  return (
    <>
      <PageHeader icon={UsersRound} title="เพิ่มพนักงานบริษัท" description="จัดการข้อมูลพนักงานบริษัทและฝ่ายบุคคล" />
      <StaffForm defaultValues={emptyStaff} />
    </>
  )
}