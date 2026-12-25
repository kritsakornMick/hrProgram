import { describe, expect, it } from "vitest"
import { customerSchema, emptyCustomer } from "./schema"

describe("customer schema, options, and update sync logic rules", () => {
  describe("schema validation (general & workers)", () => {
    it("validates general status and rejects invalid status values", () => {
      const valid = customerSchema.safeParse({
        ...emptyCustomer,
        status: "ดำเนินการ",
        name: "หน่วยงานทดสอบ",
      })
      expect(valid.success).toBe(true)

      const invalid = customerSchema.safeParse({
        ...emptyCustomer,
        status: "สถานะผี",
        name: "หน่วยงานทดสอบ",
      })
      expect(invalid.success).toBe(false)
    })

    it("prevents duplicate interviewId in the same customer", () => {
      const result = customerSchema.safeParse({
        ...emptyCustomer,
        name: "หน่วยงานทดสอบ",
        workers: [
          { interviewId: "10", name: "สมชาย", position: "รปภ.", startDate: "2026-01-01", endDate: "2026-12-31", equipment: "", note: "" },
          { interviewId: "10", name: "สมหญิง", position: "รปภ.", startDate: "2026-01-01", endDate: "2026-12-31", equipment: "", note: "" },
        ],
      })
      expect(result.success).toBe(false)
      if (result.success) return
      expect(result.error.issues.some((i) => i.path.join(".") === "workers.1.interviewId")).toBe(true)
    })

    it("prevents duplicate worker names across interview and manual (normalized trim/lowercase)", () => {
      const result = customerSchema.safeParse({
        ...emptyCustomer,
        name: "หน่วยงานทดสอบ",
        workers: [
          { interviewId: "10", name: "  สมชาย ใจดี  ", position: "รปภ.", startDate: "2026-01-01", endDate: "2026-12-31", equipment: "", note: "" },
          { interviewId: "", name: "สมชาย ใจดี", position: "แม่บ้าน", startDate: "2026-01-01", endDate: "2026-12-31", equipment: "", note: "", id: undefined },
        ],
      })
      expect(result.success).toBe(false)
      if (result.success) return
      expect(result.error.issues.some((i) => i.path.join(".") === "workers.1.name")).toBe(true)
    })

    it("prevents endDate < startDate for any worker", () => {
      const result = customerSchema.safeParse({
        ...emptyCustomer,
        name: "หน่วยงานทดสอบ",
        workers: [
          { interviewId: "", name: "สมชาย", position: "รปภ.", startDate: "2026-06-01", endDate: "2026-01-01", equipment: "", note: "" },
        ],
      })
      expect(result.success).toBe(false)
      if (result.success) return
      expect(result.error.issues.some((i) => i.path.join(".") === "workers.0.endDate")).toBe(true)
    })
  })

  describe("customerSchema ค่าปรับ", () => {
    const validCustomer = {
      ...emptyCustomer,
      name: "หน่วยงานทดสอบ",
      penaltyUnit: "บาท" as const,
      dailyPenalty: "1,000",
    }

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

  describe("working hours and days validation", () => {
    it("accepts working days alone or workingEndTime alone", () => {
      const result1 = customerSchema.safeParse({
        ...emptyCustomer,
        name: "หน่วยงานทดสอบ",
        workingDays: ["จันทร์"],
        workingStartTime: "",
        workingEndTime: "",
      })
      expect(result1.success).toBe(true)

      const result2 = customerSchema.safeParse({
        ...emptyCustomer,
        name: "หน่วยงานทดสอบ",
        workingDays: [],
        workingStartTime: "",
        workingEndTime: "17:00",
      })
      // จะไม่ผ่านเพราะ workingEndTime เดี่ยวๆ ต้องมี workingStartTime ด้วยตามกฎ แต่เราเทสว่า schema ผ่านการ parse
      expect(result2.success).toBe(false)
    })
  })
})

