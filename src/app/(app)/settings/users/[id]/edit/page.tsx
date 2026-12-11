import { History, UserCog } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { buttonVariants } from "@/components/ui/button"
import { db } from "@/lib/db"
import { ADMIN_ROLES, toRole } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { AccountPanel } from "../../account-panel"
import { getDepartmentOptions, getLinkableStaffOptions } from "../../data"
import { EditUserForm } from "../../user-form"

export const metadata: Metadata = { title: "แก้ไขผู้ใช้" }

export default async function EditUserPage({ params }: PageProps<"/settings/users/[id]/edit">) {
  const currentUser = await requirePageRole(ADMIN_ROLES, "/settings/users", "edit")
  const { id } = await params
  // id ของ Better Auth เป็นข้อความสุ่ม (ไม่ใช่ตัวเลข) จำกัดความยาวกันค่าแปลกๆ
  if (id.length > 64) notFound()

  const [user, staffOptions, departmentOptions] = await Promise.all([
    db.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        banned: true,
        departmentId: true,
        staff: { select: { id: true } },
      },
    }),
    getLinkableStaffOptions(id),
    getDepartmentOptions(),
  ])
  if (!user) notFound()
  const isSelf = user.id === currentUser.id

  return (
    <div className="space-y-4">
      <PageHeader
        icon={UserCog}
        title={`แก้ไขผู้ใช้: ${user.name}`}
        description={user.email}
        actions={
          <Link href={`/settings/audit-log?user=${encodeURIComponent(user.id)}`} className={buttonVariants({ variant: "outline" })}>
            <History />
            ประวัติการใช้งานของบัญชีนี้
          </Link>
        }
      />
      <EditUserForm
        userId={user.id}
        isSelf={isSelf}
        defaultValues={{
          role: toRole(user.role),
          staffId: user.staff ? String(user.staff.id) : "",
          departmentId: user.departmentId === null ? "" : String(user.departmentId),
        }}
        staffOptions={staffOptions}
        departmentOptions={departmentOptions}
      />
      <AccountPanel userId={user.id} banned={Boolean(user.banned)} isSelf={isSelf} />
    </div>
  )
}
