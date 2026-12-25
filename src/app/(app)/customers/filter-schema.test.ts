import { describe, expect, it } from "vitest"
import { customerFilterParams, customerFilterSchema, parseCustomerFilters } from "./filter-schema"

const base = { q: "", contract: "", year: "", month: "", dateField: "startDate", from: "2026-01-01", to: "2026-12-31" }

describe("ตัวกรองหน่วยงานลูกค้า", () => {
  it("รับช่วงปกติ วันเดียวกัน ใส่วันเดียว และไม่ใส่วัน", () => {
    for (const range of [{}, { to: base.from }, { from: "" }, { to: "" }, { from: "", to: "" }]) {
      expect(customerFilterSchema.safeParse({ ...base, ...range }).success).toBe(true)
    }
  })
  it("ไม่รับวันที่ไม่มีจริง และวันสลับกัน", () => {
    for (const range of [{ to: "2026-02-30" }, { from: "2027-01-01" }]) {
      expect(customerFilterSchema.safeParse({ ...base, ...range }).success).toBe(false)
    }
  })
  it("ค่าใน URL ที่ผิดรูปแบบถือว่าไม่ได้กรอง", () => {
    const filters = parseCustomerFilters({
      q: ["a", "b"],
      contract: "อื่นๆ",
      year: "abc",
      month: "13",
      dateField: "createdAt",
      from: "2026-02-30",
      expiring: "7",
    })
    expect(customerFilterParams(filters)).toEqual({})
    expect(filters.dateField).toBe("startDate")
  })
  it("แปลงไปกลับกับ URL ได้ค่าเดิม", () => {
    const params = { q: "ทดสอบ", contract: "ended", year: "2569", month: "10", dateField: "endDate", from: "2026-01-01", expiring: "45" }
    expect(customerFilterParams(parseCustomerFilters(params))).toEqual(params)
  })
})
