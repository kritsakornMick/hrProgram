import { Eye, FileText, Pencil, Plus, Search } from "lucide-react"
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
import { formatThaiDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { maskNationalId } from "@/lib/pdpa"
import { canEditMenu } from "@/lib/permissions"
import { requireMenuPage } from "@/lib/session"
import { cn } from "@/lib/utils"
import { deleteApplicant } from "./actions"
import {
  applicantListHref,
  applicantListOrderBy,
  applicantListWhere,
  parseApplicantListStatus,
} from "./list-filter"
import { APPLICANT_EDITORS } from "./permissions"
import { applicantStatusInclude, getApplicantStatus, type ApplicantStatusTone } from "./status"

export const metadata: Metadata = { title: "ใบสมัครงาน" }

const STATUS_STYLES: Record<ApplicantStatusTone, string> = {
  draft: "border border-dashed border-muted-foreground/40 bg-card text-muted-foreground",
  pending: "bg-muted text-muted-foreground",
  warning: "bg-tint-orange text-brand-orange-dark",
  info: "bg-tint-blue text-foreground",
  success: "bg-tint-green text-brand-green-dark",
  danger: "bg-destructive/10 text-destructive",
}

/**
 * หน้ารายการใบสมัครงาน (#4)
 * - ค้นหาด้วยชื่อ เลขบัตร หรือเบอร์มือถือ (?q=) แบ่งหน้าละ 20 รายการ (?page=)
 * - เลขบัตรในตารางซ่อนเหลือ 3 ตัวท้าย (PDPA)
 * - แท็บ "ส่งแล้ว" (ค่าเริ่มต้น) และ "ร่าง" (?status=draft) ร่างเห็นได้เฉพาะ admin/hr
 * - admin/hr เพิ่ม/แก้/ลบได้ viewer ดูรายการที่ส่งแล้วอย่างเดียว
 */
export default async function ApplicantsPage({ searchParams }: PageProps<"/applicants">) {
  const user = await requireMenuPage("/applicants")
  const canEdit = canEditMenu(user, APPLICANT_EDITORS, "/applicants")
  const { q, page: pageParam, status: statusParam } = await searchParams
  const query = typeof q === "string" ? q.trim() : ""
  const status = parseApplicantListStatus(statusParam, canEdit)
  const isDraftTab = status === "draft"
  const where = applicantListWhere(status, query)

  const [total, draftCount] = await Promise.all([
    db.applicant.count({ where }),
    canEdit ? db.applicant.count({ where: { isDraft: true } }) : Promise.resolve(0),
  ])
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(parsePage(pageParam), totalPages)

  const applicants = await db.applicant.findMany({
    where,
    orderBy: applicantListOrderBy(status),
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      appliedAt: true,
      fullNameTh: true,
      nationalId: true,
      position: true,
      mobilePhone: true,
      isDraft: true,
      ...applicantStatusInclude,
    },
  })

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  return (
    <>
      <PageHeader
        icon={FileText}
        title="ใบสมัครงาน"
        description="รายการใบสมัครที่ผู้สมัครส่งเข้ามา"
        actions={
          canEdit && (
            <Link href="/applicants/new" className={buttonVariants()}>
              <Plus />
              เพิ่มใบสมัครงาน
            </Link>
          )
        }
      />

      <Card>
        <CardContent className="space-y-4">
          {canEdit && (
            <nav aria-label="ประเภทใบสมัคร" className="flex flex-wrap gap-2">
              <Link
                href={applicantListHref("submitted", query)}
                aria-current={isDraftTab ? undefined : "page"}
                className={buttonVariants({ variant: isDraftTab ? "outline" : "default", size: "sm" })}
              >
                ส่งแล้ว
              </Link>
              <Link
                href={applicantListHref("draft", query)}
                aria-current={isDraftTab ? "page" : undefined}
                className={buttonVariants({ variant: isDraftTab ? "default" : "outline", size: "sm" })}
              >
                ร่าง ({draftCount.toLocaleString("th-TH")})
              </Link>
            </nav>
          )}

          <form className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            {isDraftTab && <input type="hidden" name="status" value="draft" />}
            <Input
              name="q"
              defaultValue={query}
              placeholder="ค้นหาชื่อ เลขบัตร หรือเบอร์มือถือ แล้วกด Enter"
              className="pl-8"
              aria-label="ค้นหาผู้สมัคร"
            />
          </form>

          {isDraftTab && (
            <p className="text-sm text-muted-foreground">
              ใบสมัครที่บันทึกร่างไว้และยังไม่ได้ส่ง เปิดเพื่อกรอกต่อแล้วกดส่ง หรือลบทิ้งถ้าไม่ใช้แล้ว
            </p>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">เลขที่</TableHead>
                <TableHead className="hidden lg:table-cell">วันที่สมัคร</TableHead>
                <TableHead className="min-w-32 sm:min-w-44">ชื่อ-สกุล</TableHead>
                <TableHead className="hidden xl:table-cell">ตำแหน่ง</TableHead>
                <TableHead className="hidden lg:table-cell">มือถือ</TableHead>
                <TableHead>สถานะ</TableHead>
                {canEdit && <TableHead className="w-8 sm:w-20" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {applicants.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center whitespace-normal text-muted-foreground">
                    {query
                      ? `ไม่พบผู้สมัครที่ตรงกับ “${query}”`
                      : isDraftTab
                        ? "ไม่มีใบสมัครที่บันทึกร่างไว้"
                        : "ยังไม่มีใบสมัครงาน"}
                  </TableCell>
                </TableRow>
              )}
              {applicants.map((a) => {
                const status = getApplicantStatus(a)
                return (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">{a.id}</TableCell>
                    <TableCell className="hidden lg:table-cell">{formatThaiDate(a.appliedAt)}</TableCell>
                    <TableCell className="whitespace-normal">
                      {canEdit ? (
                        <Link href={`/applicants/${a.id}`} className="font-medium hover:text-primary hover:underline">
                          {a.fullNameTh}
                        </Link>
                      ) : (
                        <span className="font-medium">{a.fullNameTh}</span>
                      )}
                      <div className="text-xs text-muted-foreground">
                        <span className="font-mono whitespace-nowrap">{maskNationalId(a.nationalId)}</span>
                        <span className="lg:hidden"> · {formatThaiDate(a.appliedAt)}</span>
                        {a.position && <span className="xl:hidden"> · {a.position}</span>}
                        {a.mobilePhone && <span className="lg:hidden"> · {a.mobilePhone}</span>}
                      </div>
                    </TableCell>
                    <TableCell className="hidden xl:table-cell">{a.position ?? "-"}</TableCell>
                    <TableCell className="hidden lg:table-cell">{a.mobilePhone ?? "-"}</TableCell>
                    <TableCell>
                      <Badge className={cn("h-auto whitespace-normal text-left", STATUS_STYLES[status.tone])}>{status.label}</Badge>
                    </TableCell>
                    {canEdit && (
                      <TableCell>
                        <div className="flex flex-col items-end gap-1 sm:flex-row sm:justify-end">
                        <Link
                          href={`/applicants/${a.id}`}
                          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                          aria-label={`ดูใบสมัคร ${a.fullNameTh}`}
                          title="ดูใบสมัคร"
                        >
                          <Eye />
                        </Link>
                        <Link
                          href={`/applicants/${a.id}/edit`}
                          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                          aria-label={`แก้ไข ${a.fullNameTh}`}
                        >
                          <Pencil />
                        </Link>
                        <DeleteButton action={deleteApplicant.bind(null, a.id)} title="ลบใบสมัครงาน" subject={`ใบสมัครเลขที่ ${a.id} “${a.fullNameTh}”`} ariaLabel={`ลบ ${a.fullNameTh}`} />
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {total > 0
                ? `แสดง ${from.toLocaleString("th-TH")}–${to.toLocaleString("th-TH")} จากทั้งหมด ${total.toLocaleString("th-TH")} รายการ`
                : "ทั้งหมด 0 รายการ"}
            </p>
            <Pagination
              page={page}
              totalPages={totalPages}
              basePath="/applicants"
              searchParams={{ q: query, status: isDraftTab ? "draft" : undefined }}
            />
          </div>
        </CardContent>
      </Card>
    </>
  )
}