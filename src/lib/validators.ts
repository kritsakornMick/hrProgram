import { z } from "zod"

/** id ในฐานข้อมูลเป็น Int ของ PostgreSQL (int4) ค่าที่เกิน 2,147,483,647 ส่งไป Prisma จะ error 500 */
const MAX_INT4 = 2_147_483_647

/** เช็ค id ที่เป็นตัวเลขแล้ว (เช่นพารามิเตอร์ของ Server Action) ก่อนส่งให้ Prisma */
export function isValidInt4Id(id: number) {
  return Number.isInteger(id) && id > 0 && id <= MAX_INT4
}

/**
 * แปลงค่าจาก URL หรือช่องค้นหา (params.id, ?interviewId=, "12") เป็น id ที่ใช้ค้นฐานข้อมูลได้
 * รับเฉพาะตัวเลขล้วน ไม่ถูกต้องหรือเกินช่วง = null
 */
export function parseId(value: unknown): number | null {
  if (typeof value === "number") return isValidInt4Id(value) ? value : null
  if (typeof value !== "string") return null
  const text = value.trim()
  if (!/^\d{1,10}$/.test(text)) return null
  const id = Number(text)
  return isValidInt4Id(id) ? id : null
}

/** ตรวจเลขบัตรประชาชนไทย 13 หลัก (รวมหลักตรวจสอบ) */
export function isValidThaiNationalId(value: string) {
  if (!/^\d{13}$/.test(value)) return false
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(value[i]) * (13 - i)
  return (11 - (sum % 11)) % 10 === Number(value[12])
}

/** ข้อความไม่บังคับกรอก (ว่างได้) */
export const optionalText = (max = 255) =>
  z.string().trim().max(max, `ยาวได้ไม่เกิน ${max} ตัวอักษร`)

/** ข้อความบังคับกรอก */
export const requiredText = (label: string, max = 255) =>
  z.string().trim().min(1, `กรุณากรอก${label}`).max(max, `ยาวได้ไม่เกิน ${max} ตัวอักษร`)

export const optionalEmail = z
  .string()
  .trim()
  .refine((v) => v === "" || z.email().safeParse(v).success, "รูปแบบอีเมลไม่ถูกต้อง")

export const optionalNationalId = z
  .string()
  .trim()
  .refine((v) => v === "" || isValidThaiNationalId(v), "เลขบัตรประชาชนไม่ถูกต้อง")

/** เลขผู้เสียภาษี 13 หลัก (ว่างได้) */
export const optionalTaxId = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{13}$/.test(v), "เลขผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก")

/** ตัวเลขจำนวนเต็มไม่ติดลบ (ว่างได้) เก็บเป็น string ในฟอร์ม แปลงด้วย toInt ตอนบันทึก */
export const optionalInteger = (max = 1_000_000) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d+$/.test(v), "กรุณากรอกเป็นตัวเลขจำนวนเต็ม")
    .refine((v) => v === "" || Number(v) <= max, `ต้องไม่เกิน ${max.toLocaleString("th-TH")}`)

/**
 * ตัวเลขมีทศนิยมได้ไม่ติดลบ (ว่างได้) ใส่ลูกน้ำคั่นหลักพันได้ เช่น 15,000.50
 * intDigits/decimals ให้ตรงกับ @db.Decimal(p, s) ใน schema.prisma (intDigits = p - s)
 */
export const optionalDecimal = (intDigits: number, decimals: number) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === "" || new RegExp(`^\\d{1,${intDigits}}(\\.\\d{1,${decimals}})?$`).test(v.replaceAll(",", "")),
      decimals > 0 ? `กรุณากรอกเป็นตัวเลข (ทศนิยมไม่เกิน ${decimals} ตำแหน่ง)` : "กรุณากรอกเป็นตัวเลข",
    )

