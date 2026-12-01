import dayjs from "dayjs"
import buddhistEra from "dayjs/plugin/buddhistEra"
import utc from "dayjs/plugin/utc"
import "dayjs/locale/th"

dayjs.extend(buddhistEra)
dayjs.extend(utc)

/** 25 พ.ย. 2569 */
export function formatThaiDate(date: Date | string | null | undefined) {
  if (!date) return "-"
  return dayjs(date).locale("th").format("D MMM BBBB")
}

/** 25 พฤศจิกายน 2569 (ใช้ในเอกสารที่พิมพ์) */
export function formatThaiDateFull(date: Date | string | null | undefined) {
  if (!date) return ""
  const d = dayjs(date)
  return d.isValid() ? d.locale("th").format("D MMMM BBBB") : ""
}

/** วันพุธที่ 25 พฤศจิกายน 2569 */
export function formatThaiDateLong(date: Date | string | null | undefined) {
  if (!date) return "-"
  return dayjs(date).locale("th").format("วันddddที่ D MMMM BBBB")
}

/*
 * ช่องวันที่ใน schema.prisma เป็น @db.Date (ไม่มีเวลา) Prisma รับ/คืนค่าเป็นเที่ยงคืน UTC
 * จึงต้องแปลงแบบ UTC ไม่อย่างนั้นเวลาไทย (UTC+7) จะทำให้วันที่ถอยไป 1 วันตอนบันทึก
 */

/** แปลงค่าจากช่อง <input type="date"> (YYYY-MM-DD) เป็น Date (เที่ยงคืน UTC) */
export function parseDateInput(value: string | null | undefined): Date | null {
  if (!value) return null
  const d = dayjs.utc(value)
  return d.isValid() ? d.toDate() : null
}

/** แปลง Date (จากช่อง @db.Date) เป็นค่าสำหรับช่อง <input type="date"> */
export function toDateInput(date: Date | null | undefined): string {
  return date ? dayjs.utc(date).format("YYYY-MM-DD") : ""
}

/** เวลาไทยเร็วกว่า UTC 7 ชั่วโมงตลอดปี (ไม่มี daylight saving) */
const BANGKOK_OFFSET_HOURS = 7

/**
 * วันนี้ตามเวลาไทย (YYYY-MM-DD) ใช้เป็นค่าเริ่มต้นของช่องวันที่ในฟอร์ม
 * ห้ามใช้ toDateInput(new Date()) หรือ dayjs().format(...) แทน เพราะก่อน 07:00 น.
 * จะได้วันของเมื่อวาน (server ใน Docker ตั้งเวลาเป็น UTC)
 */
export function todayInputValue(now: Date = new Date()): string {
  return dayjs.utc(now).add(BANGKOK_OFFSET_HOURS, "hour").format("YYYY-MM-DD")
}

/** วันนี้ตามเวลาไทยเป็น Date (เที่ยงคืน UTC) สำหรับเทียบ/บันทึกกับช่อง @db.Date */
export function todayDate(now: Date = new Date()): Date {
  return dayjs.utc(todayInputValue(now)).toDate()
}
