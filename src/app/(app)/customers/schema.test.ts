import { describe, expect, it } from "vitest"
import { customerSchema, emptyCustomer, emptyCustomerWorker } from "./schema"

const validCustomer = {
  ...emptyCustomer,
  name: "หน่วยงานทดสอบ",
  penaltyUnit: "บาท",
  dailyPenalty: "1,000",
}

describe("customerSchema ค่าปรับ", () => {
  it("ยอมรับค่าปรับบาทและตัวเลขจำนวนเต็มเงิน", () => {
    expect(customerSchema.safeParse(validCustomer).success).toBe(true)
  })

  it("ไม่ยอมรับค่าปรับเปอร์เซ็นต์เกิน 100", () => {
    const result = customerSchema.safeParse({
      ...validCustomer,
      penaltyUnit: "%",
      dailyPenalty: "",
      dailyPenaltyPercent: "101",
    })
    expect(result.success).toBe(false)
  })

  it("ไม่ยอมรับตัวอักษรหรือค่าติดลบในค่าปรับ", () => {
    expect(
      customerSchema.safeParse({
        ...validCustomer,
        dailyPenalty: "-100",
      }).success,
    ).toBe(false)
    expect(
      customerSchema.safeParse({
        ...validCustomer,
        dailyPenalty: "หนึ่งพัน",
      }).success,
    ).toBe(false)
  })
})

describe("customerSchema ข้อมูลรถ", () => {
  it("บังคับทะเบียนรถแต่ฟิลด์อื่นกรอกได้หรือว่างได้", () => {
    const result = customerSchema.safeParse({
      ...validCustomer,
      vehicles: [
        {
          plateNo: "",
          plateProvince: "",
          vehicleType: "",
          vehicleTypeOther: "",
          brand: "",
          model: "",
          color: "",
          modelYear: "",
          chassisNo: "",
          engineNo: "",
          withDriver: "",
          driverName: "",
          monthlyRent: "",
          vatType: "",
          taxExpiresAt: "",
          compulsoryInsuranceExpiresAt: "",
          insuranceCompany: "",
          insurancePolicyNo: "",
          insuranceExpiresAt: "",
          note: "",
        },
      ],
    })
    expect(result.success).toBe(false)
  })

  it("ยอมรับทะเบียนและค่าเช่าที่มีคอมมา", () => {
    const result = customerSchema.safeParse({
      ...validCustomer,
      vehicles: [
        {
          plateNo: "กข 1234",
          plateProvince: "",
          vehicleType: "",
          vehicleTypeOther: "",
          brand: "",
          model: "",
          color: "",
          modelYear: "",
          chassisNo: "",
          engineNo: "",
          withDriver: "พร้อม",
          driverName: "",
          monthlyRent: "15,000",
          vatType: "รวม",
          taxExpiresAt: "",
          compulsoryInsuranceExpiresAt: "",
          insuranceCompany: "",
          insurancePolicyNo: "",
          insuranceExpiresAt: "",
          note: "",
        },
      ],
    })
    expect(result.success).toBe(true)
  })

  it("ปีรถต้องเป็น พ.ศ. และประเภทอื่น ๆ ต้องระบุ โดยชี้ error ที่ช่องของรถคันนั้น", () => {
    const vehicle = {
      ...{ plateNo: "ทดสอบ 1", plateProvince: "", vehicleTypeOther: "", brand: "", model: "", color: "" },
      ...{ chassisNo: "", engineNo: "", driverName: "", monthlyRent: "", taxExpiresAt: "", note: "" },
      ...{ compulsoryInsuranceExpiresAt: "", insuranceCompany: "", insurancePolicyNo: "", insuranceExpiresAt: "" },
    }
    const result = customerSchema.safeParse({
      ...validCustomer,
      vehicles: [
        { ...vehicle, vehicleType: "", modelYear: "2567" },
        { ...vehicle, vehicleType: "อื่น ๆ", modelYear: "2024" },
      ],
    })
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "vehicles.1.modelYear",
      "vehicles.1.vehicleTypeOther",
    ])
  })
})

describe("customerSchema พนักงานและอุปกรณ์", () => {
  const issuePaths = (workers: object[]) =>
    customerSchema
      .safeParse({ ...validCustomer, workers: workers.map((worker) => ({ ...emptyCustomerWorker, ...worker })) })
      .error?.issues.map((issue) => issue.path.join("."))

  it("พิมพ์ชื่อเองได้หลายคนโดยไม่ต้องเลือกจากการสัมภาษณ์", () => {
    expect(issuePaths([{ name: "ทดสอบ หนึ่ง", equipment: "เสื้อ 2 ตัว" }, { name: "ทดสอบ สอง" }])).toBeUndefined()
  })

  it("บังคับชื่อพนักงาน และแถวว่างหลายแถวไม่ถูกนับเป็นชื่อซ้ำ", () => {
    const result = issuePaths([{ name: "" }, { name: " " }])
    expect(result).toEqual(["workers.0.name", "workers.1.name"])
  })

  it("ไม่ให้เลือกการสัมภาษณ์เดิมหรือใส่ชื่อเดิมซ้ำ", () => {
    expect(issuePaths([{ interviewId: "10", name: "ทดสอบ หนึ่ง" }, { interviewId: "10", name: "ทดสอบ สอง" }])).toEqual([
      "workers.1.name",
    ])
    expect(issuePaths([{ interviewId: "10", name: " ทดสอบ หนึ่ง " }, { name: "ทดสอบ หนึ่ง" }])).toEqual(["workers.1.name"])
  })

  it("วันสิ้นสุดต้องไม่ก่อนวันเริ่มงาน", () => {
    expect(issuePaths([{ name: "ทดสอบ", startDate: "2026-06-01", endDate: "2026-01-01" }])).toEqual(["workers.0.endDate"])
  })
})

describe("customerSchema สถานะ", () => {
  it("รับเฉพาะ 2 สถานะที่ป้ายเตือนและตัวกรองสัญญาใช้", () => {
    expect(customerSchema.safeParse({ ...validCustomer, status: "หมดสัญญา" }).success).toBe(true)
    expect(customerSchema.safeParse({ ...validCustomer, status: "ดำเนินการ" }).success).toBe(false)
  })
})
