import { describe, expect, it } from "vitest"
import { parseDateInput, todayDate, todayInputValue, toDateInput } from "./dates"
import { ageOn, ageText, formatNationalId } from "./format"

describe("todayInputValue (วันนี้ตามเวลาไทย ไม่ขึ้นกับ timezone ของ server)", () => {
  it("06:30 น. วันที่ 2 ธ.ค. เวลาไทย = 2026-12-02 (ไม่ใช่วันของเมื่อวานแบบ UTC)", () => {
    expect(todayInputValue(new Date("2026-12-01T23:30:00.000Z"))).toBe("2026-12-02")
  })
  it("23:59 น. เวลาไทย ยังเป็นวันเดิม", () => {
    expect(todayInputValue(new Date("2026-12-02T16:59:00.000Z"))).toBe("2026-12-02")
  })
  it("todayDate เป็นเที่ยงคืน UTC ของวันไทย (ใช้กับช่อง @db.Date)", () => {
    expect(todayDate(new Date("2026-12-01T23:30:00.000Z")).toISOString()).toBe("2026-12-02T00:00:00.000Z")
  })
})

describe("parseDateInput / toDateInput (ช่อง @db.Date ไม่เลื่อนวัน)", () => {
  it("ไป-กลับได้วันเดิม", () => {
    expect(toDateInput(parseDateInput("2026-01-31"))).toBe("2026-01-31")
    expect(parseDateInput("")).toBeNull()
  })
})

describe("format", () => {
  it("formatNationalId ใส่ขีด (พิมพ์ไม่ครบก็จัดเท่าที่มี)", () => {
    expect(formatNationalId("1234567890123")).toBe("1-2345-67890-12-3")
    expect(formatNationalId("12345")).toBe("1-2345")
  })
  it("ageOn นับปีเต็ม", () => {
    expect(ageOn("2000-12-02", "2026-12-01")).toBe(25)
    expect(ageOn("2000-12-02", "2026-12-02")).toBe(26)
    expect(ageOn("", "2026-12-02")).toBeNull()
    expect(ageOn("2030-01-01", "2026-12-02")).toBeNull()
    expect(ageText("2000-12-02", "2026-12-02", " ปี")).toBe("26 ปี")
  })
})
