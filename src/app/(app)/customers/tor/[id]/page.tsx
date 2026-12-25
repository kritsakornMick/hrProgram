import { ArrowLeft, FolderOpen } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { buttonVariants } from "@/components/ui/button"
import { db } from "@/lib/db"
import { canEditMenu } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { CUSTOMER_EDITORS } from "../../permissions"
import { TorFiles } from "../../tor-files"
import { torFileOrder, toTorFileItem } from "../../tor-schema"

export const metadata: Metadata = { title: "ไฟล์ TOR ของงาน" }

/** ข้างในโฟลเดอร์ของงาน 1 งาน */
export default async function TorFolderPage({ params }: PageProps<"/customers/tor/[id]">) {
  const user = await requirePageRole(CUSTOMER_EDITORS, "/customers")
  const customerId = Number((await params).id)
  if (!isValidInt4Id(customerId)) notFound()
  const job = await db.customer.findUnique({
    where: { id: customerId },
    select: { name: true, jobName: true, torFiles: { orderBy: torFileOrder } },
  })
  if (!job) notFound()

  return (
    <>
      <PageHeader
        icon={FolderOpen}
        title={job.jobName || job.name}
        description={job.jobName ? job.name : undefined}
        actions={
          <Link href="/customers/tor" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft />
            ที่เก็บไฟล์ TOR
          </Link>
        }
      />
      <TorFiles
        customerId={customerId}
        jobName={null}
        files={job.torFiles.map(toTorFileItem)}
        canEdit={canEditMenu(user, CUSTOMER_EDITORS, "/customers")}
      />
    </>
  )
}
