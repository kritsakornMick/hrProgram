import { KeyRound, Pencil, Plus } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { DeleteButton } from "@/components/delete-button"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { db } from "@/lib/db"
import { ADMIN_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { deleteDepartment } from "./actions"
import { DEPARTMENT_MENUS } from "./schema"

export const metadata: Metadata = { title: "ฝ่ายและสิทธิ์การใช้งาน" }

/**
 * ฝ่ายและสิทธิ์การใช้งาน (เฉพาะผู้ดูแลระบบ)
 * กำหนดว่าผู้ใช้แต่ละฝ่ายเห็นเมนูใด และเพิ่ม/แก้ไขได้หรือดูอย่างเดียว
 * ฝ่ายมีไม่กี่ฝ่าย จึงแสดงทั้งหมดในหน้าเดียว (ไม่แบ่งหน้า)
 */
export default async function DepartmentsPage() {
  await requirePageRole(ADMIN_ROLES, "/settings/departments")

  const departments = await db.department.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      permissions: { select: { menu: true, level: true } },
      _count: { select: { users: true } },
    },
  })
  const unassigned = await db.user.count({ where: { departmentId: null } })
  const menuSet = new Set<string>(DEPARTMENT_MENUS)

  return (
    <>
      <PageHeader
        icon={KeyRound}
        title="ฝ่ายและสิทธิ์การใช้งาน"
        description="กำหนดว่าผู้ใช้แต่ละฝ่ายเข้าเมนูใดได้ และเพิ่ม/แก้ไขได้หรือดูอย่างเดียว"
        actions={
          <Link href="/settings/departments/new" className={buttonVariants()}>
            <Plus />
            เพิ่มฝ่าย
          </Link>
        }
      />

      <Card>
        <CardContent className="space-y-4">
          <p className="rounded-lg border border-brand-orange/30 bg-tint-orange p-3 text-sm">
            ผู้ใช้ที่ยังไม่สังกัดฝ่าย ({unassigned} คน) ใช้สิทธิ์ตามระดับผู้ใช้อย่างเดียว เห็นทุกเมนูเหมือนเดิม ·
            กำหนดฝ่ายให้ผู้ใช้ได้ที่เมนู{" "}
            <Link href="/settings/users" className="font-medium text-primary underline-offset-4 hover:underline">
              ผู้ใช้งานระบบ
            </Link>
          </p>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ชื่อฝ่าย</TableHead>
                <TableHead>สิทธิ์</TableHead>
                <TableHead className="hidden sm:table-cell">ผู้ใช้</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {departments.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    ยังไม่มีฝ่าย กด &quot;เพิ่มฝ่าย&quot; เพื่อเริ่มกำหนดสิทธิ์
                  </TableCell>
                </TableRow>
              )}
              {departments.map((d) => {
                const rows = d.permissions.filter((p) => menuSet.has(p.menu))
                const editCount = rows.filter((p) => p.level === "edit").length
                const viewCount = rows.filter((p) => p.level === "view").length
                return (
                  <TableRow key={d.id}>
                    <TableCell className="max-w-56 whitespace-normal">
                      <p className="font-medium">{d.name}</p>
                      {d.description && <p className="text-xs text-muted-foreground">{d.description}</p>}
                      <p className="text-xs text-muted-foreground sm:hidden">ผู้ใช้ {d._count.users} คน</p>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="secondary">เพิ่ม/แก้ไข {editCount}</Badge>
                        <Badge variant="outline">ดูอย่างเดียว {viewCount}</Badge>
                        <Badge variant="outline">ไม่เห็น {DEPARTMENT_MENUS.length - editCount - viewCount}</Badge>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{d._count.users} คน</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Link
                        href={`/settings/departments/${d.id}/edit`}
                        className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                        aria-label={`แก้ไข ${d.name}`}
                      >
                        <Pencil />
                      </Link>
                      <DeleteButton
                        action={deleteDepartment.bind(null, d.id)}
                        title="ลบฝ่าย"
                        subject={` “${d.name}”`}
                        ariaLabel={`ลบ ${d.name}`}
                      />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  )
}
