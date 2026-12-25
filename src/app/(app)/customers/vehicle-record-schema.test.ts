import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { checkRegistrationFile, removedPhotoIdsSchema, vehicleAccidentSchema } from "./vehicle-record-schema"

const accident = { occurredAt: "2026-12-20", location: "", driverName: "", description: "กันชนหน้าแตก" }

function errorFields(input: typeof accident) {
  const parsed = vehicleAccidentSchema.safeParse(input)
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join("."))
}

describe("vehicleAccidentSchema", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // 25 ธ.ค. 2026 เวลา 01:00 น. ตามเวลาไทย (UTC ยังเป็นวันที่ 24)
    vi.setSystemTime(new Date("2026-12-24T18:00:00Z"))
  })
  afterEach(() => vi.useRealTimers())

  it("สถานที่และผู้ขับขี่เว้นว่างได้", () => {
    expect(errorFields(accident)).toEqual([])
  })

  it("ต้องมีวันที่และรายละเอียด", () => {
    expect(errorFields({ ...accident, occurredAt: "", description: "  " })).toEqual(
      expect.arrayContaining(["occurredAt", "description"]),
    )
  })

  it("วันนี้ตามเวลาไทยใช้ได้ แต่พรุ่งนี้ใช้ไม่ได้", () => {
    expect(errorFields({ ...accident, occurredAt: "2026-12-25" })).toEqual([])
    expect(errorFields({ ...accident, occurredAt: "2026-12-26" })).toEqual(["occurredAt"])
  })
})

describe("ไฟล์ของรถ", () => {
  it("สำเนาทะเบียนรับรูปและ PDF ไม่รับ DOCX หรือชนิดอื่น", () => {
    expect(checkRegistrationFile(new File(["x"], "a.jpg", { type: "image/jpeg" }))).toBeNull()
    expect(checkRegistrationFile(new File(["x"], "a.pdf", { type: "application/pdf" }))).toBeNull()
    expect(checkRegistrationFile(new File(["x"], "a.docx"))).toContain("หรือ PDF")
    const message = checkRegistrationFile(new File(["x"], "a.txt", { type: "text/plain" }))
    expect(message).toContain("หรือ PDF")
    expect(message).not.toContain("DOCX")
  })

  it("รายการรูปที่ลบต้องเป็นรหัสที่ถูกต้อง", () => {
    expect(removedPhotoIdsSchema.safeParse([1, 2]).success).toBe(true)
    expect(removedPhotoIdsSchema.safeParse(["1"]).success).toBe(false)
    expect(removedPhotoIdsSchema.safeParse([-1]).success).toBe(false)
  })
})
