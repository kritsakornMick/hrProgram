import { UserPlus } from "lucide-react"
import type { Metadata } from "next"
import { PageHeader } from "@/components/page-header"
import { ADMIN_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { getDepartmentOptions, getLinkableStaffOptions } from "../data"
import { emptyUser } from "../schema"
import { CreateUserForm } from "../user-form"

export const metadata: Metadata = { title: "เพิ่มผู้ใช้" }

export default async function NewUserPage() {
  await requirePageRole(ADMIN_ROLES, "/settings/users", "edit")
  const [staffOptions, departmentOptions] = await Promise.all([getLinkableStaffOptions(), getDepartmentOptions()])
  return (
    <>
      <PageHeader icon={UserPlus} title="เพิ่มผู้ใช้" description="สร้างบัญชีเข้าสู่ระบบให้พนักงาน" />
      <CreateUserForm defaultValues={emptyUser} staffOptions={staffOptions} departmentOptions={departmentOptions} />
    </>
  )
}
