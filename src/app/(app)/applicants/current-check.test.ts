import { describe, expect, it } from "vitest"
import { pickCurrentCheck } from "./current-check"
import { getApplicantStatus } from "./status"

describe("pickCurrentCheck", () => {
  const interviewed = { id: 1, interviews: [{ result: "ผ่าน" }] }
  const newer = { id: 2, interviews: [] }

  it("ใช้ใบที่สัมภาษณ์แล้ว แม้มีใบใหม่กว่าที่ยังไม่สัมภาษณ์", () => {
    expect(pickCurrentCheck([newer, interviewed])).toBe(interviewed)
  })
  it("ไม่มีใบไหนสัมภาษณ์ ใช้ใบล่าสุด / ไม่มีใบเลยได้ null", () => {
    expect(pickCurrentCheck([newer, { id: 0, interviews: [] }])).toBe(newer)
    expect(pickCurrentCheck([])).toBeNull()
  })
  it("สถานะผู้สมัครไม่ย้อนกลับเป็นรอสัมภาษณ์", () => {
    const documentChecks = [
      { isComplete: true, interviews: [] },
      { isComplete: true, interviews: [{ result: "ผ่าน" }] },
    ]
    expect(getApplicantStatus({ isDraft: false, documentChecks }).label).toBe("ผ่าน")
  })
})
