import { z } from "zod"
import { CONTRACT_EXPIRY_WINDOW_DAYS } from "@/lib/contract-expiry"
import { optionalDateInput } from "@/lib/validators"

/** ช่วงวันที่ในตัวกรองนับจากวันไหนของสัญญา */
export const CUSTOMER_DATE_FIELDS = [
  { value: "startDate", label: "วันเริ่มงาน" },
  { value: "endDate", label: "วันสิ้นสุดงาน" },
] as const

/** สถานะสัญญาในตัวกรอง ดูทั้งสถานะที่บันทึกและวันสิ้นสุดงาน (เงื่อนไขอยู่ใน filter-query.ts) */
export const CUSTOMER_CONTRACT_FILTERS = [
  { value: "active", label: "ยังอยู่ในสัญญา" },
  { value: "ended", label: "สิ้นสุดสัญญาแล้ว" },
] as const

const contractSchema = z.enum(["", "active", "ended"])
const dateFieldSchema = z.enum(["startDate", "endDate"], "กรุณาเลือกวันที่ที่ใช้กรอง")
const yearSchema = z.string().regex(/^(\d{4})?$/)
const monthSchema = z.string().regex(/^([1-9]|1[0-2])?$/)

/** ฟอร์มตัวกรอง (ปีเป็น พ.ศ. วันที่เป็น YYYY-MM-DD ใส่วันเดียวได้ = ตั้งแต่/จนถึงวันนั้น) */
export const customerFilterSchema = z
  .object({
    q: z.string().trim(),
    contract: contractSchema,
    year: yearSchema,
    month: monthSchema,
    dateField: dateFieldSchema,
    from: optionalDateInput,
    to: optionalDateInput,
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    path: ["to"],
    message: "วันที่สิ้นสุดต้องไม่มาก่อนวันที่เริ่มต้น",
  })

export type CustomerFilterInput = z.infer<typeof customerFilterSchema>
export type CustomerFilters = CustomerFilterInput & { expiring: boolean }

type RawParams = Record<string, string | string[] | undefined>

/** อ่านตัวกรองจาก URL ค่าที่ผิดรูปแบบถือว่าไม่ได้กรอง (หน้ารายการและไฟล์ส่งออกใช้ตัวเดียวกัน ผลจึงตรงกันเสมอ) */
export function parseCustomerFilters(params: RawParams): CustomerFilters {
  const read = <T extends string>(schema: z.ZodType<T>, value: unknown, fallback: T) => {
    const parsed = schema.safeParse(value)
    return parsed.success ? parsed.data : fallback
  }
  return {
    q: read(z.string().trim(), params.q, ""),
    contract: read(contractSchema, params.contract, ""),
    year: read(yearSchema, params.year, ""),
    month: read(monthSchema, params.month, ""),
    dateField: read(dateFieldSchema, params.dateField, "startDate"),
    from: read(optionalDateInput, params.from, ""),
    to: read(optionalDateInput, params.to, ""),
    expiring: params.expiring === String(CONTRACT_EXPIRY_WINDOW_DAYS),
  }
}

/** ตัวกรองที่ใช้อยู่ → ค่าใน URL (ตัดช่องว่างออก) */
export function customerFilterParams(filters: CustomerFilters): Record<string, string> {
  const { q, contract, year, month, dateField, from, to, expiring } = filters
  return Object.fromEntries(
    Object.entries({
      q,
      contract,
      year,
      month,
      dateField: from || to ? dateField : "",
      from,
      to,
      expiring: expiring ? String(CONTRACT_EXPIRY_WINDOW_DAYS) : "",
    }).filter(([, value]) => value !== ""),
  )
}
