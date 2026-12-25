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
export const vehicleVatOptions = ["รวม", "ไม่รวม", "ไม่มี"] as const
export const vehicleDriverOptions = ["พร้อม", "ไม่พร้อม"] as const
export const vehicleTypeOptions = [
  "รถจักรยานยนต์",
  "รถเก๋ง (Sedan / Hatchback)",
  "รถอเนกประสงค์ (SUV / PPV / MPV)",
  "รถตู้ (Van)",
  "รถกระบะตอนเดียว",
  "รถกระบะแค็บ",
  "รถกระบะ 4 ประตู",
  "รถกระบะตู้ทึบ / คอก",
  "รถบรรทุก 4 ล้อ (จัมโบ้)",
  "รถบรรทุก 6 ล้อ",
  "รถบรรทุก 10 ล้อ",
  "รถหัวลาก / รถพ่วง / เทรลเลอร์",
  "รถเครน / รถเฮี๊ยบ",
  "รถโฟล์คลิฟท์",
  "รถไฟฟ้า",
  "อื่น ๆ",
] as const

/** จำนวนผู้ติดต่อสูงสุดต่อหน่วยงาน (กันส่งรายการยาวผิดปกติมาที่ server) */
export const MAX_CUSTOMER_CONTACTS = 50

/** จำนวนพนักงานสูงสุดต่อหน่วยงาน (รวมคนที่สิ้นสุดแล้ว) */
export const MAX_CUSTOMER_WORKERS = 300

export const customerContactSchema = z.object({
  id: z.number().optional(),
  name: requiredText("ชื่อผู้ติดต่อ", 150),
  department: optionalText(150),
  phone: optionalPhone,
  email: optionalEmail,
  note: optionalText(300),
})

/** ปี พ.ศ. (ว่างได้) ตอนบันทึกแปลงเป็น ค.ศ. */
const optionalThaiYear = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || (/^\d+$/.test(value) && Number(value) >= 2500 && Number(value) <= 2600),
    "กรุณากรอกเป็นปี พ.ศ. เช่น 2567",
  )

export const customerVehicleSchema = z.object({
  id: z.number().optional(),
  plateNo: requiredText("ทะเบียน", 30),
  plateProvince: optionalText(100),
  vehicleType: z.enum(["", ...vehicleTypeOptions]).optional(),
  vehicleTypeOther: optionalText(100),
  brand: optionalText(100),
  model: optionalText(100),
  color: optionalText(50),
  modelYear: optionalThaiYear,
  chassisNo: optionalText(100),
  engineNo: optionalText(100),
  withDriver: z.enum(["", ...vehicleDriverOptions]).optional(),
  driverName: optionalText(150),
  monthlyRent: optionalDecimal(10, 2),
  vatType: z.enum(["", ...vehicleVatOptions]).optional(),
  taxExpiresAt: optionalDateInput,
  compulsoryInsuranceExpiresAt: optionalDateInput,
  insuranceCompany: optionalText(150),
  insurancePolicyNo: optionalText(100),
  insuranceExpiresAt: optionalDateInput,
  note: optionalText(1000),
})

/** พนักงานประจำหน่วยงาน 1 คน พร้อมอุปกรณ์ที่แจก (interviewId ว่าง = พิมพ์ชื่อเอง) */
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
    jobType: optionalChoice(customerJobTypeOptions, "ประเภทงานไม่ถูกต้อง"),
    jobTypeOther: optionalText(255),
    customerType: optionalChoice(customerTypeOptions, "ประเภทลูกค้าไม่ถูกต้อง"),
    workingDays: z.array(z.enum(workingDayOptions)),
    workingDaysOther: optionalText(255),
    workingStartTime: z.string().trim(),
    workingEndTime: z.string().trim(),
    address: optionalText(500),
    phone: optionalPhone,
    email: optionalEmail,
    companyId: optionalIdString("บริษัทที่เลือกไม่ถูกต้อง"),
    startDate: optionalDateInput,
    endDate: optionalDateInput,
    awardedYear: optionalThaiYear,
    awardedMonth: optionalInteger(12),
    contractValue: optionalDecimal(12, 2),
    dailyPenalty: optionalDecimal(10, 2),
    dailyPenaltyPercent: optionalDecimal(3, 3),
    penaltyUnit: optionalChoice(penaltyUnitOptions, "หน่วยค่าปรับไม่ถูกต้อง"),
    headcount: optionalInteger(100_000),
    reserveHeadcount: optionalInteger(100_000),
    note: optionalText(1000),
    contacts: z.array(customerContactSchema).max(MAX_CUSTOMER_CONTACTS, `ผู้ติดต่อได้ไม่เกิน ${MAX_CUSTOMER_CONTACTS} คน`),
    vehicles: z.array(customerVehicleSchema).max(200, "รถได้ไม่เกิน 200 คัน"),
    workers: z.array(customerWorkerSchema).max(MAX_CUSTOMER_WORKERS, `พนักงานได้ไม่เกิน ${MAX_CUSTOMER_WORKERS} คน`),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "วันสิ้นสุดงานต้องไม่อยู่ก่อนวันเริ่มงาน" })
    }
    if (data.awardedMonth && Number(data.awardedMonth) < 1) {
      ctx.addIssue({ code: "custom", path: ["awardedMonth"], message: "เดือนที่ได้งานไม่ถูกต้อง" })
    }
    if (data.jobType === "อื่นๆ" && !data.jobTypeOther) {
      ctx.addIssue({ code: "custom", path: ["jobTypeOther"], message: "กรุณาระบุประเภทงานเพิ่มเติม" })
    }
    data.vehicles.forEach((vehicle, index) => {
      if (vehicle.vehicleType === "อื่น ๆ" && !vehicle.vehicleTypeOther) {
        ctx.addIssue({
          code: "custom",
          path: ["vehicles", index, "vehicleTypeOther"],
          message: "กรุณาระบุประเภทรถ",
        })
      }
    })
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
      const name = worker.name.toLowerCase()
      const isDuplicate =
        (worker.interviewId !== "" && seenInterviewIds.has(worker.interviewId)) || (name !== "" && seenNames.has(name))
      if (isDuplicate) {
        ctx.addIssue({
          code: "custom",
          path: ["workers", index, "name"],
          message: "มีพนักงานคนนี้ในหน่วยงานแล้ว",
        })
      }
      if (worker.interviewId) seenInterviewIds.add(worker.interviewId)
      if (name) seenNames.add(name)
    })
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
    if ((data.workingStartTime || data.workingEndTime) && data.workingDays.length === 0 && !data.workingDaysOther) {
      ctx.addIssue({ code: "custom", path: ["workingDays"], message: "กรุณาเลือกหรือระบุวันทำงาน" })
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
export type CustomerVehicleInput = z.infer<typeof customerVehicleSchema>
export type CustomerWorkerInput = z.infer<typeof customerWorkerSchema>
export type CustomerInput = z.infer<typeof customerSchema>

export const emptyCustomerWorker: CustomerWorkerInput = {
  interviewId: "",
  name: "",
  position: "",
  startDate: "",
  endDate: "",
  equipment: "",
  note: "",
}

export const emptyCustomer: CustomerInput = {
  status: "อยู่ในสัญญา",
  name: "",
  jobName: "",
  jobType: "",
  jobTypeOther: "",
  customerType: "",
  workingDays: [],
  workingDaysOther: "",
  workingStartTime: "",
  workingEndTime: "",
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
  vehicles: [],
  workers: [],
}
