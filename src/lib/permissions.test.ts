import { describe, expect, it } from "vitest"
import { MENU, MENU_HREFS, filterMenuGroups, visibleMenuHrefs } from "./menu"
import { canEditMenu, canUseMenu, type AccessSubject, type MenuAccessMap } from "./permissions"

const hrInDept = (deptMenus: Record<string, "view" | "edit">): AccessSubject => ({
  role: "hr",
  menuAccess: deptMenus as MenuAccessMap,
})

describe("canUseMenu / canEditMenu with department permissions", () => {
  it("ผู้ใช้ไม่สังกัดฝ่ายใช้สิทธิ์ตาม role เหมือนเดิม (เห็นทุกเมนู)", () => {
    const hrNoDept: AccessSubject = { role: "hr", menuAccess: {} }
    expect(canUseMenu(hrNoDept, "/applicants")).toBe(false)
    expect(canEditMenu(hrNoDept, ["hr"], "/applicants")).toBe(false)
  })

  it("admin ไม่ถูกจำกัดด้วยฝ่าย", () => {
    const admin: AccessSubject = { role: "admin", menuAccess: {} }
    expect(canUseMenu(admin, "/customers")).toBe(true)
    expect(canEditMenu(admin, ["admin"], "/customers")).toBe(true)
  })

  it("ผู้ใช้ในฝ่าย: เมนูที่ไม่ได้ตั้ง = ไม่เห็น, view ดูได้แต่แก้ไม่ได้, edit แก้ได้", () => {
    const user = hrInDept({ "/applicants": "view", "/interviews": "edit" })
    expect(canUseMenu(user, "/applicants")).toBe(true)
    expect(canEditMenu(user, ["hr"], "/applicants")).toBe(false)

    expect(canUseMenu(user, "/interviews")).toBe(true)
    expect(canEditMenu(user, ["hr"], "/interviews")).toBe(true)

    expect(canUseMenu(user, "/customers")).toBe(false)
    expect(canEditMenu(user, ["hr"], "/customers")).toBe(false)
  })

  it("ฝ่ายไม่เพิ่มสิทธิ์เกิน role: viewer ในฝ่ายที่ให้ edit ก็ยังแก้ไม่ได้", () => {
    const viewerInEditDept: AccessSubject = {
      role: "viewer",
      menuAccess: { "/applicants": "edit" } as MenuAccessMap,
    }
    expect(canUseMenu(viewerInEditDept, "/applicants")).toBe(true)
    expect(canEditMenu(viewerInEditDept, ["hr"], "/applicants")).toBe(false)
  })
})

describe("visibleMenuHrefs / filterMenuGroups", () => {
  it("MENU ใช้ href ไม่ซ้ำและอยู่ใน MENU_HREFS", () => {
    const hrefs = MENU.flatMap((g) => g.items.map((i) => i.href))
    const allowed = new Set<string>(MENU_HREFS)
    expect(new Set(hrefs).size).toBe(hrefs.length)
    for (const href of hrefs) {
      expect(allowed.has(href)).toBe(true)
    }
  })

  it("กลุ่มตั้งค่าระบบ เห็นเฉพาะ admin", () => {
    const hr = hrInDept({ "/settings/users": "edit" })
    expect(visibleMenuHrefs(hr)).not.toContain("/settings/users")

    const admin: AccessSubject = { role: "admin", menuAccess: {} }
    expect(visibleMenuHrefs(admin)).toContain("/settings/users")
  })

  it("ผู้ใช้ในฝ่ายเห็นเฉพาะเมนูที่ตั้งไว้ และกลุ่มที่ว่างถูกตัดออก", () => {
    const user = hrInDept({ "/documents": "view" })
    const visible = visibleMenuHrefs(user)
    expect(visible).toEqual(["/documents"])

    const groups = filterMenuGroups(MENU, visible)
    expect(groups.map((g) => g.key)).toEqual(["documents"])
  })
})