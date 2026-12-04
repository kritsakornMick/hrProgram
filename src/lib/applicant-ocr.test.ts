import { writeFileSync } from "node:fs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/*
 * ทดสอบโควตาและคิวของ OCR โดยจำลองคำสั่งภายนอก (Tesseract / Poppler) ไม่ต้องติดตั้งจริง
 * ไฟล์ปลอมทั้งหมด: PNG/PDF ที่มีแค่หัวไฟล์
 */
type ExecCallback = (error: Error | null, stdout: string) => void
type ExecOptions = { timeout?: number; env?: NodeJS.ProcessEnv }

const execFileMock = vi.hoisted(() => vi.fn())
vi.mock("node:child_process", () => ({ execFile: execFileMock }))

import { extractApplicantOcrResult } from "./applicant-ocr"

const BUSY_MESSAGE = "ขณะนี้ระบบกำลังอ่านเอกสารจำนวนมาก กรุณารอสักครู่แล้วลองใหม่ หรือกรอกข้อมูลเองได้เลย"
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0])
const PDF_BYTES = Buffer.from("%PDF-1.4\n%fake scanned document\n")

function pngDocument(kind: "ID_CARD" | "OTHER" = "OTHER") {
  return {
    file: new File([PNG_BYTES], "fake.png", { type: "image/png" }),
    label: kind === "ID_CARD" ? "บัตรประชาชน" : "อื่นๆ",
    isIdCard: kind === "ID_CARD",
    allowPdf: true,
    kind,
  }
}

function pdfDocument() {
  return { file: new File([PDF_BYTES], "fake.pdf", { type: "application/pdf" }), label: "อื่นๆ", allowPdf: true, kind: "OTHER" as const }
}

/** จำลองคำสั่ง: pdftotext คืนข้อความว่าง (เป็น PDF สแกน), pdftoppm สร้างรูป N หน้า, tesseract ตามที่กำหนด */
function mockCommands(options: { pdfPages?: number; tesseract?: (callback: ExecCallback) => void }) {
  execFileMock.mockImplementation((command: string, args: string[], _execOptions: ExecOptions, callback: ExecCallback) => {
    if (command === "pdftotext") return callback(null, "")
    if (command === "pdftoppm") {
      const prefix = args[args.length - 1]
      for (let page = 1; page <= (options.pdfPages ?? 1); page += 1) writeFileSync(`${prefix}-${page}.png`, PNG_BYTES)
      return callback(null, "")
    }
    if (options.tesseract) return options.tesseract(callback)
    return callback(null, "ข้อความ")
  })
}

const tesseractCalls = () => execFileMock.mock.calls.filter(([command]) => command === "tesseract")

beforeEach(() => {
  execFileMock.mockReset()
  vi.stubEnv("TESSERACT_CMD", "tesseract")
  vi.stubEnv("PDFTOTEXT_CMD", "pdftotext")
  vi.stubEnv("PDFTOPPM_CMD", "pdftoppm")
  vi.stubEnv("TESSDATA_DIR", "")
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe("extractApplicantOcrResult limits", () => {
  it("runs Tesseract with a single thread and a bounded timeout", async () => {
    mockCommands({ tesseract: (callback) => callback(null, "") })

    await extractApplicantOcrResult({ documents: [pngDocument("ID_CARD")] })

    // ช่องบัตรที่อ่านรอบแรกไม่ได้ จะอ่านซ้ำอีกรอบ (psm 11) ทั้งสองรอบต้องจำกัด thread
    expect(tesseractCalls()).toHaveLength(2)
    for (const [, , execOptions] of tesseractCalls()) {
      const { env, timeout } = execOptions as ExecOptions
      expect(env?.OMP_THREAD_LIMIT).toBe("1")
      expect(timeout).toBeGreaterThan(0)
      expect(timeout).toBeLessThanOrEqual(45_000)
    }
  })

  it("rejects a job that needs more than 20 OCR pages before reading the extra pages", async () => {
    mockCommands({ pdfPages: 8 })

    await expect(
      extractApplicantOcrResult({ documents: [pdfDocument(), pdfDocument(), pdfDocument()] }),
    ).rejects.toThrow("อ่านเอกสารได้ไม่เกิน 20 หน้าต่อครั้ง")
    // อ่านไป 2 ไฟล์ (16 หน้า) ไฟล์ที่ 3 ถูกปฏิเสธก่อนเริ่ม OCR
    expect(tesseractCalls()).toHaveLength(16)
  })

  it("stops a job that runs past its time budget", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    mockCommands({
      tesseract: (callback) => {
        vi.setSystemTime(Date.now() + 121_000)
        callback(null, "ข้อความ")
      },
    })

    await expect(
      extractApplicantOcrResult({ documents: [pngDocument(), pngDocument()] }),
    ).rejects.toThrow("อ่านเอกสารใช้เวลานานเกินไป")
    expect(tesseractCalls()).toHaveLength(1)
  })

  it("answers busy instead of queueing without limit", async () => {
    const pending: ExecCallback[] = []
    mockCommands({ tesseract: (callback) => pending.push(callback) })

    // 2 งานทำอยู่ + รอคิวได้ 4 งาน งานที่ 7 ต้องได้ข้อความ "ระบบไม่ว่าง" ทันที
    const results = Array.from({ length: 7 }, () =>
      extractApplicantOcrResult({ documents: [pngDocument()] }).then(
        () => "ok",
        (error: Error) => error.message,
      ),
    )
    await vi.waitFor(() => expect(pending).toHaveLength(2))
    await expect(results[6]).resolves.toBe(BUSY_MESSAGE)

    for (let finished = 0; finished < 6; finished += 1) {
      await vi.waitFor(() => expect(pending.length).toBeGreaterThan(0))
      pending.shift()?.(null, "ข้อความ")
    }
    const settled = await Promise.all(results)
    expect(settled.filter((result) => result === "ok")).toHaveLength(6)
    expect(tesseractCalls()).toHaveLength(6)
  })
})
