import { ArrowLeft, FileText } from "lucide-react"
import Link from "next/link"
import { PageHeader } from "@/components/page-header"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { buttonVariants } from "@/components/ui/button"

/**
 * หัวหน้าดู/เพิ่ม/แก้ไขใบสมัคร: breadcrumb + ชื่อหน้า + ปุ่มกลับ
 * backHref = ปุ่มกลับไปที่ไหน (หน้าแก้ไขกลับไปหน้าดูใบสมัคร), actions = ปุ่มเพิ่มเติมก่อนปุ่มกลับ
 */
export function ApplicantFormHeader({
  crumb,
  title,
  description,
  backHref = "/applicants",
  actions,
}: {
  crumb: string
  title: string
  description?: string
  backHref?: string
  actions?: React.ReactNode
}) {
  return (
    <>
      <Breadcrumb className="mb-3">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href="/" />}>หน้าแรก</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href="/applicants" />}>ใบสมัครงาน</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{crumb}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <PageHeader
        icon={FileText}
        title={title}
        description={description}
        actions={
          // flex-wrap: จอมือถือมีหลายปุ่ม ให้ขึ้นบรรทัดใหม่แทนการล้นจอ
          <div className="flex flex-wrap gap-2">
            {actions}
            <Link href={backHref} className={buttonVariants({ variant: "outline" })}>
              <ArrowLeft />
              กลับ
            </Link>
          </div>
        }
      />
    </>
  )
}
