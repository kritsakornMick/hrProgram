import { z } from "zod"
import { parseId } from "@/lib/validators"

/** ผลการสัมภาษณ์ที่ใช้เทียบในโค้ด (ห้ามพิมพ์ "ผ่าน" ตรงๆ ที่อื่น ใช้ค่าคงที่นี้) */
export const INTERVIEW_PASSED = "ผ่าน"
export const INTERVIEW_FAILED = "ไม่ผ่าน"

export const interviewResultOptions = [INTERVIEW_PASSED, INTERVIEW_FAILED, "รอพิจารณา"] as const

export const employmentStatusOptions = ["รอเริ่มงาน", "ทดลองงาน", "บรรจุ", "ไม่ผ่าน"] as const

/** ประเภทค่าจ้าง: ใช้ต่อท้ายอัตราค่าจ้างในเอกสาร เช่น "350 บาท/วัน" */
export const wageTypeOptions = ["รายวัน", "รายเดือน"] as const

/** หน่วยของเงินได้อื่น ๆ */
export const allowanceUnitOptions = ["ต่อวัน", "ต่อเดือน", "ต่อครั้ง"] as const

/** ชื่อรายการเงินได้อื่น ๆ ที่ใช้บ่อย (แนะนำในช่องกรอก พิมพ์ชื่ออื่นได้) */
export const allowanceNameSuggestions = ["ค่าครองชีพ", "ค่าตำแหน่ง", "ค่าเดินทาง", "ค่าอาหาร", "ค่าเบี้ยขยัน", "ค่าโทรศัพท์"] as const

/** จำนวนรายการเงินได้อื่น ๆ สูงสุดต่อการสัมภาษณ์ */
export const MAX_ALLOWANCES = 20

export const bankOptions = [
  "ธนาคารกสิกรไทย",
  "ธนาคารไทยพาณิชย์",
  "ธนาคารกรุงเทพ",
  "ธนาคารกรุงไทย",
  "ธนาคารกรุงศรีอยุธยา",
  "ธนาคารทหารไทยธนชาต",
  "ธนาคารออมสิน",
] as const

function isDbId(val: string) {
  return parseId(val) !== null
}

const optionalPositiveInt = (label: string) =>
  z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || isDbId(val), {
      message: `${label}ไม่ถูกต้อง`,
    })

/** อัตราค่าจ้าง: ช่อง Decimal(12, 2) เก็บได้ไม่เกิน 10 หลัก + ทศนิยม 2 ตำแหน่ง */
const WAGE_PATTERN = /^\d{1,10}(\.\d{1,2})?$/

/** จำนวนวันทดลองงานสูงสุดที่ยอมให้กรอก */
export const MAX_PROBATION_DAYS = 365

const optionalDateString = (label: string) =>
  z
    .string()
    .trim()
    .optional()
    .refine((val) => {
      if (!val) return true
      if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false
      const [y, m, d] = val.split("-").map(Number)
      const date = new Date(Date.UTC(y, m - 1, d))
      return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
    }, `${label}ไม่ถูกต้อง`)

/** เงินได้อื่น ๆ 1 รายการ (ชื่อและจำนวนเงินต้องกรอกคู่กัน) */
export const allowanceSchema = z.object({
  name: z.string().trim().min(1, "กรุณากรอกชื่อรายการ").max(100, "ชื่อรายการต้องไม่เกิน 100 ตัวอักษร"),
  amount: z
    .string()
    .trim()
    .min(1, "กรุณากรอกจำนวนเงิน")
    .refine((val) => WAGE_PATTERN.test(val), "ใส่ตัวเลขไม่เกิน 9,999,999,999.99 (ทศนิยม 2 ตำแหน่ง)"),
  unit: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || (allowanceUnitOptions as readonly string[]).includes(val), "หน่วยไม่ถูกต้อง"),
})

export type AllowanceInput = z.infer<typeof allowanceSchema>

export const interviewSchema = z.object({
  documentCheckId: z
    .string()
    .trim()
    .min(1, "กรุณาเลือกผู้สมัครงาน (ใบตรวจเอกสาร)")
    .refine(isDbId, "รหัสใบตรวจเอกสารไม่ถูกต้อง"),
  companyFilterId: optionalPositiveInt("รหัสบริษัท"),
  customerId: optionalPositiveInt("รหัสหน่วยงานลูกค้า"),
  staffId: optionalPositiveInt("รหัสผู้สัมภาษณ์"),
  interviewedAt: optionalDateString("วันที่สัมภาษณ์"),
  result: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || (interviewResultOptions as readonly string[]).includes(val), "ผลการสัมภาษณ์ไม่ถูกต้อง"),
  resultReason: z.string().trim().max(500, "สาเหตุต้องไม่เกิน 500 ตัวอักษร").optional(),
  employmentStatus: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || (employmentStatusOptions as readonly string[]).includes(val), "สถานะการจ้างงานไม่ถูกต้อง"),
  wageRate: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || WAGE_PATTERN.test(val),
      "ใส่ตัวเลขไม่เกิน 9,999,999,999.99 (ทศนิยม 2 ตำแหน่ง)",
    ),
  wageType: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || (wageTypeOptions as readonly string[]).includes(val), "ประเภทค่าจ้างไม่ถูกต้อง"),
  allowances: z
    .array(allowanceSchema)
    .max(MAX_ALLOWANCES, `เงินได้อื่น ๆ ใส่ได้ไม่เกิน ${MAX_ALLOWANCES} รายการ`)
    .optional(),
  position: z.string().trim().max(200, "ตำแหน่งต้องไม่เกิน 200 ตัวอักษร").optional(),
  startDate: optionalDateString("วันที่เริ่มงาน"),
  probationDays: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || (/^\d{1,4}$/.test(val) && Number(val) >= 1 && Number(val) <= MAX_PROBATION_DAYS),
      `จำนวนวันทดลองงานต้องเป็นจำนวนเต็ม 1–${MAX_PROBATION_DAYS} วัน`,
    ),
  probationStartDate: optionalDateString("วันที่เริ่มทดลองงาน"),
  probationEndDate: optionalDateString("วันที่จบทดลองงาน"),
  // การประเมินผู้สมัครงาน (evaluatedAt, evaluationResult) ตัดออกจากหน้าจอตามที่ผู้ใช้ขอ
  // คอลัมน์ในฐานข้อมูลยังอยู่เพื่อเก็บข้อมูลเดิมจาก Access และการบันทึกจะไม่แตะค่าเดิม
  comment: z.string().trim().max(1000, "ความคิดเห็นต้องไม่เกิน 1,000 ตัวอักษร").optional(),
  bankName: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || (bankOptions as readonly string[]).includes(val), "ชื่อธนาคารไม่ถูกต้อง"),
  bankAccountNo: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[0-9-]{8,20}$/.test(val), "เลขบัญชีธนาคารต้องเป็นตัวเลข 8-20 หลัก"),
})

export type InterviewInput = z.infer<typeof interviewSchema>

export const emptyInterview: InterviewInput = {
  documentCheckId: "",
  companyFilterId: "",
  customerId: "",
  staffId: "",
  interviewedAt: "",
  result: "",
  resultReason: "",
  employmentStatus: "",
  wageRate: "",
  wageType: "",
  allowances: [],
  position: "",
  startDate: "",
  probationDays: "",
  probationStartDate: "",
  probationEndDate: "",
  comment: "",
  bankName: "",
  bankAccountNo: "",
}