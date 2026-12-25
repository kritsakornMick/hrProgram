import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { CustomerReport, customerReportInclude } from "@/app/(app)/customers/customer-report"
import { CUSTOMER_EDITORS } from "@/app/(app)/customers/permissions"
import { A4Frame } from "@/components/document/a4-sheet"
import { PrintToolbar } from "@/components/document/print-toolbar"
import { audit } from "@/lib/audit"
import { todayDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"

export const metadata: Metadata = { title: "รายงานหน่วยงานลูกค้า" }

/**
 * รายงานข้อมูลหน่วยงานลูกค้า 1 แห่ง: ดูตัวอย่างบนจอก่อน แล้วกดพิมพ์
 * ใช้ข้อมูลที่บันทึกแล้วเท่านั้น และบันทึก audit "export" ทุกครั้งที่เปิด (มีชื่อและเบอร์ผู้ติดต่อ/คนขับ = PDPA)
 */
export default async function PrintCustomerPage({ params }: PageProps<"/customers/[id]/print">) {
  const user = await requirePageRole(CUSTOMER_EDITORS, "/customers")
  const { id } = await params
  const customerId = Number(id)
  if (!isValidInt4Id(customerId)) notFound()

  const customer = await db.customer.findUnique({ where: { id: customerId }, include: customerReportInclude })
  if (!customer) notFound()

  await audit(user, "export", "customer", customer.id, { document: "customer_report" })

  return (
    <>
      <PrintToolbar title={`รายงานหน่วยงานลูกค้า ${customer.name}`} />
      {/* กว้าง 210 มม. (ขนาดจริง) จอแคบย่อให้พอดี ตอนพิมพ์เป็นขนาดจริงเสมอ */}
      <A4Frame className="mx-auto w-[210mm] max-w-[calc(100vw-2rem)] print:w-auto print:max-w-none">
        <CustomerReport customer={customer} printedAt={todayDate()} />
      </A4Frame>
    </>
  )
}
