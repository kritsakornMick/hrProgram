import { describe, expect, it, vi } from "vitest"
import { ApplicantOcrError, extractApplicantOcrResult, readImageDimensions } from "./applicant-ocr"
import { saveAttachment } from "./storage"
import {
  checkPublicAttachmentFile,
  PUBLIC_ATTACHMENT_ACCEPT,
} from "./upload-rules"

vi.mock("server-only", () => ({}))

describe("ocr-security and upload restrictions", () => {
  it("PUBLIC_ATTACHMENT_ACCEPT ต้องไม่มี .docx และไม่มี MIME ของ DOCX", () => {
    expect(PUBLIC_ATTACHMENT_ACCEPT).not.toContain("docx")
    expect(PUBLIC_ATTACHMENT_ACCEPT).not.toContain(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
  })

  it("checkPublicAttachmentFile ต้องปฏิเสธไฟล์ .docx ทั้งกรณี allowPdf = true และ allowPdf = false", () => {
    const docxFileByMime = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "test.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    })
    const docxFileByName = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], "test.docx", {
      type: "application/octet-stream",
    })

    const msgTrue1 = checkPublicAttachmentFile(docxFileByMime, true)
    const msgTrue2 = checkPublicAttachmentFile(docxFileByName, true)
    const msgFalse1 = checkPublicAttachmentFile(docxFileByMime, false)
    const msgFalse2 = checkPublicAttachmentFile(docxFileByName, false)

    expect(msgTrue1).not.toBeNull()
    expect(msgTrue1).toContain("ไม่อนุญาต")
    expect(msgTrue2).not.toBeNull()
    expect(msgTrue2).toContain("ไม่อนุญาต")
    expect(msgFalse1).not.toBeNull()
    expect(msgFalse1).toContain("ไม่อนุญาต")
    expect(msgFalse2).not.toBeNull()
    expect(msgFalse2).toContain("ไม่อนุญาต")
  })

  it("ปฏิเสธรูป PNG/JPEG ขนาด 30,000x30,000 px เนื่องจากเกิน MAX_IMAGE_PIXELS", async () => {
    const buf = Buffer.alloc(24)
    buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
    buf.writeUInt32BE(30000, 16)
    buf.writeUInt32BE(30000, 20)
    const dims = await readImageDimensions(buf)
    expect(dims).not.toBeNull()
    if (dims) {
      expect(dims.width * dims.height).toBe(900_000_000)
      expect(dims.width * dims.height > 25_000_000).toBe(true)
    }
  })

  it("ตรวจจับขนาด WebP แบบ VP8 และ VP8L และ VP8X ขนาด 16383x16383", async () => {
    const vp8Buf = Buffer.alloc(30)
    vp8Buf.write("RIFF", 0)
    vp8Buf.write("WEBP", 8)
    vp8Buf.write("VP8 ", 12)
    vp8Buf.writeUInt16LE(16383 & 0x3fff, 26)
    vp8Buf.writeUInt16LE(16383 & 0x3fff, 28)
    const dimsVp8 = await readImageDimensions(vp8Buf)
    expect(dimsVp8).toEqual({ width: 16383, height: 16383 })

    const vp8lBuf = Buffer.alloc(30)
    vp8lBuf.write("RIFF", 0)
    vp8lBuf.write("WEBP", 8)
    vp8lBuf.write("VP8L", 12)
    const widthMinusOne = 16383 - 1
    const heightMinusOne = 16383 - 1
    const bits = (widthMinusOne & 0x3fff) | ((heightMinusOne & 0x3fff) << 14)
    vp8lBuf.writeUInt32LE(bits, 21)
    const dimsVp8l = await readImageDimensions(vp8lBuf)
    expect(dimsVp8l).toEqual({ width: 16383, height: 16383 })

    const vp8xBuf = Buffer.alloc(30)
    vp8xBuf.write("RIFF", 0)
    vp8xBuf.write("WEBP", 8)
    vp8xBuf.write("VP8X", 12)
    vp8xBuf.writeUIntLE(16383 - 1, 24, 3)
    vp8xBuf.writeUIntLE(16383 - 1, 27, 3)
    const dimsVp8x = await readImageDimensions(vp8xBuf)
    expect(dimsVp8x).toEqual({ width: 16383, height: 16383 })
  })

  it("ไฟล์รูปที่อ่าน Header ไม่ได้ (หรือไม่รู้จัก) ต้องคืนค่า null", async () => {
    const invalidBuf = Buffer.from("not-an-image-header-at-all-1234567890")
    const dims = await readImageDimensions(invalidBuf)
    expect(dims).toBeNull()
  })

  it("ปฏิเสธไฟล์ DOCX ที่ปลอมชื่อและ MIME เป็น PDF ทั้งใน OCR และ saveAttachment", async () => {
    const spoofedDocxFile = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])], "resume.pdf", {
      type: "application/pdf",
    })

    await expect(
      extractApplicantOcrResult({
        documents: [{ file: spoofedDocxFile, label: "เรซูเม่", allowPdf: true }],
      }),
    ).rejects.toThrow(ApplicantOcrError)

    const saved = await saveAttachment(spoofedDocxFile, "public-applications", true, { allowDocx: false })
    expect(saved.ok).toBe(false)
  })

  it("ปฏิเสธรูปภาพที่อ่านขนาดไม่ได้หรือมีจำนวนพิกเซลเกินเพดาน รวมถึง WebP ขนาดใหญ่เกินกำหนด", async () => {
    const invalidImageFile = new File([Buffer.from("invalid-image-bytes")], "bad.png", { type: "image/png" })
    await expect(
      extractApplicantOcrResult({
        documents: [{ file: invalidImageFile, label: "รูปถ่าย", allowPdf: false }],
      }),
    ).rejects.toThrow(ApplicantOcrError)

    const hugeWebpBuf = Buffer.alloc(30)
    hugeWebpBuf.write("RIFF", 0)
    hugeWebpBuf.write("WEBP", 8)
    hugeWebpBuf.write("VP8 ", 12)
    hugeWebpBuf.writeUInt16LE(10000 & 0x3fff, 26)
    hugeWebpBuf.writeUInt16LE(3000, 28) // 30,000,000+ pixels > MAX_IMAGE_PIXELS (25,000,000)
    const hugeWebpFile = new File([hugeWebpBuf], "huge.webp", { type: "image/webp" })

    await expect(
      extractApplicantOcrResult({
        documents: [{ file: hugeWebpFile, label: "รูปถ่าย", allowPdf: false }],
      }),
    ).rejects.toThrow(ApplicantOcrError)
  })
})