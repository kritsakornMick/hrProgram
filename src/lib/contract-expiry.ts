export const CONTRACT_EXPIRY_WINDOW_DAYS = 45

/** การตลาดลบหน่วยงานที่ HR ใช้ไปแล้ว ระบบตั้งสถานะนี้แทนการลบ (การตลาดเลือกสถานะนี้เองไม่ได้) */
export const CUSTOMER_CANCELLED_STATUS = "ยกเลิก"
/** สถานะที่ไม่ต้องเตือนวันหมดสัญญาแล้ว */
export const CLOSED_CONTRACT_STATUSES = ["หมดสัญญา", CUSTOMER_CANCELLED_STATUS]

const MS_PER_DAY = 24 * 60 * 60 * 1000
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000

/**
 * แปลงเวลาปัจจุบันเป็น Date ที่ตรงกับ 00:00:00 UTC ของวันที่ตามเขตเวลาไทย (UTC+7)
 * ใช้เทียบกับฟิลด์ @db.Date เพื่อไม่ให้เพี้ยนเวลา server รันบน UTC
 */
export function getBangkokStartOfToday(now: Date = new Date()): Date {
  const nowBangkok = new Date(now.getTime() + BANGKOK_OFFSET_MS)
  return new Date(
    Date.UTC(
      nowBangkok.getUTCFullYear(),
      nowBangkok.getUTCMonth(),
      nowBangkok.getUTCDate(),
    ),
  )
}

export function getBangkokEndOfDayAfterDays(days: number, now: Date = new Date()): Date {
  const startOfToday = getBangkokStartOfToday(now)
  return new Date(
    Date.UTC(
      startOfToday.getUTCFullYear(),
      startOfToday.getUTCMonth(),
      startOfToday.getUTCDate() + days,
      23,
      59,
      59,
      999,
    ),
  )
}

export type ContractExpiryAlert =
  | { kind: "overdue"; daysLeft: number; label: "เลยกำหนด" }
  | { kind: "expiring"; daysLeft: number; label: string }
  | null

/**
 * คำนวณสถานะแจ้งเตือนวันหมดสัญญาหน่วยงานลูกค้า
 * - เฉพาะสถานะ "อยู่ในสัญญา" (รวมถึงค่า null ซึ่งเป็นค่าเริ่มต้นในหน้ารายการ)
 * - สถานะ "หมดสัญญา", "ยกเลิก" หรือไม่มี endDate → ไม่แจ้งเตือน
 * - เหลือ 0–45 วัน → "เหลือ X วัน"
 * - เลยวัน (< 0 วัน) → "เลยกำหนด"
 */
export function getContractExpiryAlert(
  endDate: Date | null | undefined,
  status: string | null | undefined,
  today: Date = getBangkokStartOfToday(),
  windowDays: number = CONTRACT_EXPIRY_WINDOW_DAYS,
): ContractExpiryAlert {
  if (!endDate) return null
  if (status && CLOSED_CONTRACT_STATUSES.includes(status)) return null

  const normalizedToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const normalizedEnd = Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate())
  const daysLeft = Math.floor((normalizedEnd - normalizedToday) / MS_PER_DAY)

  if (daysLeft < 0) {
    return { kind: "overdue", daysLeft, label: "เลยกำหนด" }
  }
  if (daysLeft <= windowDays) {
    return { kind: "expiring", daysLeft, label: `เหลือ ${daysLeft} วัน` }
  }
  return null
}