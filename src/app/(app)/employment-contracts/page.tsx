import { FileBadge, Pencil, Plus, Printer, Search } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { DeleteButton } from "@/components/delete-button"
import { PageHeader } from "@/components/page-header"
import { PAGE_SIZE, Pagination, parsePage } from "@/components/pagination"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Prisma } from "@/generated/prisma/client"
import { formatThaiDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { canEditMenu } from "@/lib/permissions"
import { requireMenuPage } from "@/lib/session"
import { parseId } from "@/lib/validators"
import { deleteEmploymentContract } from "./actions"
import { employmentContractPrintHref } from "./data"
import { EMPLOYMENT_CONTRACT_EDITORS } from "./permissions"

export const metadata: Metadata = { title: "สัญญาจ้างงาน" }

/**
 * หน้ารายการสัญญาจ้างงาน (#8)
 * - ค้นหาด้วยเลขที่ ชื่อลูกจ้าง หน่วยงาน หรือตำแหน่ง (?q=) แบ่งหน้าละ 20 (?page=)
 * - admin/hr เพิ่ม/แก้/ลบ/พิมพ์ได้ viewer ดูรายการอย่างเดียว
 */
export default async function EmploymentContractsPage({ searchParams }: PageProps<"/employment-contracts">) {
  const user = await requireMenuPage("/employment-contracts")
  const canEdit = canEditMenu(user, EMPLOYMENT_CONTRACT_EDITORS, "/employment-contracts")
  const { q, page: pageParam } = await searchParams
  const query = typeof q === "string" ? q.trim() : ""
  const numericId = parseId(query)

  const where: Prisma.EmploymentContractWhereInput | undefined = query
    ? {
        OR: [
          ...(numericId ? [{ id: numericId }] : []),
          { interview: { documentCheck: { applicant: { fullNameTh: { contains: query, mode: "insensitive" } } } } },
          { interview: { customer: { name: { contains: query, mode: "insensitive" } } } },
          { interview: { position: { contains: query, mode: "insensitive" } } },
        ],
      }
    : undefined

  const total = await db.employmentContract.count({ where })
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(parsePage(pageParam), totalPages)

  const records = await db.employmentContract.findMany({
    where,
    orderBy: [{ contractDate: { sort: "desc", nulls: "last" } }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      contractDate: true,
      interview: {
        select: {
          position: true,
          startDate: true,
          customer: { select: { name: true } },
          documentCheck: { select: { applicantId: true, applicant: { select: { fullNameTh: true } } } },
        },
      },
    },
  })

  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  return (
    <>
      <PageHeader
        icon={FileBadge}
        title="สัญญาจ้างงาน"
        description="บันทึกวันที่ทำสัญญาจ้างของผู้ที่ผ่านการสัมภาษณ์ แล้วพิมพ์สัญญา"
        actions={
          canEdit && (
            <Link href="/employment-contracts/new" className={buttonVariants()}>
              <Plus />
              ทำสัญญาใหม่
            </Link>
          )
        }
      />

      <Card>
        <CardContent className="space-y-4">
          <form className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              name="q"
              defaultValue={query}
              placeholder="ค้นหาเลขที่ ชื่อลูกจ้าง หน่วยงาน หรือตำแหน่ง แล้วกด Enter"
              className="pl-8"
              aria-label="ค้นหาสัญญาจ้าง"
            />
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">เลขที่</TableHead>
                <TableHead className="hidden md:table-cell">วันที่ทำสัญญา</TableHead>
                <TableHead className="min-w-32">ลูกจ้าง</TableHead>
                <TableHead className="hidden lg:table-cell">หน่วยงาน / ตำแหน่ง</TableHead>
                <TableHead className="hidden xl:table-cell">วันที่เริ่มงาน</TableHead>
                {canEdit && <TableHead className="w-8 sm:w-28" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center whitespace-normal text-muted-foreground">
                    {query ? `ไม่พบสัญญาที่ตรงกับ “${query}”` : "ยังไม่มีสัญญาจ้างงาน"}
                  </TableCell>
                </TableRow>
              )}
              {records.map((r) => {
                const name = r.interview.documentCheck.applicant.fullNameTh
                const workplace = [r.interview.customer?.name, r.interview.position].filter(Boolean).join(" · ")
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.id}</TableCell>
                    <TableCell className="hidden md:table-cell">{formatThaiDate(r.contractDate)}</TableCell>
                    <TableCell className="whitespace-normal">
                      {canEdit ? (
                        <Link href={`/employment-contracts/${r.id}/edit`} className="font-medium hover:text-primary hover:underline">
                          {name}
                        </Link>
                      ) : (
                        <span className="font-medium">{name}</span>
                      )}
                      {/* จอเล็กซ่อนคอลัมน์ จึงแสดงข้อมูลใต้ชื่อแทน */}
                      <div className="text-xs text-muted-foreground">
                        <span className="md:hidden">{formatThaiDate(r.contractDate)}</span>
                        {workplace && <span className="lg:hidden"> · {workplace}</span>}
                      </div>
                    </TableCell>
                    <TableCell className="hidden whitespace-normal lg:table-cell">{workplace || "-"}</TableCell>
                    <TableCell className="hidden xl:table-cell">{formatThaiDate(r.interview.startDate)}</TableCell>
                    {canEdit && (
                      <TableCell>
                        <div className="flex flex-col items-end gap-1 sm:flex-row sm:justify-end">
                          <Link
                            href={employmentContractPrintHref(r.interview.documentCheck.applicantId)}
                            // ห้าม prefetch: หน้าพิมพ์บันทึก audit "export" ตอนเปิด
                            prefetch={false}
                            target="_blank"
                            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                            aria-label={`พิมพ์สัญญาเลขที่ ${r.id}`}
                          >
                            <Printer />
                          </Link>
                          <Link
                            href={`/employment-contracts/${r.id}/edit`}
                            className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                            aria-label={`แก้ไขสัญญาเลขที่ ${r.id}`}
                          >
                            <Pencil />
                          </Link>
                          <DeleteButton
                            action={deleteEmploymentContract.bind(null, r.id)}
                            title="ลบสัญญาจ้างงาน"
                            subject={`สัญญาเลขที่ ${r.id} ของ “${name}”`}
                            ariaLabel={`ลบสัญญาเลขที่ ${r.id}`}
                          />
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
            <Pagination page={page} totalPages={totalPages} basePath="/employment-contracts" searchParams={{ q: query }} />
          </div>
        </CardContent>
      </Card>
    </>
  )
}
