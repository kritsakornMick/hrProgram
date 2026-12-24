import { Building, Pencil, Plus, Search } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Fragment } from "react"
import { DeleteButton } from "@/components/delete-button"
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
import { canEditMenu } from "@/lib/permissions"
import { requireMenuPage } from "@/lib/session"
import { deleteCustomer } from "./actions"
import { CUSTOMER_EDITORS } from "./permissions"

export const metadata: Metadata = { title: "หน่วยงานลูกค้า" }

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
] as const

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const user = await requireMenuPage("/customers")
  const canEdit = canEditMenu(user, CUSTOMER_EDITORS, "/customers")
  const { q, year, month, page: pageParam } = await searchParams
  const query = typeof q === "string" ? q.trim() : ""
  const yearBe = typeof year === "string" && /^\d{4}$/.test(year) ? Number(year) : null
  const monthNumber = typeof month === "string" && /^\d{1,2}$/.test(month) ? Number(month) : null
  const validMonth = monthNumber !== null && monthNumber >= 1 && monthNumber <= 12 ? monthNumber : null
  const yearAd = yearBe !== null ? yearBe - 543 : null

  const conditions: Prisma.CustomerWhereInput[] = []
  if (query) {
    conditions.push({
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { jobName: { contains: query, mode: "insensitive" } },
        { company: { nameTh: { contains: query, mode: "insensitive" } } },
      ],
    })
  }
  if (yearAd !== null) conditions.push({ awardedYear: yearAd })
  if (validMonth !== null) conditions.push({ awardedMonth: validMonth })
  const where: Prisma.CustomerWhereInput = conditions.length > 0 ? { AND: conditions } : {}

  const allCustomers = await db.customer.findMany({
    where,
    include: {
      company: { select: { nameTh: true } },
      _count: { select: { contacts: true } },
    },
  })

  allCustomers.sort((a, b) => {
    if (a.awardedYear === null && b.awardedYear !== null) return 1
    if (a.awardedYear !== null && b.awardedYear === null) return -1
    if (a.awardedYear !== b.awardedYear) return (b.awardedYear ?? 0) - (a.awardedYear ?? 0)
    if ((a.awardedMonth ?? 0) !== (b.awardedMonth ?? 0)) return (b.awardedMonth ?? 0) - (a.awardedMonth ?? 0)
    return b.id - a.id
  })

  const total = allCustomers.length
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(parsePage(pageParam), totalPages)
  const customers = allCustomers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  return (
    <>
      <PageHeader
        icon={Building}
        title="หน่วยงานลูกค้า"
        description="ข้อมูลหน่วยงานลูกค้าในเครือ สัญญางาน และรายชื่อผู้ติดต่อ"
        actions={
          canEdit && (
            <Link href="/customers/new" className={buttonVariants()}>
              <Plus />
              เพิ่มหน่วยงานลูกค้า
            </Link>
          )
        }
      />

      <Card>
        <CardContent className="space-y-4">
          <form method="get" className="grid gap-3 sm:grid-cols-[minmax(16rem,1fr)_9rem_10rem_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input name="q" defaultValue={query} placeholder="ค้นหา..." className="pl-8" />
            </div>
            <select name="year" defaultValue={yearBe ? String(yearBe) : ""} aria-label="ปีที่ได้งาน" className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">ทุกปี</option>
              {[2570, ...Array.from({ length: 10 }, (_, index) => 2569 - index)].map((thaiYear) => (
                <option key={thaiYear} value={String(thaiYear)}>
                  {thaiYear}
                </option>
              ))}
            </select>
            <select name="month" defaultValue={validMonth ? String(validMonth) : ""} aria-label="เดือนที่ได้งาน" className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">ทุกเดือน</option>
              {THAI_MONTHS.map((monthName, index) => (
                <option key={monthName} value={String(index + 1)}>
                  {monthName}
                </option>
              ))}
            </select>
            <button type="submit" className={buttonVariants()}>กรอง</button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">รหัส</TableHead>
                <TableHead>ชื่อหน่วยงาน / ชื่องาน</TableHead>
                <TableHead className="hidden lg:table-cell">ภายใต้บริษัท</TableHead>
                <TableHead className="hidden md:table-cell">ระยะเวลาสัญญา</TableHead>
                <TableHead className="hidden sm:table-cell text-right">พนักงาน (หลัก/สำรอง)</TableHead>
                <TableHead>สถานะ</TableHead>
                {canEdit && <TableHead className="w-24" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {customers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={canEdit ? 7 : 6} className="py-10 text-center text-muted-foreground">
                    ไม่พบหน่วยงานลูกค้าตามเงื่อนไข
                  </TableCell>
                </TableRow>
              )}
              {customers.map((c) => (
                <Fragment key={c.id}>
                  {customers.findIndex((row) => row.awardedYear === c.awardedYear) === customers.indexOf(c) && (
                    <TableRow>
                      <TableCell colSpan={canEdit ? 7 : 6} className="bg-muted/50 font-semibold">
                        {c.awardedYear ? `ปี ${c.awardedYear + 543}` : "ไม่ระบุปี"}
                      </TableCell>
                    </TableRow>
                  )}
                  <TableRow>
                    <TableCell className="font-medium">CUST{String(c.id).padStart(3, "0")}</TableCell>
                    <TableCell>
                      <div className="font-medium">{c.name}</div>
                      {c.jobName && <div className="text-xs text-muted-foreground">{c.jobName}</div>}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">{c.company?.nameTh ?? "-"}</TableCell>
                    <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                      {c.startDate || c.endDate
                        ? `${c.startDate ? formatThaiDate(c.startDate) : "-"} ถึง ${c.endDate ? formatThaiDate(c.endDate) : "-"}`
                        : "-"}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-right">
                      {(c.headcount ?? 0).toLocaleString("th-TH")} / {(c.reserveHeadcount ?? 0).toLocaleString("th-TH")} คน
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.status === "หมดสัญญา" ? "destructive" : "secondary"}>
                        {c.status ?? "อยู่ในสัญญา"}
                      </Badge>
                    </TableCell>
                    {canEdit && (
                      <TableCell className="text-right">
                        <Link href={`/customers/${c.id}/edit`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label={`แก้ไข ${c.name}`}>
                          <Pencil />
                        </Link>
                        <DeleteButton action={deleteCustomer.bind(null, c.id)} title="ลบหน่วยงานลูกค้า" subject={` “${c.name}” และรายชื่อผู้ติดต่อทั้งหมด`} ariaLabel={`ลบ ${c.name}`} />
                      </TableCell>
                    )}
                  </TableRow>
                </Fragment>
              ))}
            </TableBody>
          </Table>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {total > 0
                ? `แสดง ${from.toLocaleString("th-TH")}–${to.toLocaleString("th-TH")} จากทั้งหมด ${total.toLocaleString("th-TH")} หน่วยงาน`
                : "ทั้งหมด 0 หน่วยงาน"}
            </p>
            <Pagination page={page} totalPages={totalPages} basePath="/customers" searchParams={{ q: query || undefined, year: yearBe ? String(yearBe) : undefined, month: validMonth ? String(validMonth) : undefined }} />
          </div>
        </CardContent>
      </Card>
    </>
  )
}
