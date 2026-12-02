import { beforeAll, describe, expect, it } from "vitest"
import { emptyApplicant } from "@/app/(app)/applicants/schema"
import { takeRateLimit } from "@/lib/rate-limit"
import { emptyPublicApply, publicApplySchema, toApplicantFields } from "./schema"
import { createUploadToken, readUploadToken } from "./upload-token"

beforeAll(() => {
  process.env.BETTER_AUTH_SECRET ??= "test-secret-for-upload-token"
})

describe("บัตรผ่านส่งไฟล์แนบ (upload-token)", () => {
  const now = Date.UTC(2026, 11, 2, 10)

  it("สร้างแล้วอ่านกลับได้เลขที่แบบตรวจเดิม", () => {
    expect(readUploadToken(createUploadToken(42, now), now + 1000)).toBe(42)
  })
  it("แก้เลขที่แบบตรวจในบัตรผ่าน = ใช้ไม่ได้ (ลายเซ็นไม่ตรง)", () => {
    const token = createUploadToken(42, now)
    expect(readUploadToken(token.replace(/^42\./, "43."), now)).toBeNull()
  })
  it("หมดอายุหลัง 30 นาที", () => {
    expect(readUploadToken(createUploadToken(42, now), now + 31 * 60 * 1000)).toBeNull()
  })
  it("ค่าแปลกๆ = ใช้ไม่ได้", () => {
    expect(readUploadToken("abc", now)).toBeNull()
    expect(readUploadToken(undefined, now)).toBeNull()
    expect(readUploadToken("1.2." + "x".repeat(43), now)).toBeNull()
  })
})

describe("จำกัดจำนวนครั้ง (rate-limit)", () => {
  it("ครบจำนวนแล้วปฏิเสธ จนกว่าจะพ้นช่วงเวลา", () => {
    const key = `test:${Math.random()}`
    expect(takeRateLimit(key, 2, 1000, 0)).toBe(true)
    expect(takeRateLimit(key, 2, 1000, 10)).toBe(true)
    expect(takeRateLimit(key, 2, 1000, 20)).toBe(false)
    expect(takeRateLimit(key, 2, 1000, 1500)).toBe(true)
  })
})

describe("กติกาหน้าสมัครงาน (publicApplySchema)", () => {
  const valid = {
    ...emptyPublicApply,
    appliedAt: "2026-12-02",
    position: "ธุรการ",
    titleTh: "นาย",
    firstNameTh: "ทดสอบ",
    lastNameTh: "ระบบ",
    nationalId: "1234567890121",
    subdistrict: "ตำบลตัวอย่าง",
    district: "อำเภอตัวอย่าง",
    province: "นนทบุรี",
    mobilePhone: "0800000000",
    educationLevel: "ม.6",
    emergencyContactRelation: "บิดา",
    consentCriminalCheck: "ยินยอม",
    consentHealthCheck: "ยินยอม",
    consentIdentity: "ยินยอม",
    consentReference: "ไม่ยินยอม",
    certify: true,
  }

  it("กรอกครบผ่าน", () => {
    expect(publicApplySchema.safeParse(valid).success).toBe(true)
  })
  it("ไม่ติ๊กรับรอง หรือไม่เลือกความยินยอม = ไม่ผ่าน", () => {
    const result = publicApplySchema.safeParse({ ...valid, certify: false, consentReference: "" })
    expect(result.success).toBe(false)
    const paths = result.error?.issues.map((i) => i.path[0])
    expect(paths).toContain("certify")
    expect(paths).toContain("consentReference")
  })
  it("ใช้ช่องบังคับชุดเดียวกับใบสมัครในระบบ (เช่น เบอร์มือถือ)", () => {
    const result = publicApplySchema.safeParse({ ...valid, mobilePhone: "" })
    expect(result.error?.issues.map((i) => i.path[0])).toContain("mobilePhone")
  })
  it("toApplicantFields ตัดช่องของหน้าสาธารณะออก เหลือเฉพาะช่องใบสมัคร", () => {
    const fields = toApplicantFields({ ...valid, website: "" })
    expect(Object.keys(fields).sort()).toEqual(Object.keys(emptyApplicant).sort())
  })
})
