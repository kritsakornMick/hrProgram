import { describe, expect, it } from "vitest"
import {
  isValidInt4Id,
  isValidThaiNationalId,
  optionalDate,
  optionalDateInput,
  optionalDecimal,
  optionalIdString,
  optionalInteger,
  parseId,
  requiredDate,
  toDecimal,
} from "./validators"

describe("isValidThaiNationalId", () => {
  it("รับเลขที่ checksum ถูก", () => {
    // 1-1037-02009-55-? คำนวณหลักสุดท้ายตามสูตร
    const base = "110370200955"
    const sum = [...base].reduce((acc, d, i) => acc + Number(d) * (13 - i), 0)
    expect(isValidThaiNationalId(base + String((11 - (sum % 11)) % 10))).toBe(true)
  })
  it("ไม่รับ checksum ผิด / ไม่ครบ 13 หลัก / มีตัวอักษร", () => {
    expect(isValidThaiNationalId("1103702009550")).toBe(false)
    expect(isValidThaiNationalId("110370200955")).toBe(false)
    expect(isValidThaiNationalId("11037020095a1")).toBe(false)
  })
})

describe("isValidInt4Id / parseId (กัน Prisma error 500 จาก id เกินช่วง int4)", () => {
  it("ช่วงที่ถูกต้อง", () => {
    expect(isValidInt4Id(1)).toBe(true)
    expect(isValidInt4Id(2_147_483_647)).toBe(true)
  })
  it("นอกช่วงหรือไม่ใช่จำนวนเต็ม", () => {
    for (const v of [0, -1, 2_147_483_648, 1.5, Number.NaN]) expect(isValidInt4Id(v)).toBe(false)
  })
  it("parseId รับเฉพาะตัวเลขล้วน", () => {
    expect(parseId("12")).toBe(12)
    expect(parseId(" 12 ")).toBe(12)
    expect(parseId(12)).toBe(12)
    for (const v of ["", "abc", "1e3", "-1", "0", "99999999999", "1.5", undefined, null, ["1"]]) {
      expect(parseId(v)).toBeNull()
    }
  })
})

describe("schema helpers", () => {
  it("optionalIdString", () => {
    const s = optionalIdString()
    expect(s.safeParse("").success).toBe(true)
    expect(s.safeParse("5").success).toBe(true)
    expect(s.safeParse("abc").success).toBe(false)
    expect(s.safeParse("99999999999").success).toBe(false)
  })
  it("optionalDecimal ตามขนาด Decimal(p,s) และรับลูกน้ำ", () => {
    const money = optionalDecimal(12, 2)
    expect(money.safeParse("15,000.50").success).toBe(true)
    expect(money.safeParse("-5").success).toBe(false)
    expect(money.safeParse("1.234").success).toBe(false)
    expect(money.safeParse("1234567890123").success).toBe(false)
    expect(toDecimal("15,000.50")).toBe("15000.50")
    expect(toDecimal("")).toBeNull()
  })
  it("optionalInteger ไม่ติดลบและไม่เกินค่าสูงสุด", () => {
    const n = optionalInteger(100)
    expect(n.safeParse("").success).toBe(true)
    expect(n.safeParse("100").success).toBe(true)
    expect(n.safeParse("101").success).toBe(false)
    expect(n.safeParse("-1").success).toBe(false)
  })
  it("ช่องวันที่ทุกแบบไม่รับปีที่กรอกผิด (เช่น พ.ศ. 2569 ถูกเก็บเป็น ค.ศ.)", () => {
    for (const s of [optionalDate, optionalDateInput, requiredDate("วันที่")]) {
      expect(s.safeParse("2026-01-15").success).toBe(true)
      expect(s.safeParse("1900-01-01").success).toBe(true)
      for (const v of ["2569-01-15", "0026-01-15", "1899-12-31", "2200-01-01"]) {
        const result = s.safeParse(v)
        expect(result.success).toBe(false)
        expect(result.error?.issues[0].message).toContain("พ.ศ.")
      }
    }
  })
  it("requiredDate ไม่รับวันที่ไม่มีจริง", () => {
    const d = requiredDate("วันที่")
    expect(d.safeParse("2569-02-29").success).toBe(false)
    expect(d.safeParse("2026-02-29").success).toBe(false)
    expect(d.safeParse("2028-02-29").success).toBe(true)
    expect(d.safeParse("").success).toBe(false)
  })
})
