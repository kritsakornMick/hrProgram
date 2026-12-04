import { EventEmitter } from "node:events"
import { writeFileSync } from "node:fs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/*
 * ทดสอบโควตาและคิวของ OCR โดยจำลองคำสั่งภายนอก (Tesseract / Poppler) ไม่ต้องติดตั้งจริง
 * ไฟล์ปลอมทั้งหมด: PNG/PDF ที่มีแค่หัวไฟล์
 */
type ExecCallback = (error: Error | null, stdout: string) => void
type ExecOptions = { timeout: number; env?: NodeJS.ProcessEnv; signal: AbortSignal; killSignal: NodeJS.Signals }

const execFileMock = vi.hoisted(() => vi.fn())
vi.mock("node:child_process", () => ({ execFile: execFileMock }))

import { extractApplicantOcrResult } from "./applicant-ocr"

const BUSY_MESSAGE = "ระบบอ่านเอกสารมีผู้ใช้จำนวนมาก กรุณากรอกข้อมูลเองหรือลองใหม่ภายหลัง"
const PNG_BYTES = Buffer.alloc(24)
PNG_BYTES.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
PNG_BYTES.write("IHDR", 12)
PNG_BYTES.writeUInt32BE(20, 16)
PNG_BYTES.writeUInt32BE(20, 20)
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
    const child = new EventEmitter()
    const finish: ExecCallback = (error, stdout) => {
      callback(error, stdout)
      child.emit("close")
    }
    if (command === "pdftotext") {
      finish(null, "")
    } else if (command === "pdftoppm") {
      const prefix = args[args.length - 1]
      for (let page = 1; page <= (options.pdfPages ?? 1); page += 1) writeFileSync(`${prefix}-${page}.png`, PNG_BYTES)
      finish(null, "")
    } else if (options.tesseract) {
      options.tesseract(finish)
    } else {
      finish(null, "ข้อความ")
    }
    return child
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
      const { env, timeout, signal, killSignal } = execOptions as ExecOptions
      expect(env?.OMP_THREAD_LIMIT).toBe("1")
      expect(timeout).toBeGreaterThan(0)
      expect(timeout).toBeLessThanOrEqual(45_000)
      expect(signal).toBeInstanceOf(AbortSignal)
      expect(killSignal).toBe("SIGKILL")
    }
  })

  it("rejects a job that needs more than 20 OCR pages before reading the extra pages", async () => {
    mockCommands({ pdfPages: 8 })

    await expect(
      extractApplicantOcrResult({ documents: [pdfDocument(), pdfDocument(), pdfDocument()] }),
    ).rejects.toThrow("อ่านเอกสารได้ไม่เกิน 20 หน้าต่อครั้ง")
    // อ่านไป 2 ไฟล์ (16 หน้า) ไฟล์ที่ 3 ถูกปฏิเสธก่อนเริ่ม OCR
    expect(tesseractCalls()).toHaveLength(16)
    const signals = execFileMock.mock.calls.map(([, , options]) => (options as ExecOptions).signal)
    expect(signals[0]).toBeInstanceOf(AbortSignal)
    expect(new Set(signals).size).toBe(1)
  })

  it("aborts the current command at 90 seconds and releases the slot after the process closes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    mockCommands({})

    const command = new Promise<{ signal: AbortSignal; close: () => void }>((resolve) => {
      execFileMock.mockImplementationOnce(
        (_command: string, _args: string[], { signal }: ExecOptions, callback: ExecCallback) => {
          const child = new EventEmitter()
          signal.addEventListener("abort", () => callback(new Error("Aborted"), ""), { once: true })
          resolve({ signal, close: () => child.emit("close") })
          return child
        },
      )
    })
    const first = extractApplicantOcrResult({ documents: [pngDocument(), pngDocument()] }, "public")
    const firstResult = expect(first).rejects.toThrow("อ่านเอกสารใช้เวลานานเกินไป")
    const { signal, close } = await command

    await vi.advanceTimersByTimeAsync(89_999)
    expect(signal.aborted).toBe(false)

    const nextDocument = pngDocument()
    const readNext = vi.spyOn(nextDocument.file, "arrayBuffer")
    const next = extractApplicantOcrResult({ documents: [nextDocument] }, "public")
    await vi.advanceTimersByTimeAsync(1)
    expect(signal.aborted).toBe(true)
    expect(readNext).not.toHaveBeenCalled()

    close()
    await firstResult
    await expect(next).resolves.toMatchObject({ documents: [{ text: "ข้อความ" }] })
    expect(tesseractCalls()).toHaveLength(2)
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
