import { Building, Users } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { Prisma } from "@/generated/prisma/client"
import { formatThaiDate, toDateInput } from "@/lib/dates"
import { formatContractDuration } from "./contract-duration"
import { formatAwarded, formatMoney, formatPenalty } from "./customer-report"
import { torFileOrder } from "./tor-schema"
import { displayWorkingHours } from "./working-hours"

/** ข้อมูลทั้งหมดของหน้ารายละเอียดหน่วยงาน */
export const customerDetailInclude = {
  company: { select: { nameTh: true } },
  contacts: { orderBy: { id: "asc" } },
  workers: { orderBy: { id: "asc" } },
  torFiles: { orderBy: torFileOrder },
  vehicles: {
    orderBy: { id: "asc" },
    include: {
      files: { where: { accidentId: null }, orderBy: { id: "asc" } },
      accidents: {
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        include: { files: { orderBy: { id: "asc" } } },
      },
    },
  },
} satisfies Prisma.CustomerInclude

export type CustomerDetailData = Prisma.CustomerGetPayload<{ include: typeof customerDetailInclude }>

type Item = { label: string; value: string | null | undefined; wide?: boolean }

/** หัวข้อกับค่า ช่องที่ไม่ได้กรอกแสดง "-" */
export function DetailList({ items }: { items: Item[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className={item.wide ? "min-w-0 sm:col-span-2 xl:col-span-3" : "min-w-0"}>
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="font-medium break-words whitespace-pre-line">{item.value || "-"}</dd>
        </div>
      ))}
    </dl>
  )
}

const people = (count: number | null) => (count === null ? null : `${count.toLocaleString("th-TH")} คน`)

/** ข้อมูลหน่วยงานและผู้ติดต่อ ดูอย่างเดียว (แก้ไขที่ระบบการตลาด) */
export function CustomerDetail({ customer }: { customer: CustomerDetailData }) {
  const contractValue = formatMoney(customer.contractValue)
  const isRentalJob = customer.jobType?.startsWith("เช่ารถ") ?? false
  return (
    <>
      <Card className="overflow-hidden pt-0 shadow-sm">
        <CardHeader className="bg-primary py-3.5 text-primary-foreground">
          <CardTitle className="flex items-center gap-2 text-base">
            <Building className="size-4 shrink-0" />
            ข้อมูลหน่วยงานและสัญญา
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          <DetailList
            items={[
              { label: "ชื่อหน่วยงาน", value: customer.name },
              { label: "ชื่องาน", value: customer.jobName },
              { label: "ภายใต้บริษัท", value: customer.company?.nameTh },
              { label: "สถานะ", value: customer.status ?? "อยู่ในสัญญา" },
              { label: "ประเภทงาน", value: customer.jobType },
              { label: "ประเภทลูกค้า", value: customer.customerType },
              { label: "ได้งานเมื่อ", value: formatAwarded(customer.awardedYear, customer.awardedMonth) },
              { label: "วันเริ่มงาน", value: formatThaiDate(customer.startDate) },
              { label: "วันสิ้นสุดงาน", value: formatThaiDate(customer.endDate) },
              {
                label: "ระยะเวลา",
                value:
                  customer.startDate && customer.endDate
                    ? formatContractDuration(toDateInput(customer.startDate), toDateInput(customer.endDate))
                    : null,
              },
              { label: "วันเวลาทำงาน", value: displayWorkingHours(customer.workingHours) },
              { label: "พนักงานหลัก", value: people(customer.headcount) },
              { label: "พนักงานสำรอง", value: people(customer.reserveHeadcount) },
              { label: "มูลค่าสัญญา", value: contractValue && `${contractValue} บาท` },
              { label: "ค่าปรับต่อวัน", value: formatPenalty(customer) },
              ...(isRentalJob || customer.vehicles.length > 0
                ? [{ label: "จำนวนรถ", value: `${customer.vehicles.length.toLocaleString("th-TH")} คัน` }]
                : []),
              { label: "โทรศัพท์", value: customer.phone },
              { label: "อีเมล", value: customer.email },
              { label: "ที่อยู่", value: customer.address, wide: true },
              { label: "หมายเหตุ", value: customer.note, wide: true },
            ]}
          />
        </CardContent>
      </Card>

      <Card className="overflow-hidden pt-0 shadow-sm">
        <CardHeader className="bg-primary py-3.5 text-primary-foreground">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="size-4 shrink-0" />
            ผู้ติดต่อ ({customer.contacts.length} คน)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-6">
          {customer.contacts.length === 0 && <p className="text-sm text-muted-foreground">ยังไม่มีผู้ติดต่อ</p>}
          {customer.contacts.map((contact) => (
            <div key={contact.id} className="rounded-lg border p-3 text-sm">
              <p className="font-medium break-words">
                {contact.name}
                {contact.department && <span className="font-normal text-muted-foreground"> · {contact.department}</span>}
              </p>
              <p className="break-words">{[contact.phone, contact.email].filter(Boolean).join(" · ") || "-"}</p>
              {contact.note && <p className="break-words whitespace-pre-line text-muted-foreground">{contact.note}</p>}
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  )
}
