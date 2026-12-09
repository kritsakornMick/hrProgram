import { KeyRound } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { db } from "@/lib/db"
import { ADMIN_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { DepartmentForm } from "../../department-form"
import { permissionsFromRows } from "../../schema"

export const metadata: Metadata = { title: "แก้ไขฝ่าย" }

export default async function EditDepartmentPage({ params }: PageProps<"/settings/departments/[id]/edit">) {
  await requirePageRole(ADMIN_ROLES, "/settings/departments", "edit")
  const { id } = await params
  const departmentId = Number(id)
  if (!isValidInt4Id(departmentId)) notFound()

  const department = await db.department.findUnique({
    where: { id: departmentId },
    select: {
      id: true,
      name: true,
      description: true,
      permissions: { select: { menu: true, level: true } },
      users: { orderBy: { name: "asc" }, select: { name: true } },
    },
  })
  if (!department) notFound()

  const members = department.users.map((u) => u.name).join(", ")
  return (
    <>
      <PageHeader
        icon={KeyRound}
        title={`แก้ไขฝ่าย: ${department.name}`}
        description={members ? `ผู้ใช้ในฝ่าย: ${members}` : "ยังไม่มีผู้ใช้ในฝ่ายนี้"}
      />
      <DepartmentForm
        departmentId={department.id}
        defaultValues={{
          name: department.name,
          description: department.description ?? "",
          permissions: permissionsFromRows(department.permissions),
        }}
      />
    </>
  )
}
