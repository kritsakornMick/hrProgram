import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { deleteUpload, readUpload, saveAttachment, saveImage } from "./storage"
import { checkAttachmentFile, formatBytes } from "./upload-rules"

let dir = ""
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "hr-upload-test-"))
  process.env.UPLOAD_DIR = dir
})
afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

const pdf = () => new File([new TextEncoder().encode("%PDF-1.4\n% test\n")], "scan.pdf", { type: "application/pdf" })
const png = () =>
  new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])], "a.png", { type: "image/png" })

describe("storage (ตรวจชนิดไฟล์จากเนื้อไฟล์จริง)", () => {
  it("รับ PDF เฉพาะช่องที่อนุญาต และอ่านกลับได้เป็น application/pdf", async () => {
    const saved = await saveAttachment(pdf(), "document-checks/1", true)
    expect(saved.ok).toBe(true)
    if (!saved.ok) return
    expect(saved.mimeType).toBe("application/pdf")
    expect((await readUpload(saved.path))?.contentType).toBe("application/pdf")
    await deleteUpload(saved.path)
    expect(await readUpload(saved.path)).toBeNull()
  })
  it("ช่องรูปถ่ายไม่รับ PDF และรูปพนักงาน (saveImage) ไม่รับ PDF", async () => {
    expect((await saveAttachment(pdf(), "document-checks/1", false)).ok).toBe(false)
    expect((await saveImage(pdf(), "staff/1")).ok).toBe(false)
  })
  it("ไฟล์ปลอมนามสกุล (ข้อความแต่ตั้งชื่อ .pdf) ไม่รับ", async () => {
    const fake = new File(["<script>alert(1)</script>"], "x.pdf", { type: "application/pdf" })
    expect((await saveAttachment(fake, "document-checks/1", true)).ok).toBe(false)
  })
  it("รูปจริงรับได้", async () => {
    const saved = await saveAttachment(png(), "document-checks/2", true)
    expect(saved.ok && saved.mimeType).toBe("image/png")
  })
  it("path ที่พยายามออกนอกโฟลเดอร์อัปโหลดอ่านไม่ได้", async () => {
    expect(await readUpload("../secret.pdf")).toBeNull()
    expect(await readUpload("/etc/passwd")).toBeNull()
  })
})

describe("upload-rules (ตรวจฝั่ง browser)", () => {
  it("PDF ได้เฉพาะช่องที่อนุญาต รูปใหญ่ยังรับเพราะจะถูกย่อก่อนส่ง", () => {
    expect(checkAttachmentFile(pdf(), true)).toBeNull()
    expect(checkAttachmentFile(pdf(), false)).not.toBeNull()
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" })
    expect(checkAttachmentFile(big, false)).toBeNull()
    const bigPdf = new File([new Uint8Array(6 * 1024 * 1024)], "big.pdf", { type: "application/pdf" })
    expect(checkAttachmentFile(bigPdf, true)).not.toBeNull()
  })
  it("formatBytes", () => {
    expect(formatBytes(1536 * 1024)).toBe("1.5 MB")
    expect(formatBytes(300 * 1024)).toBe("300 KB")
  })
})
