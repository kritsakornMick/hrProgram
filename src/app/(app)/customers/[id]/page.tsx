import { Building, FileText } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { buttonVariants } from "@/components/ui/button"
import { CUSTOMER_CANCELLED_STATUS } from "@/lib/contract-expiry"
import { toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { canEditMenu } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { customerCode } from "../customer-code"
import { CustomerDetail, customerDetailInclude } from "../customer-detail"
import { CustomerVehicles } from "../customer-vehicles"
import { CustomerWorkers } from "../customer-workers"
import { findCustomerInterviewOptions } from "../options"
import { CUSTOMER_EDITORS } from "../permissions"
import { TorFiles } from "../tor-files"
import { toTorFileItem } from "../tor-schema"

export const metadata: Metadata = { title: "รายละเอียดหน่วยงานลูกค้า" }

/** ข้อมูลหน่วยงานดูอย่างเดียว (มาจากระบบการตลาด) มีแค่รายชื่อพนักงานและอุปกรณ์ที่ HR กรอกเอง */
export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  const user = await requirePageRole(CUSTOMER_EDITORS, "/customers")
  const customerId = Number((await params).id)
  if (!isValidInt4Id(customerId)) notFound()

  const canEdit = canEditMenu(user, CUSTOMER_EDITORS, "/customers")
  const [customer, interviewOptions] = await Promise.all([
    db.customer.findUnique({ where: { id: customerId }, include: customerDetailInclude }),
    canEdit ? findCustomerInterviewOptions({ customerId }) : [],
  ])
  if (!customer) notFound()

  return (
    <>
      <PageHeader
        icon={Building}
        title={customer.name}
        description={`รหัส ${customerCode(customer)} · ${sourceText(customer)}`}
        actions={
          <Link
            href={`/customers/${customer.id}/print`}
            target="_blank"
            prefetch={false}
            className={buttonVariants({ variant: "outline" })}
          >
            <FileText />
            ออกรายงาน
          </Link>
        }
      />
      <div className="space-y-6">
        <CustomerDetail customer={customer} />
        <CustomerWorkers
          // บันทึกแล้วได้ฟอร์มใหม่จากข้อมูลล่าสุดในฐานข้อมูล (แถวที่เพิ่มมี id แล้ว)
          key={customer.workers.map((worker) => `${worker.id}-${worker.updatedAt.getTime()}`).join()}
          customerId={customer.id}
          headcount={customer.headcount}
          interviewOptions={interviewOptions}
          canEdit={canEdit}
          defaultValues={{
            workers: customer.workers.map((worker) => ({
              id: worker.id,
              updatedAt: worker.updatedAt.toISOString(),
              interviewId: worker.interviewId ? String(worker.interviewId) : "",
              name: worker.name,
              position: worker.position ?? "",
              startDate: toDateInput(worker.startDate),
              endDate: toDateInput(worker.endDate),
              equipment: worker.equipment ?? "",
              note: worker.note ?? "",
            })),
          }}
        />
        {customer.vehicles.length > 0 && <CustomerVehicles vehicles={customer.vehicles} />}
        <TorFiles files={customer.torFiles.map(toTorFileItem)} />
      </div>
    </>
  )
}

function sourceText({ marketingId, status }: { marketingId: number | null; status: string | null }) {
  if (marketingId === null) return "ข้อมูลเดิมที่กรอกใน HR ไม่ได้เชื่อมกับระบบการตลาด"
  if (status === CUSTOMER_CANCELLED_STATUS) return "ระบบการตลาดลบหน่วยงานนี้แล้ว เก็บไว้เพราะมีข้อมูลของ HR ผูกอยู่"
  return "แก้ไขข้อมูลหน่วยงานได้ที่ระบบการตลาด"
}
