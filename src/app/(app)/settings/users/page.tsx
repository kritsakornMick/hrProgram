import { Pencil, Plus, Search, Users } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { PageHeader } from "@/components/page-header"
import { PAGE_SIZE, Pagination, parsePage } from "@/components/pagination"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Prisma } from "@/generated/prisma/client"
import { formatThaiDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { ADMIN_ROLES, ROLE_LABELS, toRole } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"

export const metadata: Metadata = { title: "ผู้ใช้งานระบบ" }

/**
 * ผู้ใช้งานระบบ (#0) เฉพาะผู้ดูแลระบบ: เพิ่มผู้ใช้ กำหนดสิทธิ์ ผูกกับพนักงาน ระงับบัญชี ตั้งรหัสผ่านใหม่
 * ไม่มีการลบผู้ใช้ (ประวัติ PDPA ต้องรู้ว่าใครทำ) ให้ระงับบัญชีแทน
 */
export default async function UsersPage({ searchParams }: PageProps<"/settings/users">) {
  await requirePageRole(ADMIN_ROLES, "/settings/users")
  const { q, page: pageParam } = await searchParams
  const query = typeof q === "string" ? q.trim() : ""

  const where: Prisma.UserWhereInput | undefined = query
    ? {
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { email: { contains: query, mode: "insensitive" } },
        ],
      }
    : undefined

  const total = await db.user.count({ where })
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(parsePage(pageParam), totalPages)

  const users = await db.user.findMany({
    where,
    orderBy: [{ banned: "asc" }, { name: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      banned: true,
      createdAt: true,
      staff: { select: { name: true } },
      department: { select: { name: true } },
      sessions: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
  })

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  return (
    <>
      <PageHeader
        icon={Users}
        title="ผู้ใช้งานระบบ"
        description="บัญชีเข้าสู่ระบบ สิทธิ์การใช้งาน ฝ่าย และพนักงานที่ผูกกับบัญชี"
        actions={
          <Link href="/settings/users/new" className={buttonVariants()}>
            <Plus />
            เพิ่มผู้ใช้
          </Link>
        }
      />

      <Card>
        <CardContent className="space-y-4">
          <form className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={query} placeholder="ค้นหาชื่อหรืออีเมล แล้วกด Enter" className="pl-8" />
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ชื่อ / อีเมล</TableHead>
                <TableHead>สิทธิ์ / ฝ่าย</TableHead>
                <TableHead className="hidden md:table-cell">พนักงานที่ผูก</TableHead>
                <TableHead className="hidden lg:table-cell">เข้าสู่ระบบล่าสุด</TableHead>
                <TableHead>สถานะ</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    ไม่พบผู้ใช้
                  </TableCell>
                </TableRow>
              )}
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="max-w-56">
                    <p className="truncate font-medium">{u.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    <p>{ROLE_LABELS[toRole(u.role)]}</p>
                    <p className="text-xs text-muted-foreground">{u.department?.name ?? "ไม่สังกัดฝ่าย"}</p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{u.staff?.name ?? "-"}</TableCell>
                  <TableCell className="hidden lg:table-cell">{formatThaiDate(u.sessions[0]?.createdAt)}</TableCell>
                  <TableCell>
                    <Badge variant={u.banned ? "destructive" : "secondary"}>{u.banned ? "ระงับ" : "ใช้งาน"}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/settings/users/${u.id}/edit`}
                      className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                      aria-label={`แก้ไข ${u.name}`}
                    >
                      <Pencil />
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {total > 0
                ? `แสดง ${from.toLocaleString("th-TH")}–${to.toLocaleString("th-TH")} จากทั้งหมด ${total.toLocaleString("th-TH")} บัญชี`
                : "ทั้งหมด 0 บัญชี"}
            </p>
            <Pagination page={page} totalPages={totalPages} basePath="/settings/users" searchParams={{ q: query }} />
          </div>
        </CardContent>
      </Card>
    </>
  )
}
