import { Building, FileSpreadsheet, FileText, FolderOpen, X } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Fragment } from "react"
import { DeleteButton } from "@/components/delete-button"
import { PageHeader } from "@/components/page-header"
import { PAGE_SIZE, Pagination, parsePage } from "@/components/pagination"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  CLOSED_CONTRACT_STATUSES,
  CONTRACT_EXPIRY_WINDOW_DAYS,
  CUSTOMER_CANCELLED_STATUS,
  getBangkokStartOfToday,
  getContractExpiryAlert,
} from "@/lib/contract-expiry"
import { formatThaiDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { canEditMenu, hasRole } from "@/lib/permissions"
import { requireMenuPage } from "@/lib/session"
import { cn } from "@/lib/utils"
import { deleteCustomer } from "./actions"
import { customerCode } from "./customer-code"
import { CustomerFilterForm } from "./customer-filter-form"
import { customerOrderBy, customerWhere } from "./filter-query"
import { customerFilterParams, parseCustomerFilters } from "./filter-schema"
import { CUSTOMER_EDITORS } from "./permissions"

export const metadata: Metadata = { title: "หน่วยงานลูกค้า" }

export default async function CustomersPage({ searchParams }: PageProps<"/customers">) {
  const user = await requireMenuPage("/customers")
  const canEdit = canEditMenu(user, CUSTOMER_EDITORS, "/customers")
  /** เปิดรายละเอียด รายงาน และไฟล์ได้ (ตรงกับสิทธิ์ของหน้านั้นๆ) */
  const canOpen = hasRole(user.role, CUSTOMER_EDITORS)
  const params = await searchParams
  const filters = parseCustomerFilters(params)
  const filterParams = customerFilterParams(filters)
  const filterQuery = new URLSearchParams(filterParams).toString()
  const onlyExpiring = filters.expiring
  const where = customerWhere(filters)
  const today = getBangkokStartOfToday()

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
    ...new Set([...awardedYears.map((row) => String(row.awardedYear! + 543)), ...(filters.year ? [filters.year] : [])]),
  ].sort((a, b) => Number(b) - Number(a))
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(parsePage(params.page), totalPages)

  const customers = await db.customer.findMany({
    where,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    orderBy: customerOrderBy(filters),
    include: {
      company: { select: { nameTh: true } },
      _count: { select: { contacts: true } },
    },
  })

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  return (
    <>
      <PageHeader
        icon={Building}
        title="หน่วยงานลูกค้า"
        description="ข้อมูลมาจากระบบการตลาด เพิ่มหรือแก้ไขได้ที่ระบบการตลาดเท่านั้น"
        actions={
          canOpen && (
            <Link href="/customers/tor" className={buttonVariants({ variant: "outline" })}>
              <FolderOpen />
              ที่เก็บไฟล์ TOR
            </Link>
          )
        }
      />

      <Card>
        <CardContent className="space-y-4">
          {/* key: เปลี่ยนตัวกรองจากลิงก์แล้วให้ช่องแสดงค่าตาม URL เสมอ */}
          <CustomerFilterForm key={filterQuery} filters={filters} yearOptions={yearOptions} />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <p className="text-sm font-medium">
              {filterQuery ? "ผลการกรอง" : "ทั้งหมด"} {total.toLocaleString("th-TH")} หน่วยงาน
              {onlyExpiring && ` (สัญญาใกล้หมดภายใน ${CONTRACT_EXPIRY_WINDOW_DAYS} วัน)`}
            </p>
            <div className="flex flex-wrap gap-2">
              {filterQuery && (
                <Link href="/customers" className={buttonVariants({ variant: "outline" })}>
                  <X />
                  ล้างตัวกรอง
                </Link>
              )}
              {/* <a> ธรรมดาเพราะเป็นการดาวน์โหลดไฟล์ ส่งออกตามตัวกรองที่ใช้อยู่ ครบทุกหน้า */}
              {canEdit && total > 0 && (
                <a
                  href={filterQuery ? `/customers/export?${filterQuery}` : "/customers/export"}
                  className={buttonVariants({ variant: "outline" })}
                >
                  <FileSpreadsheet />
                  ส่งออก Excel (CSV)
                </a>
              )}
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">รหัส</TableHead>
                <TableHead>ชื่อหน่วยงาน / ชื่องาน</TableHead>
                <TableHead className="hidden lg:table-cell">ภายใต้บริษัท</TableHead>
                <TableHead className="hidden md:table-cell">ระยะเวลาสัญญา</TableHead>
                <TableHead className="hidden sm:table-cell text-right">พนักงาน (หลัก/สำรอง)</TableHead>
                <TableHead>สถานะ</TableHead>
                {canOpen && <TableHead className="w-24" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {customers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={canOpen ? 7 : 6} className="py-10 text-center text-muted-foreground">
                    {filterQuery ? "ไม่พบหน่วยงานลูกค้าตามเงื่อนไขที่เลือก" : "ยังไม่มีข้อมูลหน่วยงานลูกค้า"}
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
                        <TableCell colSpan={canOpen ? 7 : 6} className="bg-muted/50 font-semibold">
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
                      <TableCell className="font-medium">{customerCode(c)}</TableCell>
                      <TableCell>
                        {canOpen ? (
                          <Link href={`/customers/${c.id}`} className="font-medium text-primary hover:underline">
                            {c.name}
                          </Link>
                        ) : (
                          <div className="font-medium">{c.name}</div>
                        )}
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
                          <Badge variant={c.status && CLOSED_CONTRACT_STATUSES.includes(c.status) ? "destructive" : "secondary"}>
                            {c.status ?? "อยู่ในสัญญา"}
                          </Badge>
                          {c.marketingId === null && <Badge variant="outline">ข้อมูลเดิมใน HR</Badge>}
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
                      {canOpen && (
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
                          {canEdit && (c.marketingId === null || c.status === CUSTOMER_CANCELLED_STATUS) && (
                            <DeleteButton
                              action={deleteCustomer.bind(null, c.id)}
                              title="ลบหน่วยงานลูกค้า"
                              subject={` “${c.name}” พร้อมรายชื่อพนักงาน ผู้ติดต่อ รถ และไฟล์แนบทั้งหมด`}
                              ariaLabel={`ลบ ${c.name}`}
                            />
                          )}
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
              searchParams={filterParams}
            />
          </div>
        </CardContent>
      </Card>
    </>
  )
}