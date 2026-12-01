import { describe, expect, it } from "vitest"
import { csvCell, toCsv } from "./csv"
import { maskNationalId, nationalIdSearchTerm } from "./pdpa"
import { safeNextPath } from "./safe-next-path"

describe("safeNextPath (กัน open redirect หลังล็อกอิน)", () => {
  it("หน้าในเว็บผ่าน", () => {
    expect(safeNextPath("/applicants?q=1#top")).toBe("/applicants?q=1#top")
  })
  it("ลิงก์ที่พาไปเว็บอื่นกลับไปหน้าหลัก", () => {
    for (const v of ["//evil.example", "/\\evil.example", "/..//evil.example", "https://evil.example", "evil", undefined, ["/x"]]) {
      expect(safeNextPath(v)).toBe("/")
    }
  })
  it("%09 ที่ยังไม่ถูก decode เป็นแค่ path ในเว็บเดียวกัน (Next.js decode ?next= เป็นแท็บก่อนเรียก ดู test ถัดไป)", () => {
    expect(safeNextPath("/%09/evil.example").startsWith("//")).toBe(false)
  })
  it("ตัวอักษรที่เบราว์เซอร์ตัดทิ้ง (tab/ขึ้นบรรทัด) ก็ต้องไม่หลุด", () => {
    expect(safeNextPath("/\t/evil.example")).toBe("/")
    expect(safeNextPath("/\n/evil.example")).toBe("/")
  })
})

describe("csv (กันแทรกสูตร Excel)", () => {
  it("ค่าที่ขึ้นต้นด้วย = + - @ ถูกนำหน้าด้วย '", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell("+1")).toBe(`"'+1"`)
    expect(csvCell("@cmd")).toBe(`"'@cmd"`)
  })
  it("เลขบัตร/เบอร์โทรเก็บเป็นข้อความ แต่ข้อความอื่นไม่ถูกห่อเป็นสูตร", () => {
    expect(csvCell("0812345678", true)).toBe(`"=""0812345678"""`)
    expect(csvCell("=1+1", true)).toBe(`"'=1+1"`)
  })
  it("ขึ้นบรรทัดในข้อมูลไม่ทำให้แถวเลื่อน และไฟล์มี BOM", () => {
    const csv = toCsv([{ header: "ชื่อ", value: (r: { n: string }) => r.n }], [{ n: "a\nb" }])
    expect(csv.startsWith("﻿")).toBe(true)
    expect(csv).toContain(`"a b"`)
  })
})

describe("pdpa", () => {
  it("ซ่อนเลขบัตรเหลือ 3 ตัวท้าย", () => {
    expect(maskNationalId("1234567890123")).toBe("X-XXXX-XXXXX-12-3")
    expect(maskNationalId(null)).toBe("-")
  })
  it("ค้นเลขบัตรได้เฉพาะเลขครบ 13 หลัก (กันเดาทีละหลัก)", () => {
    expect(nationalIdSearchTerm("1-2345-67890-12-3")).toBe("1234567890123")
    expect(nationalIdSearchTerm("12345")).toBeNull()
    expect(nationalIdSearchTerm("สมชาย")).toBeNull()
  })
})
