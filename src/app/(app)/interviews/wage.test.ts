import { describe, expect, it } from "vitest"
import { interviewSchema, emptyInterview } from "./schema"
import { allowancesText, wageUnitShort, wageUnitText } from "./wage"

describe("wageUnitText / wageUnitShort", () => {
  it("แปลงประเภทค่าจ้างเป็นหน่วย", () => {
    expect(wageUnitText("รายวัน")).toBe("ต่อวัน")
    expect(wageUnitText("รายเดือน")).toBe("ต่อเดือน")
    expect(wageUnitText(null)).toBe("")
    expect(wageUnitShort("รายเดือน")).toBe("/เดือน")
    expect(wageUnitShort("")).toBe("")
  })
})

describe("allowancesText", () => {
  it("รวมหลายรายการเป็นประโยคเดียว", () => {
    expect(
      allowancesText([
        { name: "ค่าครองชีพ", amount: "1000", unit: "ต่อเดือน" },
        { name: "ค่าตำแหน่ง", amount: "500.50", unit: "ต่อเดือน" },
        { name: "ค่าเดินทาง", amount: "50", unit: null },
      ]),
    ).toBe("ค่าครองชีพ 1,000 บาทต่อเดือน ค่าตำแหน่ง 500.5 บาทต่อเดือน และค่าเดินทาง 50 บาท")
  })

  it("รายการเดียวไม่มีคำว่า และ", () => {
    expect(allowancesText([{ name: "ค่าอาหาร", amount: "30", unit: "ต่อวัน" }])).toBe("ค่าอาหาร 30 บาทต่อวัน")
    expect(allowancesText([])).toBe("")
  })
})

describe("interviewSchema: ค่าจ้างและเงินได้อื่น ๆ", () => {
  const base = { ...emptyInterview, documentCheckId: "1" }

  it("รับประเภทค่าจ้างที่กำหนดเท่านั้น", () => {
    expect(interviewSchema.safeParse({ ...base, wageType: "รายวัน" }).success).toBe(true)
    expect(interviewSchema.safeParse({ ...base, wageType: "รายปี" }).success).toBe(false)
  })

  it("เงินได้อื่น ๆ ต้องมีชื่อและจำนวนเงินที่ถูกต้อง", () => {
    const ok = { name: "ค่าครองชีพ", amount: "1000", unit: "ต่อเดือน" }
    expect(interviewSchema.safeParse({ ...base, allowances: [ok] }).success).toBe(true)
    expect(interviewSchema.safeParse({ ...base, allowances: [{ ...ok, name: " " }] }).success).toBe(false)
    expect(interviewSchema.safeParse({ ...base, allowances: [{ ...ok, amount: "-5" }] }).success).toBe(false)
    expect(interviewSchema.safeParse({ ...base, allowances: [{ ...ok, unit: "ต่อปี" }] }).success).toBe(false)
  })

  it("จำกัดจำนวนรายการ", () => {
    const many = Array.from({ length: 21 }, () => ({ name: "ค่าอาหาร", amount: "1", unit: "" }))
    expect(interviewSchema.safeParse({ ...base, allowances: many }).success).toBe(false)
  })
})
