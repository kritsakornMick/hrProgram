import { describe, expect, it } from "vitest"
import { MENU, MENU_HREFS, filterMenuGroups, visibleMenuHrefs } from "./menu"
import { canEditMenu, canUseMenu, type AccessSubject, type MenuAccessMap } from "./permissions"
import { DEPARTMENT_MENUS } from "@/app/(app)/settings/departments/schema"

const hrInDept = (deptMenus: Record<string, "view" | "edit">): AccessSubject => ({
  role: "hr",
  menuAccess: deptMenus as MenuAccessMap,
})

describe("canUseMenu / canEditMenu with department permissions", () => {
  it("ผู้ใช้ไม่สังกัดฝ่ายใช้สิทธิ์ตาม role เหมือนเดิม (เห็นทุกเมนู)", () => {
    const hrNoDept: AccessSubject = { role: "hr", menuAccess: null }
    for (const href of MENU_HREFS) {
      expect(canUseMenu(hrNoDept, href)).toBe(true)
    }
    expect(canEditMenu(hrNoDept, ["hr"], "/applicants")).toBe(true)
    // role ยังเป็นตัวกำหนด: viewer ไม่สังกัดฝ่ายดูได้แต่แก้ไม่ได้
    const viewerNoDept: AccessSubject = { role: "viewer", menuAccess: null }
    expect(canUseMenu(viewerNoDept, "/applicants")).toBe(true)
    expect(canEditMenu(viewerNoDept, ["admin", "hr"], "/applicants")).toBe(false)
  })

  it("ผู้ใช้ในฝ่ายที่ยังไม่ได้ให้สิทธิ์เมนูใดเลย ไม่เห็นเมนูไหน", () => {
    const hrEmptyDept: AccessSubject = { role: "hr", menuAccess: {} }
    expect(canUseMenu(hrEmptyDept, "/applicants")).toBe(false)
    expect(canEditMenu(hrEmptyDept, ["hr"], "/applicants")).toBe(false)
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
  it("MENU มีครบทุก href ใน MENU_HREFS และไม่ซ้ำ (เมนูที่ซ่อนก็ต้องอยู่ใน MENU เพื่อให้ตั้งสิทธิ์รายฝ่ายได้)", () => {
    const hrefs = MENU.flatMap((g) => g.items.map((i) => i.href))
    expect(new Set(hrefs).size).toBe(hrefs.length)
    const ownAccess = MENU.flatMap((g) => g.items.filter((i) => !i.accessOf).map((i) => i.href))
    expect(ownAccess.sort()).toEqual([...MENU_HREFS].sort())
  })

  it("เมนูที่ซ่อนไม่แสดงในเมนู แต่ยังตั้งสิทธิ์รายฝ่ายได้", () => {
    const admin: AccessSubject = { role: "admin", menuAccess: null }
    expect(visibleMenuHrefs(admin)).not.toContain("/background-checks")
    expect(DEPARTMENT_MENUS).toContain("/background-checks")

    const hrWithAccess = hrInDept({ "/background-checks": "view" })
    expect(canUseMenu(hrWithAccess, "/background-checks")).toBe(true)
    expect(visibleMenuHrefs(hrWithAccess)).toEqual([])
  })

  it("เมนูไฟล์ TOR ใช้สิทธิ์ของหน่วยงานลูกค้า เห็นเฉพาะ admin/hr และไม่ต้องตั้งสิทธิ์แยก", () => {
    expect(visibleMenuHrefs(hrInDept({ "/customers": "view" }))).toEqual(["/customers", "/customers/tor"])
    expect(visibleMenuHrefs(hrInDept({ "/staff": "edit" }))).toEqual(["/staff"])
    expect(visibleMenuHrefs({ role: "viewer", menuAccess: null })).not.toContain("/customers/tor")
    expect(DEPARTMENT_MENUS).not.toContain("/customers/tor")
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