import { describe, expect, it } from "vitest"
import { ACTION_LABELS, entityHref, formatDetail } from "./labels"

describe("audit log labels", () => {
  it("แสดงชื่อไทยของเหตุการณ์ยืนยันตัวตน", () => {
    expect(ACTION_LABELS.login).toBe("เข้าสู่ระบบ")
    expect(ACTION_LABELS.login_failed).toBe("เข้าสู่ระบบไม่สำเร็จ")
    expect(ACTION_LABELS.logout).toBe("ออกจากระบบ")
  })
  it("ลิงก์ไปข้อมูลที่ถูกกระทำ", () => {
    expect(entityHref("applicant", "12")).toBe("/applicants/12/edit")
    expect(entityHref("user", "abc_DEF-1")).toBe("/settings/users/abc_DEF-1/edit")
  })
  it("ไม่มีลิงก์เมื่อไม่มีเลขที่ ไม่รู้จักประเภท หรือเลขที่มีอักขระแปลก", () => {
    expect(entityHref("applicant", null)).toBeNull()
    expect(entityHref("insured_report", "list")).toBeNull()
    expect(entityHref("applicant", "../../x")).toBeNull()
  })
  it("รายละเอียดเป็นข้อความสั้น", () => {
    expect(formatDetail({ role: "viewer", previousRole: "hr" })).toBe("role: viewer · previousRole: hr")
    expect(formatDetail(null)).toBe("")
    expect(formatDetail([1, 2])).toBe("")
  })
})
