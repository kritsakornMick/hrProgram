import { describe, expect, it } from "vitest"
import { customerExportSchema } from "./export-schema"

const base = { dateField: "startDate", from: "2026-01-01", to: "2026-12-31" }

describe("customerExportSchema", () => {
  it("รับช่วงวันที่ปกติ และช่วงวันเดียวกัน", () => {
    expect(customerExportSchema.safeParse(base).success).toBe(true)
    expect(customerExportSchema.safeParse({ ...base, to: base.from }).success).toBe(true)
  })
  it("ไม่รับวันว่าง วันที่ไม่มีจริง วันสลับกัน และช่องวันที่อื่น", () => {
    for (const bad of [{ from: "" }, { to: "2026-02-30" }, { from: "2027-01-01" }, { dateField: "createdAt" }]) {
      expect(customerExportSchema.safeParse({ ...base, ...bad }).success).toBe(false)
    }
  })
})
