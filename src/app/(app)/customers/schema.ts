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

export const customerJobTypeOptions = [
  "พนักงานรับ-ส่งเอกสาร",
  "พนักงานเดินเอกสาร",
  "พนักงานธุรการ",
  "พนักงานขับรถ",
  "เช่ารถพร้อมคนขับ",
  "เช่ารถอย่างเดียว",
  "พนักงานโฟล์คลิฟท์",
  "พนักงานคลังสินค้าและฝ่ายผลิต",
  "บริการจัดเก็บ แพ็ค และจัดส่งสินค้า",
  "พนักงานขับรถบังคับเครน ท.2",
  "พนักงานขับรถหัวลาก ท.3",
  "พนักงานซ่อมบำรุง",
  "อื่นๆ",
] as const
export const penaltyUnitOptions = ["บาท", "%"] as const
export const customerTypeOptions = ["รัฐวิสาหกิจ", "เอกชน", "ภาครัฐ"] as const
export const workingDayOptions = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"] as const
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
    jobType: optionalChoice(customerJobTypeOptions, "ประเภทงานไม่ถูกต้อง"),
    jobTypeOther: optionalText(255),
    customerType: optionalChoice(customerTypeOptions, "ประเภทลูกค้าไม่ถูกต้อง"),
    workingDays: z.array(z.enum(workingDayOptions)),
    workingStartTime: z.string().trim(),
    workingEndTime: z.string().trim(),
    workingHoursRaw: optionalText(500),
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
    dailyPenaltyPercent: optionalDecimal(3, 3),
    penaltyUnit: optionalChoice(penaltyUnitOptions, "หน่วยค่าปรับไม่ถูกต้อง"),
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

    if (data.jobType === "อื่นๆ" && !data.jobTypeOther) {
      ctx.addIssue({ code: "custom", path: ["jobTypeOther"], message: "กรุณาระบุประเภทงานเพิ่มเติม" })
    }
    for (const [field, value] of [
      ["workingStartTime", data.workingStartTime],
      ["workingEndTime", data.workingEndTime],
    ] as const) {
      if (value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
        ctx.addIssue({ code: "custom", path: [field], message: "กรุณาระบุเวลาให้ถูกต้อง" })
      }
    }
    if (Boolean(data.workingStartTime) !== Boolean(data.workingEndTime)) {
      ctx.addIssue({
        code: "custom",
        path: [data.workingStartTime ? "workingEndTime" : "workingStartTime"],
        message: "กรุณาระบุทั้งเวลาเริ่มงานและเวลาออกงาน",
      })
    }
    if ((data.workingStartTime || data.workingEndTime) && data.workingDays.length === 0) {
      ctx.addIssue({ code: "custom", path: ["workingDays"], message: "กรุณาเลือกวันทำงาน" })
    }
    if (data.penaltyUnit === "%" && data.dailyPenaltyPercent) {
      const percent = Number(data.dailyPenaltyPercent.replaceAll(",", ""))
      if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
        ctx.addIssue({ code: "custom", path: ["dailyPenaltyPercent"], message: "ค่าปรับแบบเปอร์เซ็นต์ต้องอยู่ระหว่าง 0–100" })
      }
    }
    if (data.penaltyUnit === "%" && data.dailyPenalty) {
      ctx.addIssue({ code: "custom", path: ["dailyPenalty"], message: "กรุณาเลือกใช้ค่าปรับหน่วยเดียว" })
    }
    if (data.penaltyUnit === "บาท" && data.dailyPenaltyPercent) {
      ctx.addIssue({ code: "custom", path: ["dailyPenaltyPercent"], message: "กรุณาเลือกใช้ค่าปรับหน่วยเดียว" })
    }
  })

export type CustomerContactInput = z.infer<typeof customerContactSchema>
export type CustomerWorkerInput = z.infer<typeof customerWorkerSchema>
export type CustomerInput = z.infer<typeof customerSchema>

export const emptyCustomer: CustomerInput = {
  status: "อยู่ในสัญญา",
  name: "",
  jobName: "",
  jobType: "",
  jobTypeOther: "",
  customerType: "",
  workingDays: [],
  workingStartTime: "",
  workingEndTime: "",
  workingHoursRaw: "",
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
  dailyPenaltyPercent: "",
  penaltyUnit: "บาท",
  headcount: "",
  reserveHeadcount: "",
  note: "",
  contacts: [],
  workers: [],
}