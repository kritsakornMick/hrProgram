import { describe, expect, it } from "vitest"
import { customerSchema, emptyCustomer } from "./schema"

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
})