/** วันที่จากช่อง <input type="date"> (YYYY-MM-DD, ว่างได้) */
function isValidDateInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const DATE_YEAR_ERROR = "ปีไม่ถูกต้อง กรุณากรอกเป็น พ.ศ. เช่น 15/01/2569"

/**
 * กันปีที่กรอกผิด เช่นใส่ พ.ศ. 2569 ในช่องที่เก็บเป็น ค.ศ. หรือพิมพ์ปีตกหล่น
 * ค่าที่รูปแบบผิดอยู่แล้วให้ผ่านตรงนี้ เพราะ isValidDateInput ฟ้องไปแล้ว
 */
function isDateYearInRange(value: string) {
  if (!isValidDateInput(value)) return true
  const year = Number(value.slice(0, 4))
  return year >= 1900 && year < 2200
}

export const optionalDate = z
  .string()
  .trim()
  .nullable()
  .transform((value) => value ?? "")
  .refine((v) => v === "" || isValidDateInput(v), "วันที่ไม่ถูกต้อง")
  .refine(isDateYearInRange, DATE_YEAR_ERROR)

/** วันที่ไม่บังคับ (YYYY-MM-DD หรือ "") แบบไม่รับ null ใช้กับฟอร์มที่ค่าเริ่มต้นเป็น "" */
export const optionalDateInput = z
  .string()
  .trim()
  .refine((v) => v === "" || isValidDateInput(v), "วันที่ไม่ถูกต้อง")
  .refine(isDateYearInRange, DATE_YEAR_ERROR)

/** รหัส (id) ที่เลือกจาก dropdown เก็บเป็น string ในฟอร์ม: ว่างได้ หรือเป็นเลขในช่วง int4 ของ PostgreSQL */
export const optionalIdString = (message = "ข้อมูลที่เลือกไม่ถูกต้อง") =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && isValidInt4Id(Number(v))), message)

/** รหัส (id) ที่ต้องเลือก */
export const requiredIdString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `กรุณาเลือก${label}`)
    .refine((v) => /^\d+$/.test(v) && isValidInt4Id(Number(v)), `${label}ไม่ถูกต้อง`)

/** ค่าที่ต้องเป็นหนึ่งในตัวเลือก (ว่างได้) เช่น สถานะ ผลสัมภาษณ์ */
export const optionalChoice = (options: readonly string[], message = "ตัวเลือกไม่ถูกต้อง") =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || options.includes(v), message)

/** วันที่บังคับกรอก */
export const requiredDate = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `กรุณาเลือก${label}`)
    .refine(isValidDateInput, "วันที่ไม่ถูกต้อง")
    .refine(isDateYearInRange, DATE_YEAR_ERROR)

/** เบอร์โทร (ว่างได้) ใช้ได้เฉพาะตัวเลข ขีด เว้นวรรค วงเล็บ + และลูกน้ำ (หลายเบอร์) */
export const optionalPhone = z
  .string()
  .trim()
  .max(50, "ยาวได้ไม่เกิน 50 ตัวอักษร")
  .refine((v) => /^[\d\s\-+(),]*$/.test(v), "เบอร์โทรใช้ได้เฉพาะตัวเลข")

/** แปลง string จากฟอร์มเป็นจำนวนเต็ม (ว่าง = null) */
export function toInt(value: string): number | null {
  return value.trim() === "" ? null : Number(value)
}

/** แปลง string จากฟอร์มเป็นทศนิยมสำหรับ Prisma Decimal (ว่าง = null) ส่งเป็น string เพื่อไม่ให้เพี้ยน */
export function toDecimal(value: string): string | null {
  const v = value.replaceAll(",", "").trim()
  return v === "" ? null : v
}

/** แปลงช่องข้อความว่างเป็น null ก่อนบันทึกลงฐานข้อมูล */
export function emptyToNull<T extends Record<string, unknown>>(data: T) {
  return Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? null : v]),
  ) as { [K in keyof T]: T[K] extends string ? string | null : T[K] }
}
