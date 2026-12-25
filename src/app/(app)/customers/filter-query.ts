import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import {
  CLOSED_CONTRACT_STATUSES,
  CONTRACT_EXPIRY_WINDOW_DAYS,
  getBangkokEndOfDayAfterDays,
  getBangkokStartOfToday,
} from "@/lib/contract-expiry"
import { parseDateInput } from "@/lib/dates"
import type { CustomerFilters } from "./filter-schema"

/** สถานะที่ถือว่าสิ้นสุดแล้ว ("สิ้นสุดสัญญา" คือคำที่ใช้ในข้อมูลเดิม) */
const ENDED_STATUSES = [...CLOSED_CONTRACT_STATUSES, "สิ้นสุดสัญญา"]

/**
 * สิ้นสุดแล้ว = ตั้งสถานะว่าหมดสัญญา หรือเลยวันสิ้นสุดงานแล้วแม้ยังไม่ได้เปลี่ยนสถานะ (วันสุดท้ายยังนับว่าอยู่ในสัญญา)
 * ที่เหลือทั้งหมดคือยังอยู่ในสัญญา รวมถึงหน่วยงานที่ไม่ได้กรอกสถานะหรือวันสิ้นสุดงาน
 */
function contractWhere(contract: "active" | "ended"): Prisma.CustomerWhereInput {
  const today = getBangkokStartOfToday()
  return contract === "ended"
    ? { OR: [{ status: { in: ENDED_STATUSES } }, { endDate: { lt: today } }] }
    : {
        AND: [
          { OR: [{ status: null }, { status: { notIn: ENDED_STATUSES } }] },
          { OR: [{ endDate: null }, { endDate: { gte: today } }] },
        ],
      }
}

/** เงื่อนไขของหน้ารายการและไฟล์ส่งออก (หน่วยงานที่ไม่ได้กรอกวันที่ใช้กรองไว้จะไม่ติดมา) */
export function customerWhere(filters: CustomerFilters): Prisma.CustomerWhereInput {
  const { q, contract, year, month, dateField, from, to, expiring } = filters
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
  if (contract) conditions.push(contractWhere(contract))
  if (year) conditions.push({ awardedYear: Number(year) - 543 })
  if (month) conditions.push({ awardedMonth: Number(month) })
  if (from) conditions.push({ [dateField]: { gte: parseDateInput(from) } })
  if (to) conditions.push({ [dateField]: { lte: parseDateInput(to) } })
  if (expiring) {
    conditions.push({
      endDate: { not: null, lte: getBangkokEndOfDayAfterDays(CONTRACT_EXPIRY_WINDOW_DAYS) },
      OR: [{ status: null }, { status: { notIn: CLOSED_CONTRACT_STATUSES } }],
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
