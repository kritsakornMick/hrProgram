import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import type { CsvColumn } from "@/lib/csv"
import { formatThaiDate, parseDateInput, toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { formatContractDuration } from "./contract-duration"
import { formatAwarded } from "./customer-report"
import type { CustomerExportInput } from "./export-schema"

/** รวมวันแรกและวันสุดท้ายของช่วงด้วย (หน่วยงานที่ไม่ได้กรอกวันนั้นไว้จะไม่ติดมา) */
export function customerExportWhere({ dateField, from, to }: CustomerExportInput): Prisma.CustomerWhereInput {
  return { [dateField]: { gte: parseDateInput(from), lte: parseDateInput(to) } }
}

const customerExportInclude = {
  company: { select: { nameTh: true } },
  contacts: { orderBy: { id: "asc" }, select: { name: true, phone: true } },
  vehicles: { orderBy: { id: "asc" }, select: { plateNo: true, plateProvince: true } },
} satisfies Prisma.CustomerInclude

export type CustomerExportRow = Prisma.CustomerGetPayload<{ include: typeof customerExportInclude }>

export function queryCustomerExport(input: CustomerExportInput): Promise<CustomerExportRow[]> {
  return db.customer.findMany({
    where: customerExportWhere(input),
    orderBy: [{ [input.dateField]: "asc" }, { id: "asc" }],
    include: customerExportInclude,
  })
}

/** 1 แถว = 1 หน่วยงาน จำนวนเงินและจำนวนคนไม่ใส่ลูกน้ำหรือหน่วย เพื่อให้รวมยอดใน Excel ได้ */
export const CUSTOMER_EXPORT_COLUMNS: CsvColumn<CustomerExportRow>[] = [
  { header: "รหัส", value: (c) => `CUST${String(c.id).padStart(3, "0")}` },
  { header: "ชื่อหน่วยงาน", value: (c) => c.name },
  { header: "ชื่องาน", value: (c) => c.jobName },
  { header: "ภายใต้บริษัท", value: (c) => c.company?.nameTh },
  { header: "ประเภทงาน", value: (c) => c.jobType },
  { header: "ประเภทลูกค้า", value: (c) => c.customerType },
  { header: "สถานะ", value: (c) => c.status },
  { header: "ได้งานเมื่อ", value: (c) => formatAwarded(c.awardedYear, c.awardedMonth) },
  { header: "วันเริ่มงาน", value: (c) => formatThaiDate(c.startDate) },
  { header: "วันสิ้นสุดงาน", value: (c) => formatThaiDate(c.endDate) },
  {
    header: "ระยะเวลา",
    value: (c) =>
      c.startDate && c.endDate ? formatContractDuration(toDateInput(c.startDate), toDateInput(c.endDate)) : null,
  },
  { header: "วันเวลาทำงาน", value: (c) => c.workingHours },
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
