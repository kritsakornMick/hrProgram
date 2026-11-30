import { ArrowLeft, FileSignature } from "lucide-react"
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

/** หัวหน้าเพิ่ม/แก้ไขหนังสือส่งตัวเข้าปฏิบัติงาน: breadcrumb + ชื่อหน้า + ปุ่มกลับ */
export function AssignmentFormHeader({ crumb, title, description }: { crumb: string; title: string; description?: string }) {
  return (
    <>
      <Breadcrumb className="mb-3">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href="/" />}>หน้าแรก</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href="/assignment-letters" />}>หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{crumb}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <PageHeader
        icon={FileSignature}
        title={title}
        description={description}
        actions={
          <Link href="/assignment-letters" className={buttonVariants({ variant: "outline" })}>
            <ArrowLeft />
            กลับ
          </Link>
        }
      />
    </>
  )
}
