import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { CONTRACT_EXPIRY_WINDOW_DAYS, getBangkokEndOfDayAfterDays } from "@/lib/contract-expiry"
import { parseDateInput } from "@/lib/dates"
import type { CustomerFilters } from "./filter-schema"

/** เงื่อนไขของหน้ารายการและไฟล์ส่งออก (หน่วยงานที่ไม่ได้กรอกวันที่ใช้กรองไว้จะไม่ติดมา) */
export function customerWhere(filters: CustomerFilters): Prisma.CustomerWhereInput {
  const { q, year, month, dateField, from, to, expiring } = filters
  const conditions: Prisma.CustomerWhereInput[] = []
  if (q) {
    conditions.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { jobName: { contains: q, mode: "insensitive" } },
        { company: { nameTh: { contains: q, mode: "insensitive" } } },
      ],
    })
  }
  if (year) conditions.push({ awardedYear: Number(year) - 543 })
  if (month) conditions.push({ awardedMonth: Number(month) })
  if (from) conditions.push({ [dateField]: { gte: parseDateInput(from) } })
  if (to) conditions.push({ [dateField]: { lte: parseDateInput(to) } })
  if (expiring) {
    conditions.push({
      endDate: { not: null, lte: getBangkokEndOfDayAfterDays(CONTRACT_EXPIRY_WINDOW_DAYS) },
      OR: [{ status: null }, { status: { not: "หมดสัญญา" } }],
    })
  }
  return { AND: conditions }
}

/** กรองสัญญาใกล้หมด: เรียงตามวันหมดสัญญา / ปกติ: ปีและเดือนที่ได้งานล่าสุดก่อน ไม่ระบุปีอยู่ท้าย */
export function customerOrderBy(filters: CustomerFilters): Prisma.CustomerOrderByWithRelationInput[] {
  return filters.expiring
    ? [{ endDate: "asc" }, { id: "asc" }]
    : [
        { awardedYear: { sort: "desc", nulls: "last" } },
        { awardedMonth: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ]
}
