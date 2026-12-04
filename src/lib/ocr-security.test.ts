import { describe, expect, it } from "vitest"
import { extractApplicantOcrResult } from "@/lib/applicant-ocr"

describe("OCR security & file validation tests", () => {
  it("rejects image with pixel dimensions exceeding 4096 x 4096", async () => {
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x75, 0x30,
      0x00, 0x00, 0x75, 0x30,
      0x08, 0x06, 0x00, 0x00, 0x00,
    ])
    const file = new File([pngHeader], "huge-image.png", { type: "image/png" })
    
    await expect(
      extractApplicantOcrResult({
        documents: [{ file, label: "บัตรประชาชน", isIdCard: true, allowPdf: true }],
      }),
    ).rejects.toThrowError(/รูปภาพมีความละเอียดสูงเกินไป/)
  })

  it("rejects DOCX file with uncompressed size exceeding 20 MB (Zip Bomb)", async () => {
    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(0, 6)
    localHeader.writeUInt16LE(0, 8)
    localHeader.writeUInt32LE(0, 18)
    localHeader.writeUInt32LE(25 * 1024 * 1024, 22)
    localHeader.writeUInt16LE(4, 26)
    localHeader.writeUInt16LE(0, 28)

    const fileName = Buffer.from("word", "ascii")
    const dummyData = Buffer.from("data")
    const zipBuffer = Buffer.concat([localHeader, fileName, dummyData])

    const file = new File([zipBuffer], "bomb.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    })

    await expect(
      extractApplicantOcrResult({
        documents: [{ file, label: "เรซูเม่", allowPdf: true }],
      }),
    ).rejects.toThrowError(/ไฟล์ Word \(DOCX\) มีขนาดภายในใหญ่เกินกำหนด/)
  })
})
