/**
 * เพดานรวมต่อวันของงานสาธารณะจากหน้า /apply (ทั้งระบบ ไม่แยก IP)
 * กันคนที่มีหลาย IP ส่งใบสมัครขยะจนดิสก์เต็ม (ดิสก์ใช้ร่วมกับ PostgreSQL) หรือสั่ง OCR จน CPU เต็ม
 *
 * ข้อจำกัด:
 * - ตัวนับอยู่ในหน่วยความจำ แอป restart แล้วนับใหม่จากศูนย์
 * - ใช้ได้กับแอปตัวเดียว (container เดียว) ถ้ารันหลายตัว แต่ละตัวจะนับแยกกัน
 * - ไม่ได้เก็บใน takeRateLimit (public-rate-limit.ts) เพราะเมื่อตารางนั้นเต็ม 10,000 key
 *   จะลบ key ที่เก่าที่สุดทิ้ง ตัวนับรวมจะถูกรีเซ็ตตอนที่โดนยิงจากหลาย IP พอดี
 */

/** ใบสมัครจาก /apply ไม่เกินวันละ 300 ใบ (ใบละไม่เกินราว 50 MB) */
export const PUBLIC_SUBMISSIONS_PER_DAY = 300
/** การอ่านเอกสารด้วย OCR จาก /apply ไม่เกินวันละ 1,000 ครั้ง */
export const PUBLIC_OCR_PER_DAY = 1_000

export const PUBLIC_DAILY_CAP_ERROR = "ขณะนี้มีผู้สมัครจำนวนมาก กรุณาลองใหม่พรุ่งนี้หรือติดต่อเจ้าหน้าที่"

/** ประเทศไทยใช้ UTC+7 ตลอดปี (ไม่มีเวลาออมแสง) */
const THAI_OFFSET_MS = 7 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** เลขวันตามเวลาประเทศไทย (เปลี่ยนตอนเที่ยงคืนเวลาไทย) */
export function thaiDayNumber(now: number): number {
  return Math.floor((now + THAI_OFFSET_MS) / DAY_MS)
}

export type DailyCapResult =
  | { allowed: true }
  /** firstRejectionToday: ถูกปฏิเสธครั้งแรกของวัน ใช้บันทึก audit แค่ครั้งเดียวต่อวัน */
  | { allowed: false; firstRejectionToday: boolean }

export type DailyCap = {
  take(now?: number): DailyCapResult
}

export function createDailyCap(limit: number): DailyCap {
  let day = -1
  let used = 0
  let rejectedDay = -1

  return {
    take(now = Date.now()) {
      const today = thaiDayNumber(now)
      if (today !== day) {
        day = today
        used = 0
      }
      if (used < limit) {
        used += 1
        return { allowed: true }
      }
      const firstRejectionToday = rejectedDay !== today
      rejectedDay = today
      return { allowed: false, firstRejectionToday }
    },
  }
}

// ใช้ตัวนับเดียวกันระหว่าง route/bundle ใน process เดียวกัน (แบบเดียวกับคิว OCR ใน applicant-ocr.ts)
const globalForDailyCap = globalThis as typeof globalThis & {
  __publicDailyCaps?: { submit: DailyCap; ocr: DailyCap }
}

export const publicDailyCaps = (globalForDailyCap.__publicDailyCaps ??= {
  submit: createDailyCap(PUBLIC_SUBMISSIONS_PER_DAY),
  ocr: createDailyCap(PUBLIC_OCR_PER_DAY),
})
