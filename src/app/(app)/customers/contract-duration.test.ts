import { describe, expect, it } from "vitest"
import { formatContractDuration } from "./contract-duration"

describe("formatContractDuration", () => {
  it.each([
    ["2026-01-01", "2026-12-31", "1 ปี 0 เดือน"],
    ["2026-01-01", "2026-06-30", "0 ปี 6 เดือน"],
    ["2026-10-01", "2028-09-30", "2 ปี 0 เดือน"],
    ["2028-03-01", "2029-02-28", "1 ปี 0 เดือน"],
    ["2026-01-15", "2026-03-19", "0 ปี 2 เดือน 5 วัน"],
    ["2026-01-01", "2026-01-01", "0 ปี 0 เดือน 1 วัน"],
  ])("%s ถึง %s = %s", (start, end, expected) => {
    expect(formatContractDuration(start, end)).toBe(expected)
  })

  it("วันสิ้นสุดก่อนวันเริ่ม หรือกรอกไม่ครบ", () => {
    expect(formatContractDuration("2026-02-01", "2026-01-31")).toBe("ไม่สามารถคำนวณได้")
    expect(formatContractDuration("2026-02-01", "")).toBe("กรุณากรอกวันเริ่มงานและวันสิ้นสุดงาน")
  })
})
