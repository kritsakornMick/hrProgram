import { describe, expect, it } from "vitest"
import { filterMenuGroups, MENU, MENU_HREFS, visibleMenuHrefs } from "./menu"
import { type AccessSubject, canEditMenu, canUseMenu, departmentLevel, HR_ROLES } from "./permissions"

const noDepartment = (role: AccessSubject["role"]): AccessSubject => ({ role, menuAccess: null })
const marketing: AccessSubject = { role: "hr", menuAccess: { "/customers": "edit", "/reports/applicants": "view" } }

describe("departmentLevel / canUseMenu", () => {
  it("ผู้ใช้ไม่สังกัดฝ่ายใช้สิทธิ์ตาม role เหมือนเดิม (เห็นทุกเมนู)", () => {
    for (const role of ["admin", "hr", "viewer"] as const) {
      expect(canUseMenu(noDepartment(role), "/applicants", "edit")).toBe(true)
    }
  })

  it("admin ไม่ถูกจำกัดด้วยฝ่าย", () => {
    expect(departmentLevel({ role: "admin", menuAccess: {} }, "/applicants")).toBe("edit")
  })

  it("ผู้ใช้ในฝ่าย: เมนูที่ไม่ได้ตั้ง = ไม่เห็น, view ดูได้แต่แก้ไม่ได้, edit แก้ได้", () => {
    expect(canUseMenu(marketing, "/applicants")).toBe(false)
    expect(canUseMenu(marketing, "/reports/applicants")).toBe(true)
    expect(canUseMenu(marketing, "/reports/applicants", "edit")).toBe(false)
    expect(canUseMenu(marketing, "/customers", "edit")).toBe(true)
  })

  it("ฝ่ายไม่เพิ่มสิทธิ์เกิน role: viewer ในฝ่ายที่ให้ edit ก็ยังแก้ไม่ได้", () => {
    const viewer: AccessSubject = { role: "viewer", menuAccess: { "/customers": "edit" } }
    expect(canEditMenu(viewer, HR_ROLES, "/customers")).toBe(false)
    expect(canEditMenu(marketing, HR_ROLES, "/customers")).toBe(true)
    expect(canEditMenu(marketing, HR_ROLES, "/reports/applicants")).toBe(false)
  })
})

describe("visibleMenuHrefs / filterMenuGroups", () => {
  it("MENU ใช้ href ครบตาม MENU_HREFS ไม่ซ้ำ", () => {
    const hrefs = MENU.flatMap((g) => g.items.map((i) => i.href))
    expect(new Set(hrefs).size).toBe(hrefs.length)
    expect([...hrefs].sort()).toEqual([...MENU_HREFS].sort())
  })

  it("กลุ่มตั้งค่าระบบเห็นเฉพาะ admin", () => {
    expect(visibleMenuHrefs(noDepartment("admin"))).toContain("/settings/departments")
    expect(visibleMenuHrefs(noDepartment("hr"))).not.toContain("/settings/users")
  })

  it("ผู้ใช้ในฝ่ายเห็นเฉพาะเมนูที่ตั้งไว้ และกลุ่มที่ว่างถูกตัดออก", () => {
    const visible = visibleMenuHrefs(marketing)
    expect(visible).toEqual(["/customers", "/reports/applicants"])
    expect(filterMenuGroups(MENU, visible).map((g) => g.key)).toEqual(["master", "reports"])
  })
})
