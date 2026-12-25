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

export const customerStatusOptions = [
  "ดำเนินการ",
  "อยู่ในสัญญา",
  "สิ้นสุดสัญญา",
  "หมดสัญญา",
] as const
/** จำนวนผู้ติดต่อและพนักงานสูงสุดต่อหน่วยงาน (กันส่งรายการยาวผิดปกติมาที่ server) */
export const MAX_CUSTOMER_CONTACTS = 50
export const MAX_CUSTOMER_WORKERS = 100

export const customerContactSchema = z.object({
  id: z.number().optional(),
  name: requiredText("ชื่อผู้ติดต่อ", 150),
  department: optionalText(150),
  phone: optionalPhone,
  email: optionalEmail,
  note: optionalText(300),
})

export const customerWorkerSchema = z.object({
  id: z.number().optional(),
  interviewId: optionalIdString("รายการสัมภาษณ์ไม่ถูกต้อง"),
  name: requiredText("ชื่อพนักงาน", 150),
  position: optionalText(150),
  startDate: optionalDateInput,
  endDate: optionalDateInput,
  equipment: optionalText(500),
  note: optionalText(300),
})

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
    contacts: z
      .array(customerContactSchema)
      .max(MAX_CUSTOMER_CONTACTS, `ผู้ติดต่อได้ไม่เกิน ${MAX_CUSTOMER_CONTACTS} คน`),
    workers: z
      .array(customerWorkerSchema)
      .max(MAX_CUSTOMER_WORKERS, `พนักงานได้ไม่เกิน ${MAX_CUSTOMER_WORKERS} คน`),
     
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "วันสิ้นสุดงานต้องไม่อยู่ก่อนวันเริ่มงาน" })
    }
    if (data.awardedMonth && Number(data.awardedMonth) < 1) {
      ctx.addIssue({ code: "custom", path: ["awardedMonth"], message: "เดือนที่ได้งานไม่ถูกต้อง" })
    }

    const seenInterviewIds = new Set<string>()
    const seenNames = new Set<string>()

    data.workers.forEach((worker, index) => {
      if (worker.startDate && worker.endDate && worker.endDate < worker.startDate) {
        ctx.addIssue({
          code: "custom",
          path: ["workers", index, "endDate"],
          message: "วันสิ้นสุดต้องไม่ก่อนวันเริ่มงาน",
        })
      }

      const interviewKey = worker.interviewId.trim()
      if (interviewKey) {
        if (seenInterviewIds.has(interviewKey)) {
          ctx.addIssue({
            code: "custom",
            path: ["workers", index, "interviewId"],
            message: "เลือกพนักงานจากการสัมภาษณ์คนเดิมซ้ำในหน่วยงานเดียวกันไม่ได้",
          })
        }
        seenInterviewIds.add(interviewKey)
      }

      const normalizedName = worker.name.trim().toLowerCase()
      if (normalizedName) {
        if (seenNames.has(normalizedName)) {
          ctx.addIssue({
            code: "custom",
            path: ["workers", index, "name"],
            message: "มีชื่อพนักงานนี้ในหน่วยงานเดียวกันแล้ว ไม่สามารถเพิ่มซ้ำได้",
          })
        }
        seenNames.add(normalizedName)
      }
    })
  })

export type CustomerContactInput = z.infer<typeof customerContactSchema>
export type CustomerWorkerInput = z.infer<typeof customerWorkerSchema>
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
  workers: [],
}