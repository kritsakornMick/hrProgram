import { z } from "zod"
import {
  optionalChoice,
  optionalDateInput,
  optionalDecimal,
  optionalEmail,
  optionalIdString,
  optionalInteger,
  optionalPhone,
  optionalText,
  requiredText,
} from "@/lib/validators"

export const customerStatusOptions = ["อยู่ในสัญญา", "หมดสัญญา"] as const

/** จำนวนผู้ติดต่อสูงสุดต่อหน่วยงาน (กันส่งรายการยาวผิดปกติมาที่ server) */
export const MAX_CUSTOMER_CONTACTS = 50

export const customerContactSchema = z.object({
  id: z.number().optional(),
  name: requiredText("ชื่อผู้ติดต่อ", 150),
  department: optionalText(150),
  phone: optionalPhone,
  email: optionalEmail,
  note: optionalText(300),
})

/*
 * ทุกช่องเป็น string เพื่อผูกกับ <Input> ได้ตรงๆ แต่ตรวจรูปแบบจริงทั้งฝั่งฟอร์มและ Server Action
 * (เดิมใช้ optionalText ทำให้ส่ง "abc" หรือ "-5" ตรงมาที่ action แล้วได้ NaN / ค่าติดลบ / error 500)
 * ช่องตัวเลขให้ตรงกับ schema.prisma: contractValue Decimal(14,2), dailyPenalty Decimal(12,2)
 */
export const customerSchema = z
  .object({
    status: optionalChoice(customerStatusOptions, "สถานะไม่ถูกต้อง"),
    name: requiredText("ชื่อหน่วยงาน", 255),
    jobName: optionalText(255),
    address: optionalText(500),
    phone: optionalPhone,
    email: optionalEmail,
    companyId: optionalIdString("บริษัทที่เลือกไม่ถูกต้อง"),
    startDate: optionalDateInput,
    endDate: optionalDateInput,
    awardedYear: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || (/^\d+$/.test(value) && Number(value) >= 2500 && Number(value) <= 2600),
        "กรุณากรอกเป็นปี พ.ศ. เช่น 2567",
      ),
    awardedMonth: optionalInteger(12),
    contractValue: optionalDecimal(12, 2),
    dailyPenalty: optionalDecimal(10, 2),
    headcount: optionalInteger(100_000),
    reserveHeadcount: optionalInteger(100_000),
    note: optionalText(1000),
    contacts: z.array(customerContactSchema).max(MAX_CUSTOMER_CONTACTS, `ผู้ติดต่อได้ไม่เกิน ${MAX_CUSTOMER_CONTACTS} คน`),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "วันสิ้นสุดงานต้องไม่อยู่ก่อนวันเริ่มงาน" })
    }
    if (data.awardedMonth && Number(data.awardedMonth) < 1) {
      ctx.addIssue({ code: "custom", path: ["awardedMonth"], message: "เดือนที่ได้งานไม่ถูกต้อง" })
    }
  })

export type CustomerContactInput = z.infer<typeof customerContactSchema>
export type CustomerInput = z.infer<typeof customerSchema>

export const emptyCustomer: CustomerInput = {
  status: "อยู่ในสัญญา",
  name: "",
  jobName: "",
  address: "",
  phone: "",
  email: "",
  companyId: "",
  startDate: "",
  endDate: "",
  awardedYear: "",
  awardedMonth: "",
  contractValue: "",
  dailyPenalty: "",
  headcount: "",
  reserveHeadcount: "",
  note: "",
  contacts: [],
}
