import { KeyRound } from "lucide-react"
import type { Metadata } from "next"
import { PageHeader } from "@/components/page-header"
import { ADMIN_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { DepartmentForm } from "../department-form"
import { emptyDepartment } from "../schema"

export const metadata: Metadata = { title: "เพิ่มฝ่าย" }

export default async function NewDepartmentPage() {
  await requirePageRole(ADMIN_ROLES, "/settings/departments", "edit")
  return (
    <>
      <PageHeader icon={KeyRound} title="เพิ่มฝ่าย" description="ตั้งชื่อฝ่ายและเลือกเมนูที่ผู้ใช้ในฝ่ายเข้าได้" />
      <DepartmentForm defaultValues={emptyDepartment()} />
    </>
  )
}
