import { ArrowLeft, Folder, FolderOpen, Search } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { PageHeader } from "@/components/page-header"
import { PAGE_SIZE, Pagination, parsePage } from "@/components/pagination"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import type { Prisma } from "@/generated/prisma/client"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { formatBytes } from "@/lib/upload-rules"
import { CUSTOMER_EDITORS } from "../permissions"

export const metadata: Metadata = { title: "ที่เก็บไฟล์ TOR" }

/** ที่เก็บไฟล์ TOR: 1 งาน = 1 โฟลเดอร์ ชื่อโฟลเดอร์คือชื่องาน งานที่มีไฟล์อยู่ก่อน */
export default async function TorFoldersPage({ searchParams }: PageProps<"/customers/tor">) {
  await requirePageRole(CUSTOMER_EDITORS, "/customers")
  const { q, page: pageParam } = await searchParams
  const query = typeof q === "string" ? q.trim() : ""
  const contains = { contains: query, mode: "insensitive" } as const
  const where: Prisma.CustomerWhereInput | undefined = query
    ? { OR: [{ jobName: contains }, { name: contains }, { torFiles: { some: { originalName: contains } } }] }
    : undefined

  const total = await db.customer.count({ where })
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.min(parsePage(pageParam), totalPages)
  const jobs = await db.customer.findMany({
    where,
    orderBy: [{ torFiles: { _count: "desc" } }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: { id: true, name: true, jobName: true, torFiles: { select: { sizeBytes: true } } },
  })

  return (
    <>
      <PageHeader
        icon={FolderOpen}
        title="ที่เก็บไฟล์ TOR"
        description="แยกโฟลเดอร์ตามชื่องาน"
        actions={
          <Link href="/customers" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft />
            หน่วยงานลูกค้า
          </Link>
        }
      />
      <Card>
        <CardContent className="space-y-4">
          <form className="flex gap-2" role="search">
            <Input name="q" defaultValue={query} placeholder="ค้นหาชื่องาน หน่วยงาน หรือชื่อไฟล์" aria-label="ค้นหาไฟล์ TOR" />
            <Button type="submit" variant="outline">
              <Search />
              ค้นหา
            </Button>
          </form>
          {jobs.length === 0 && (
            <p className="py-10 text-center text-muted-foreground">
              {query ? `ไม่พบงานที่ตรงกับ “${query}”` : "ยังไม่มีข้อมูลหน่วยงานลูกค้า"}
            </p>
          )}
          <ul className="grid gap-3 md:grid-cols-2">
            {jobs.map((job) => {
              const totalBytes = job.torFiles.reduce((sum, file) => sum + file.sizeBytes, 0)
              return (
                <li key={job.id}>
                  <Link
                    href={`/customers/tor/${job.id}`}
                    className="flex h-full min-w-0 items-start gap-3 rounded-lg border p-4 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Folder
                      className={job.torFiles.length > 0 ? "size-8 shrink-0 text-brand-orange" : "size-8 shrink-0 text-muted-foreground"}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium break-words">{job.jobName || job.name}</span>
                      {job.jobName && <span className="block text-sm break-words text-muted-foreground">{job.name}</span>}
                      <span className="block text-xs text-muted-foreground">
                        {job.torFiles.length > 0 ? `${job.torFiles.length} ไฟล์ · ${formatBytes(totalBytes)}` : "ยังไม่มีไฟล์"}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          <Pagination page={page} totalPages={totalPages} basePath="/customers/tor" searchParams={{ q: query }} />
        </CardContent>
      </Card>
    </>
  )
}
