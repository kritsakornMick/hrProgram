import "server-only"

import {
  CLOSED_CONTRACT_STATUSES,
  CONTRACT_EXPIRY_WINDOW_DAYS,
  getBangkokEndOfDayAfterDays,
  getBangkokStartOfToday,
  getContractExpiryAlert,
} from "@/lib/contract-expiry"
import { db } from "@/lib/db"

/**
 * สร้างช่วงเวลาตามเขตเวลาไทย (UTC+7)
 * ใช้กับฟิลด์ @db.Date เพื่อไม่ให้วัน/เดือนเพี้ยนเมื่อ server ตั้งเวลาเป็น UTC
 */
function getBangkokDateRange() {
  const startOfToday = getBangkokStartOfToday()
  const year = startOfToday.getUTCFullYear()
  const month = startOfToday.getUTCMonth()
  const day = startOfToday.getUTCDate()

  const startOfMonth = new Date(Date.UTC(year, month, 1))
  const startOfNextMonth = new Date(Date.UTC(year, month + 1, 1))
  const endOfToday = new Date(Date.UTC(year, month, day, 23, 59, 59, 999))
  const in14Days = getBangkokEndOfDayAfterDays(14)
  const in45Days = getBangkokEndOfDayAfterDays(CONTRACT_EXPIRY_WINDOW_DAYS)

  return {
    startOfMonth,
    startOfNextMonth,
    startOfToday,
    endOfToday,
    in14Days,
    in45Days,
  }
}

/**
 * ตัวเลขสถิติบนหน้าหลัก (ข้อมูลจริงจากฐานข้อมูล)
 *
 * - newApplicants         : ใบสมัครเดือนนี้ (ไม่นับร่าง และไม่นับวันที่ในเดือนถัดไป)
 * - pendingDocumentChecks : แบบตรวจเอกสารที่ยังไม่ครบ
 * - interviewsToday       : สัมภาษณ์วันนี้
 * - probationEndingSoon   : ทดลองงานจะครบใน 14 วัน
 * - contractsEndingSoon   : สัญญาลูกค้าจะหมดใน 45 วัน (รวมเลยกำหนดที่สถานะยังอยู่ในสัญญา)
 * - expiringContracts     : รายชื่อหน่วยงานลูกค้าที่ใกล้หมด/เลยกำหนด
 */
export async function getDashboardStats() {
  const {
    startOfMonth,
    startOfNextMonth,
    startOfToday,
    endOfToday,
    in14Days,
    in45Days,
  } = getBangkokDateRange()

  const expiringWhere = {
    endDate: {
      not: null,
      lte: in45Days,
    },
    OR: [{ status: null }, { status: { notIn: CLOSED_CONTRACT_STATUSES } }],
  }

  const [
    newApplicants,
    pendingDocumentChecks,
    interviewsToday,
    probationEndingSoon,
    contractsEndingSoon,
    expiringContractRows,
  ] = await Promise.all([
    db.applicant.count({
      where: {
        isDraft: false,
        appliedAt: { gte: startOfMonth, lt: startOfNextMonth },
      },
    }),
    db.documentCheck.count({
      where: {
        isComplete: false,
      },
    }),
    db.interview.count({
      where: {
        interviewedAt: {
          gte: startOfToday,
          lte: endOfToday,
        },
      },
    }),
    db.interview.count({
      where: {
        probationEndDate: {
          gte: startOfToday,
          lte: in14Days,
        },
      },
    }),
    db.customer.count({ where: expiringWhere }),
    db.customer.findMany({
      where: expiringWhere,
      orderBy: [{ endDate: "asc" }, { id: "asc" }],
      take: 5,
      select: {
        id: true,
        name: true,
        status: true,
        endDate: true,
      },
    }),
  ])

  const expiringContracts = expiringContractRows.flatMap((c) => {
    const alert = getContractExpiryAlert(c.endDate, c.status, startOfToday)
    if (!alert || !c.endDate) return []
    return [
      {
        id: c.id,
        name: c.name,
        endDate: c.endDate,
        alert,
      },
    ]
  })

  return {
    newApplicants,
    pendingDocumentChecks,
    interviewsToday,
    probationEndingSoon,
    contractsEndingSoon,
    expiringContracts,
  }
}

export type DashboardStats = Awaited<ReturnType<typeof getDashboardStats>>