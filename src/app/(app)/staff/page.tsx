import { Pencil, Plus, Search, UsersRound } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { DeleteButton } from "@/components/delete-button"
import { PageHeader } from "@/components/page-header"
import { PAGE_SIZE, Pagination, parsePage } from "@/components/pagination"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Prisma } from "@/generated/prisma/client"
import { db } from "@/lib/db"
import { canEditMenu, HR_ROLES } from "@/lib/permissions"
import { requireMenuPage } from "@/lib/session"
import { deleteStaff } from "./actions"

export const metadata: Metadata = { title: "พนักงานบริษัท" }

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const user = await requireMenuPage("/staff")
  const canEdit = canEditMenu(user, HR_ROLES, "/staff")
  const { q, page: pageParam } = await searchParams
  const query = typeof q === "string" ? q.trim() : ""

  const where: Prisma.StaffWhereInput | undefined = query
      ? {
          OR: [
            { code: { contains: query, mode: "insensitive" } },
            { name: { contains: query, mode: "insensitive" } },
            { position: { contains: query, mode: "insensitive" } },
            { department: { contains: query, mode: "insensitive" } },
          ],
        }
      : undefined

  const total = await db.staff.count({ where })
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(parsePage(pageParam), totalPages)

  const staffList = await db.staff.findMany({
    where,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    orderBy: [{ code: "asc" }, { id: "asc" }],
  })

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  return (
    <>
      <PageHeader
        icon={UsersRound}
        title="พนักงานบริษัท"
        description="จัดการข้อมูลพนักงานฝ่ายบุคคล ผู้ตรวจสอบเอกสาร และผู้สัมภาษณ์งาน"
        actions={
          canEdit && (
            <Link href="/staff/new" className={buttonVariants()}>
              <Plus />
              เพิ่มพนักงานบริษัท
            </Link>
          )
        }
      />

      <Card>
        <CardContent className="space-y-4">
          <form className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={query} placeholder="ค้นหารหัส ชื่อ หรือตำแหน่ง แล้วกด Enter" className="pl-8" />
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-28">รหัส</TableHead>
                <TableHead>ชื่อพนักงาน</TableHead>
                <TableHead className="hidden md:table-cell">ตำแหน่ง / หน่วยงาน</TableHead>
                <TableHead className="hidden lg:table-cell">โทรศัพท์</TableHead>
                <TableHead>สถานะ</TableHead>
                {canEdit && <TableHead className="w-24" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {staffList.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                    {query ? `ไม่พบพนักงานที่ตรงกับ “${query}”` : "ยังไม่มีข้อมูลพนักงานบริษัท"}
                  </TableCell>
                </TableRow>
              )}
              {staffList.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.code ?? "-"}</TableCell>
                  <TableCell>
                    <div>{s.name}</div>
                    {s.email && <div className="text-xs text-muted-foreground">{s.email}</div>}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div>{s.position ?? "-"}</div>
                    {s.department && <div className="text-xs text-muted-foreground">{s.department}</div>}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">{s.phone ?? "-"}</TableCell>
                  <TableCell>
                    {s.status ? (
                      <Badge variant={s.status === "ลาออก" ? "destructive" : "secondary"}>{s.status}</Badge>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  {canEdit && (
                    <TableCell className="text-right">
                      <Link
                        href={`/staff/${s.id}/edit`}
                        className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                        aria-label={`แก้ไข ${s.name}`}
                      >
                        <Pencil />
                      </Link>
                      <DeleteButton action={deleteStaff.bind(null, s.id)} title="ลบข้อมูลพนักงานบริษัท" subject={` “${s.name}”`} ariaLabel={`ลบ ${s.name}`} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {total > 0
                ? `แสดง ${from.toLocaleString("th-TH")}–${to.toLocaleString("th-TH")} จากทั้งหมด ${total.toLocaleString("th-TH")} คน`
                : "ทั้งหมด 0 คน"}
            </p>
            <Pagination page={page} totalPages={totalPages} basePath="/staff" searchParams={{ q: query }} />
          </div>
        </CardContent>
      </Card>
    </>
  )
}