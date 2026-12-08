import { describe, expect, it } from "vitest"
import { areValidUploadPathSegments } from "./upload-path"

const uuid = "10000000-0000-4000-8000-000000000001"

describe("areValidUploadPathSegments", () => {
  it.each([
    { segments: ["staff", "../applicants/a.jpg"] },
    { segments: ["staff", ".."] },
    { segments: ["staff", "."] },
    { segments: ["staff", "..\\a"] },
    { segments: ["staff", "a/b.jpg"] },
    { segments: ["staff", ""] },
    { segments: [] },
  ])("ปฏิเสธ path ที่ไม่ถูกต้อง $segments", ({ segments }) => {
    expect(areValidUploadPathSegments(segments)).toBe(false)
  })

  it.each([
    { segments: ["staff", "12", uuid + ".jpg"] },
    { segments: ["document-checks", uuid + ".pdf"] },
    { segments: ["document-checks", "12", uuid + ".docx"] },
    { segments: ["applicants", uuid + ".webp"] },
    { segments: ["public-applications", uuid + ".png"] },
  ])("รับ path ที่ระบบสร้าง $segments", ({ segments }) => {
    expect(areValidUploadPathSegments(segments)).toBe(true)
  })
})
