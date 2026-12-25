import { Building, FileText, Pencil, Plus, Search } from "lucide-react"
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
import {
  CONTRACT_EXPIRY_WINDOW_DAYS,
  getBangkokEndOfDayAfterDays,
  getBangkokStartOfToday,
  getContractExpiryAlert,
} from "@/lib/contract-expiry"
import { formatThaiDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { canEditMenu } from "@/lib/permissions"
import { requireMenuPage } from "@/lib/session"
import { cn } from "@/lib/utils"
import { deleteCustomer } from "./actions"
import { CustomerExportButton } from "./customer-export-button"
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

const SELECT_CLASS = "h-9 rounded-md border border-input bg-background px-3 text-sm"

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const user = await requireMenuPage("/customers")
  const canEdit = canEditMenu(user, CUSTOMER_EDITORS, "/customers")
  const { q, year, month, page: pageParam, expiring } = await searchParams
  const query = typeof q === "string" ? q.trim() : ""
  const yearBe = typeof year === "string" && /^\d{4}$/.test(year) ? Number(year) : null
  const monthNumber = typeof month === "string" && /^\d{1,2}$/.test(month) ? Number(month) : null
  const validMonth = monthNumber !== null && monthNumber >= 1 && monthNumber <= 12 ? monthNumber : null
  const onlyExpiring = expiring === String(CONTRACT_EXPIRY_WINDOW_DAYS)

  const today = getBangkokStartOfToday()
  const cutoffDate = getBangkokEndOfDayAfterDays(CONTRACT_EXPIRY_WINDOW_DAYS)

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
  if (yearBe !== null) conditions.push({ awardedYear: yearBe - 543 })
  if (validMonth !== null) conditions.push({ awardedMonth: validMonth })
  if (onlyExpiring) {
    conditions.push({
      endDate: { not: null, lte: cutoffDate },
      OR: [{ status: null }, { status: { not: "หมดสัญญา" } }],
    })
  }
  const where: Prisma.CustomerWhereInput = { AND: conditions }

  const [total, awardedYears] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where: { awardedYear: { not: null } },
      distinct: ["awardedYear"],
      select: { awardedYear: true },
    }),
  ])
  // ปีในตัวกรองมาจากข้อมูลจริง ขึ้นปีใหม่แล้วไม่ต้องแก้โค้ด (รวมปีที่กำลังกรองอยู่ เผื่อเปิดจากลิงก์เก่า)
  const yearOptions = [
    ...new Set([...awardedYears.map((row) => row.awardedYear! + 543), ...(yearBe !== null ? [yearBe] : [])]),
  ].sort((a, b) => b - a)
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(parsePage(pageParam), totalPages)

  const customers = await db.customer.findMany({
    where,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    // กรองสัญญาใกล้หมด: เรียงตามวันหมดสัญญา ไม่แบ่งกลุ่มปี / ปกติ: ปีและเดือนที่ได้งานล่าสุดก่อน ไม่ระบุปีอยู่ท้าย
    orderBy: onlyExpiring
      ? [{ endDate: "asc" }, { id: "asc" }]
      : [
          { awardedYear: { sort: "desc", nulls: "last" } },
          { awardedMonth: { sort: "desc", nulls: "last" } },
          { id: "desc" },
        ],
    include: {
      company: { select: { nameTh: true } },
      _count: { select: { contacts: true } },
    },
  })

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  const hasFilter = query !== "" || yearBe !== null || validMonth !== null
  const filterParams = {
    q: query || undefined,
    year: yearBe !== null ? String(yearBe) : undefined,
    month: validMonth !== null ? String(validMonth) : undefined,
  }
  const showAllQuery = Object.fromEntries(Object.entries(filterParams).filter(([, value]) => value))

  return (
    <>
      <PageHeader
        icon={Building}
        title="หน่วยงานลูกค้า"
        description="ข้อมูลหน่วยงานลูกค้าในเครือ สัญญางาน และรายชื่อผู้ติดต่อ"
        actions={
          canEdit && (
            <div className="flex flex-wrap gap-2">
              <CustomerExportButton />
              <Link href="/customers/new" className={buttonVariants()}>
                <Plus />
                เพิ่มหน่วยงานลูกค้า
              </Link>
            </div>
          )
        }
      />

      <Card>
        <CardContent className="space-y-4">
          {/* key: เปลี่ยนตัวกรองจากลิงก์แล้วให้ช่องแสดงค่าตาม URL เสมอ */}
          <form
            key={`${query}|${yearBe}|${validMonth}|${onlyExpiring}`}
            method="get"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(16rem,1fr)_9rem_10rem_auto]"
          >
            {onlyExpiring && <input type="hidden" name="expiring" value={String(CONTRACT_EXPIRY_WINDOW_DAYS)} />}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="ค้นหาชื่อหน่วยงาน ชื่องาน หรือบริษัท"
                className="pl-8"
              />
            </div>
            <select name="year" defaultValue={filterParams.year ?? ""} aria-label="ปีที่ได้งาน" className={SELECT_CLASS}>
              <option value="">ทุกปี</option>
              {yearOptions.map((thaiYear) => (
                <option key={thaiYear} value={String(thaiYear)}>
                  {thaiYear}
                </option>
              ))}
            </select>
            <select name="month" defaultValue={filterParams.month ?? ""} aria-label="เดือนที่ได้งาน" className={SELECT_CLASS}>
              <option value="">ทุกเดือน</option>
              {THAI_MONTHS.map((monthName, index) => (
                <option key={monthName} value={String(index + 1)}>
                  {monthName}
                </option>
              ))}
            </select>
            <button type="submit" className={buttonVariants()}>
              กรอง
            </button>
          </form>
          {onlyExpiring && (
            <Link
              href={{ pathname: "/customers", query: showAllQuery }}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              แสดงทั้งหมด (กำลังกรองใกล้หมด {CONTRACT_EXPIRY_WINDOW_DAYS} วัน)
            </Link>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">รหัส</TableHead>
                <TableHead>ชื่อหน่วยงาน / ชื่องาน</TableHead>
                <TableHead className="hidden lg:table-cell">ภายใต้บริษัท</TableHead>
                <TableHead className="hidden md:table-cell">ระยะเวลาสัญญา</TableHead>
                <TableHead className="hidden sm:table-cell text-right">พนักงาน (หลัก/สำรอง)</TableHead>
                <TableHead>สถานะ</TableHead>
                {canEdit && <TableHead className="w-32" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {customers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={canEdit ? 7 : 6} className="py-10 text-center text-muted-foreground">
                    {hasFilter
                      ? "ไม่พบหน่วยงานลูกค้าตามเงื่อนไขที่เลือก"
                      : onlyExpiring
                        ? `ไม่มีสัญญาลูกค้าที่ใกล้หมดภายใน ${CONTRACT_EXPIRY_WINDOW_DAYS} วัน`
                        : "ยังไม่มีข้อมูลหน่วยงานลูกค้า"}
                  </TableCell>
                </TableRow>
              )}
              {customers.map((c, index) => {
                const expiryAlert = getContractExpiryAlert(c.endDate, c.status, today)
                const isOverdue = expiryAlert?.kind === "overdue"
                const startsYearGroup =
                  !onlyExpiring && (index === 0 || customers[index - 1].awardedYear !== c.awardedYear)
                return (
                  <Fragment key={c.id}>
                    {startsYearGroup && (
                      <TableRow>
                        <TableCell colSpan={canEdit ? 7 : 6} className="bg-muted/50 font-semibold">
                          {c.awardedYear ? `ปี ${c.awardedYear + 543}` : "ไม่ระบุปี"}
                        </TableCell>
                      </TableRow>
                    )}
                    <TableRow
                      className={cn(
                        expiryAlert &&
                          (isOverdue
                            ? "bg-destructive/5 hover:bg-destructive/10"
                            : "bg-amber-500/5 hover:bg-amber-500/10"),
                      )}
                    >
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={c.status === "หมดสัญญา" ? "destructive" : "secondary"}>
                            {c.status ?? "อยู่ในสัญญา"}
                          </Badge>
                          {expiryAlert && (
                            <Badge
                              variant={isOverdue ? "destructive" : "secondary"}
                              className={cn(
                                "font-medium",
                                isOverdue
                                  ? "bg-destructive text-destructive-foreground"
                                  : "bg-amber-500/15 text-amber-900 dark:text-amber-200",
                              )}
                            >
                              {expiryAlert.label}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      {canEdit && (
                        <TableCell className="text-right">
                          <Link
                            href={`/customers/${c.id}/print`}
                            target="_blank"
                            prefetch={false}
                            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                            aria-label={`ออกรายงาน ${c.name}`}
                            title="ออกรายงาน"
                          >
                            <FileText />
                          </Link>
                          <Link
                            href={`/customers/${c.id}/edit`}
                            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                            aria-label={`แก้ไข ${c.name}`}
                          >
                            <Pencil />
                          </Link>
                          <DeleteButton
                            action={deleteCustomer.bind(null, c.id)}
                            title="ลบหน่วยงานลูกค้า"
                            subject={` “${c.name}” พร้อมผู้ติดต่อ รถ บันทึกอุบัติเหตุ และไฟล์แนบทั้งหมด`}
                            ariaLabel={`ลบ ${c.name}`}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {total > 0
                ? `แสดง ${from.toLocaleString("th-TH")}–${to.toLocaleString("th-TH")} จากทั้งหมด ${total.toLocaleString("th-TH")} หน่วยงาน`
                : "ทั้งหมด 0 หน่วยงาน"}
            </p>
            <Pagination
              page={page}
              totalPages={totalPages}
              basePath="/customers"
              searchParams={{
                ...filterParams,
                ...(onlyExpiring ? { expiring: String(CONTRACT_EXPIRY_WINDOW_DAYS) } : {}),
              }}
            />
          </div>
        </CardContent>
      </Card>
    </>
  )
}