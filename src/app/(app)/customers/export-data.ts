import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { getContractExpiryAlert } from "@/lib/contract-expiry"
import type { CsvColumn } from "@/lib/csv"
import { formatThaiDate, toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { formatContractDuration } from "./contract-duration"
import { customerCode } from "./customer-code"
import { formatAwarded } from "./customer-report"
import { customerOrderBy, customerWhere } from "./filter-query"
import type { CustomerFilters } from "./filter-schema"
import { displayWorkingHours } from "./working-hours"

const customerExportInclude = {
  company: { select: { nameTh: true } },
  contacts: { orderBy: { id: "asc" }, select: { name: true, phone: true } },
  vehicles: { orderBy: { id: "asc" }, select: { plateNo: true, plateProvince: true } },
} satisfies Prisma.CustomerInclude

export type CustomerExportRow = Prisma.CustomerGetPayload<{ include: typeof customerExportInclude }>

/** ใช้เงื่อนไขและลำดับเดียวกับหน้ารายการ แต่ได้ครบทุกหน้า */
export function queryCustomerExport(filters: CustomerFilters): Promise<CustomerExportRow[]> {
  return db.customer.findMany({
    where: customerWhere(filters),
    orderBy: customerOrderBy(filters),
    include: customerExportInclude,
  })
}

/** ตรงกับป้ายในหน้ารายการ: ไม่ได้กรอก = อยู่ในสัญญา และบอกเมื่อเลยวันสิ้นสุดงานแต่ยังไม่ได้เปลี่ยนสถานะ */
function formatStatus({ status, endDate }: CustomerExportRow) {
  const label = status ?? "อยู่ในสัญญา"
  const alert = getContractExpiryAlert(endDate, status)
  return alert?.kind === "overdue" ? `${label} (${alert.label})` : label
}

/** 1 แถว = 1 หน่วยงาน จำนวนเงินและจำนวนคนไม่ใส่ลูกน้ำหรือหน่วย เพื่อให้รวมยอดใน Excel ได้ */
export const CUSTOMER_EXPORT_COLUMNS: CsvColumn<CustomerExportRow>[] = [
  { header: "รหัส", value: (c) => customerCode(c) },
  { header: "ชื่อหน่วยงาน", value: (c) => c.name },
  { header: "ชื่องาน", value: (c) => c.jobName },
  { header: "ภายใต้บริษัท", value: (c) => c.company?.nameTh },
  { header: "ประเภทงาน", value: (c) => c.jobType },
  { header: "ประเภทลูกค้า", value: (c) => c.customerType },
  { header: "สถานะ", value: formatStatus },
  { header: "ได้งานเมื่อ", value: (c) => formatAwarded(c.awardedYear, c.awardedMonth) },
  { header: "วันเริ่มงาน", value: (c) => formatThaiDate(c.startDate) },
  { header: "วันสิ้นสุดงาน", value: (c) => formatThaiDate(c.endDate) },
  {
    header: "ระยะเวลา",
    value: (c) =>
      c.startDate && c.endDate ? formatContractDuration(toDateInput(c.startDate), toDateInput(c.endDate)) : null,
  },
  { header: "วันเวลาทำงาน", value: (c) => displayWorkingHours(c.workingHours) },
  { header: "มูลค่าสัญญา (บาท)", value: (c) => c.contractValue?.toFixed(2) },
  { header: "ค่าปรับต่อวัน (บาท)", value: (c) => c.dailyPenalty?.toFixed(2) },
  { header: "ค่าปรับต่อวัน (%)", value: (c) => c.dailyPenaltyPercent?.toString() },
  { header: "พนักงานหลัก (คน)", value: (c) => c.headcount?.toString() },
  { header: "พนักงานสำรอง (คน)", value: (c) => c.reserveHeadcount?.toString() },
  { header: "โทรศัพท์", value: (c) => c.phone, keepAsText: true },
  { header: "อีเมล", value: (c) => c.email },
  { header: "ที่อยู่", value: (c) => c.address },
  {
    header: "ผู้ติดต่อ",
    value: (c) => c.contacts.map(({ name, phone }) => (phone ? `${name} (${phone})` : name)).join(", "),
  },
  { header: "จำนวนรถ (คัน)", value: (c) => String(c.vehicles.length) },
  {
    header: "ทะเบียนรถ",
    value: (c) => c.vehicles.map((v) => [v.plateNo, v.plateProvince].filter(Boolean).join(" ")).join(", "),
  },
  { header: "หมายเหตุ", value: (c) => c.note },
]
