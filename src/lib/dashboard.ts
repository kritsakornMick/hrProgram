import "server-only"

import { db } from "@/lib/db"

/**
 * สร้างช่วงเวลาตามเขตเวลาไทย (UTC+7)
 * ใช้กับฟิลด์ @db.Date เพื่อไม่ให้วัน/เดือนเพี้ยนเมื่อ server ตั้งเวลาเป็น UTC
 */
function getBangkokDateRange() {
  const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000
  const nowBangkok = new Date(Date.now() + BANGKOK_OFFSET_MS)

  const year = nowBangkok.getUTCFullYear()
  const month = nowBangkok.getUTCMonth()
  const day = nowBangkok.getUTCDate()

  const startOfMonth = new Date(Date.UTC(year, month, 1))
  // วันแรกของเดือนถัดไป (ใช้เป็นขอบบนแบบ lt) Date.UTC ข้ามปีให้เองเมื่อเป็นเดือนธันวาคม
  const startOfNextMonth = new Date(Date.UTC(year, month + 1, 1))
  const startOfToday = new Date(Date.UTC(year, month, day))
  const endOfToday = new Date(Date.UTC(year, month, day, 23, 59, 59, 999))
  const in14Days = new Date(Date.UTC(year, month, day + 14, 23, 59, 59, 999))
  const in30Days = new Date(Date.UTC(year, month, day + 30, 23, 59, 59, 999))

  return {
    startOfMonth,
    startOfNextMonth,
    startOfToday,
    endOfToday,
    in14Days,
    in30Days,
  }
}

/**
 * ตัวเลขสถิติบนหน้าหลัก (ข้อมูลจริงจากฐานข้อมูล)
 *
 * - newApplicants         : ใบสมัครเดือนนี้ (ไม่นับร่าง และไม่นับวันที่ในเดือนถัดไป)
 * - pendingDocumentChecks : แบบตรวจเอกสารที่ยังไม่ครบ
 * - interviewsToday       : สัมภาษณ์วันนี้
 * - probationEndingSoon   : ทดลองงานจะครบใน 14 วัน
 * - contractsEndingSoon   : สัญญาลูกค้าจะหมดใน 30 วัน
 */
export async function getDashboardStats() {
  const {
    startOfMonth,
    startOfNextMonth,
    startOfToday,
    endOfToday,
    in14Days,
    in30Days,
  } = getBangkokDateRange()

  const [
    newApplicants,
    pendingDocumentChecks,
    interviewsToday,
    probationEndingSoon,
    contractsEndingSoon,
  ] = await Promise.all([
    // ใบสมัครเดือนนี้ (ไม่นับร่างที่ยังไม่บันทึกจริง และไม่นับวันที่เกินสิ้นเดือน)
    db.applicant.count({
      where: {
        isDraft: false,
        appliedAt: { gte: startOfMonth, lt: startOfNextMonth },
      },
    }),
    // แบบตรวจเอกสารที่ยังไม่ครบ
    db.documentCheck.count({
      where: {
        isComplete: false,
      },
    }),
    // สัมภาษณ์วันนี้
    db.interview.count({
      where: {
        interviewedAt: {
          gte: startOfToday,
          lte: endOfToday,
        },
      },
    }),
    // ทดลองงานจะครบใน 14 วัน
    db.interview.count({
      where: {
        probationEndDate: {
          gte: startOfToday,
          lte: in14Days,
        },
      },
    }),
    // สัญญาลูกค้าจะหมดใน 30 วัน
    db.customer.count({
      where: {
        endDate: {
          gte: startOfToday,
          lte: in30Days,
        },
      },
    }),
  ])

  return {
    newApplicants,
    pendingDocumentChecks,
    interviewsToday,
    probationEndingSoon,
    contractsEndingSoon,
  }
}

export type DashboardStats = Awaited<ReturnType<typeof getDashboardStats>>