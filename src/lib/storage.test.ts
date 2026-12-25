import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
  deleteUpload,
  inspectApplicantDocument,
  readUpload,
  saveApplicantDocument,
  saveAttachment,
  saveImage,
  saveTorFile,
} from "./storage"
import { checkApplicantDocumentFile, checkAttachmentFile, checkTorFile, formatBytes, MAX_TOR_FILE_BYTES } from "./upload-rules"

let dir = ""
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "hr-upload-test-"))
  process.env.UPLOAD_DIR = dir
})
afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

const pdf = () => new File([new TextEncoder().encode("%PDF-1.4\n% test\n")], "scan.pdf", { type: "application/pdf" })
const docx = () =>
  new File(
    [new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00])],
    "resume.docx",
    { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  )
const png = () =>
  new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])], "a.png", { type: "image/png" })
const webp = () =>
  new File(
    [new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x04, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])],
    "photo.webp",
    { type: "image/webp" },
  )
const gif = () => new File(["GIF89a"], "photo.gif", { type: "image/gif" })
const bmp = () => new File([new Uint8Array([0x42, 0x4d])], "photo.bmp", { type: "image/bmp" })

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
  it("บันทึก WEBP ที่เบราว์เซอร์สร้างจากรูปเอกสาร และตรวจไฟล์สำหรับ OCR ได้", async () => {
    const file = webp()
    const saved = await saveApplicantDocument(file, "applicants")
    expect(saved.ok).toBe(true)
    if (!saved.ok) return
    expect(saved.mimeType).toBe("image/webp")
    expect((await readUpload(saved.path))?.contentType).toBe("image/webp")
    const inspected = await inspectApplicantDocument(file)
    expect(inspected.ok && inspected.format).toBe("webp")
    await deleteUpload(saved.path)
  })
  it("บันทึกรูป GIF และ BMP เป็นไฟล์แนบเอกสารได้", async () => {
    const gifSaved = await saveAttachment(gif(), "document-checks/3", true)
    const bmpSaved = await saveAttachment(bmp(), "document-checks/3", true)
    expect(gifSaved.ok && gifSaved.mimeType).toBe("image/gif")
    expect(bmpSaved.ok && bmpSaved.mimeType).toBe("image/bmp")
    if (gifSaved.ok) await deleteUpload(gifSaved.path)
    if (bmpSaved.ok) await deleteUpload(bmpSaved.path)
  })
  it("บันทึกรูปถ่ายผู้สมัครไว้ในพื้นที่ไฟล์ส่วนตัวได้", async () => {
    const saved = await saveImage(png(), "applicants")
    expect(saved.ok).toBe(true)
    if (!saved.ok) return
    expect((await readUpload(saved.path))?.contentType).toBe("image/png")
    await deleteUpload(saved.path)
  })
  it("บันทึก DOCX ของผู้สมัครและอ่านกลับด้วย MIME ที่ถูกต้อง", async () => {
    const saved = await saveApplicantDocument(docx(), "applicants")
    expect(saved.ok).toBe(true)
    if (!saved.ok) return
    expect(saved.mimeType).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    expect((await readUpload(saved.path))?.contentType).toBe(saved.mimeType)
    await deleteUpload(saved.path)
  })
  it("บันทึก DOCX เป็นเอกสารแนบในการตรวจเอกสารได้", async () => {
    const saved = await saveAttachment(docx(), "document-checks/4", true)
    expect(saved.ok).toBe(true)
    if (!saved.ok) return
    expect(saved.mimeType).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
    await deleteUpload(saved.path)
  })
  it("ปฏิเสธ DOCX ปลอมที่ไม่มี ZIP signature", async () => {
    const fake = new File(["not a zip"], "resume.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    })
    expect((await saveApplicantDocument(fake, "applicants")).ok).toBe(false)
  })
  it("อ่านไฟล์ได้เฉพาะใต้โฟลเดอร์ที่ระบุ", async () => {
    await mkdir(path.join(dir, "applicants"), { recursive: true })
    const fixture = Buffer.from([0xff, 0xd8, 0xff])
    await writeFile(path.join(dir, "applicants", "a.jpg"), fixture)

    expect(await readUpload("applicants/a.jpg", "applicants")).toEqual({
      data: fixture,
      contentType: "image/jpeg",
    })
    expect(await readUpload("applicants/a.jpg", "app")).toBeNull()
    expect(await readUpload("staff/../applicants/a.jpg", "staff")).toBeNull()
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
    expect(checkAttachmentFile(docx(), true)).toBeNull()
    expect(checkAttachmentFile(docx(), false)).not.toBeNull()
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" })
    expect(checkAttachmentFile(big, false)).toBeNull()
    const bigPdf = new File([new Uint8Array(6 * 1024 * 1024)], "big.pdf", { type: "application/pdf" })
    expect(checkAttachmentFile(bigPdf, true)).not.toBeNull()
  })
  it("รับไฟล์รูปภาพ, PDF และ DOCX สำหรับเอกสารผู้สมัคร ไม่เกิน 5 MB", () => {
    expect(checkApplicantDocumentFile(pdf())).toBeNull()
    expect(checkApplicantDocumentFile(docx())).toBeNull()
    expect(checkApplicantDocumentFile(webp())).toBeNull()
    expect(checkApplicantDocumentFile(gif())).toBeNull()
    expect(checkApplicantDocumentFile(bmp())).toBeNull()
    expect(checkApplicantDocumentFile(new File(["x"], "notes.txt", { type: "text/plain" }))).not.toBeNull()
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "resume.pdf", { type: "application/pdf" })
    expect(checkApplicantDocumentFile(big)).not.toBeNull()
  })
  it("formatBytes", () => {
    expect(formatBytes(1536 * 1024)).toBe("1.5 MB")
    expect(formatBytes(300 * 1024)).toBe("300 KB")
  })
})

describe("ไฟล์ TOR", () => {
  const word = () => new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04]), "word/document.xml"], "งาน.docx")

  it("รับรูปและ DOCX จริง ไม่รับ ZIP ที่เปลี่ยนนามสกุล", async () => {
    expect((await saveTorFile(png(), "customer-tor/1")).ok).toBe(true)
    expect((await saveTorFile(word(), "customer-tor/1")).ok).toBe(true)
    expect((await saveTorFile(docx(), "customer-tor/1")).ok).toBe(false)
  })
  it("รับได้ถึง 20 MB พอดี เกินแล้วบอกเป็นภาษาไทย", async () => {
    const sized = (bytes: number) => new File([new Uint8Array(bytes)], "a.pdf", { type: "application/pdf" })
    expect(checkTorFile(sized(MAX_TOR_FILE_BYTES))).toBeNull()
    expect(checkTorFile(sized(MAX_TOR_FILE_BYTES + 1))).toBe("ไฟล์ต้องมีขนาดไม่เกิน 20 MB")
    expect(await saveTorFile(sized(MAX_TOR_FILE_BYTES + 1), "customer-tor/1")).toEqual({
      ok: false,
      error: "ไฟล์ต้องมีขนาดไม่เกิน 20 MB",
    })
    expect(checkTorFile(new File(["x"], "a.xlsx"))).toContain("รองรับเฉพาะไฟล์ PDF, DOCX")
  })
})
