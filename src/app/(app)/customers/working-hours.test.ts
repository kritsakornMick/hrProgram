import { describe, expect, it } from "vitest"
import { displayWorkingHours, formatWorkingHours, parseWorkingHours } from "./working-hours"

const time = { start: "08:00", end: "17:00" }

describe("วันและเวลาทำงาน", () => {
  it.each([
    [["ศุกร์", "จันทร์", "พุธ"], "จ.,พ.,ศ. 08:00-17:00"],
    [["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์"], "จ.-ศ. 08:00-17:00"],
    [["อาทิตย์", "เสาร์"], "ส.-อา. 08:00-17:00"],
    [["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"], "ทุกวัน 08:00-17:00"],
  ])("ติ๊ก %j บันทึกเป็น %s แล้วเปิดใหม่ได้วันครบ", (days, stored) => {
    expect(formatWorkingHours({ days, daysOther: "", ...time })).toBe(stored)
    const parsed = parseWorkingHours(stored)
    expect([...parsed.days].sort()).toEqual([...days].sort())
    expect(parsed).toMatchObject({ daysOther: "", ...time })
  })

  it.each([
    ["จ.,อ.,พ.,พฤ.,ศ.,ส.,อา. 08:00-17:00", "ทุกวัน 08:00-17:00"],
    ["จ.,อ.,พ.,พฤ.,ศ.,ส.,อา.", "ทุกวัน"],
    ["จ.-ส. 08:00-17:00", "จ.-ส. 08:00-17:00"],
    ["เสาร์เว้นเสาร์ 08:00-17:00", "เสาร์เว้นเสาร์ 08:00-17:00"],
    [null, null],
  ])("ข้อมูลเดิม %s แสดงในรายงานเป็น %s", (stored, shown) => {
    expect(displayWorkingHours(stored)).toBe(shown)
  })

  it("มีแต่วัน ไม่มีเวลา ต้องไม่หาย", () => {
    expect(formatWorkingHours({ days: ["จันทร์"], daysOther: "", start: "", end: "" })).toBe("จ.")
    expect(parseWorkingHours("จ.")).toEqual({ days: ["จันทร์"], daysOther: "", start: "", end: "" })
  })

  it("พิมพ์วันเองแบบเว้นวรรคหลังลูกน้ำ เปิดใหม่ได้ครบทุกวัน", () => {
    const stored = formatWorkingHours({ days: [], daysOther: "จ., พ., ศ.", ...time })
    expect(parseWorkingHours(stored).days).toEqual(["จันทร์", "พุธ", "ศุกร์"])
  })

  it.each(["เสาร์เว้นเสาร์", "จ., พ., เสาร์เว้นเสาร์", "จ. พ. ศ."])("ข้อความ %s ที่อ่านเป็นวันไม่ครบ ต้องคงเดิมทั้งหมด", (text) => {
    expect(parseWorkingHours(formatWorkingHours({ days: [], daysOther: text, ...time }))).toEqual({
      days: [],
      daysOther: text,
      ...time,
    })
  })

  it("ไม่มีข้อมูล = null", () => {
    expect(formatWorkingHours({ days: [], daysOther: " ", start: "", end: "" })).toBeNull()
    expect(parseWorkingHours(null)).toEqual({ days: [], daysOther: "", start: "", end: "" })
  })
})
