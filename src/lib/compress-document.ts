import "server-only"
import { execFile } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import { createJobLimiter, type JobLimiter } from "./job-limiter"

/*
 * ย่อไฟล์ PDF ฝั่ง server ก่อนเก็บ โดยย่อเฉพาะ "รูปที่อยู่ข้างใน" ตัวหนังสือและการจัดหน้าไม่ถูกแตะ
 * - ใช้ qpdf ไม่ใช้ Ghostscript เพราะ Ghostscript สร้างตัวหนังสือใหม่ ข้อความไทยจะค้นหาและคัดลอกไม่ได้
 * - ย่อไม่สำเร็จ ไม่เล็กลง หรือตรวจแล้วข้อความไม่ตรงกับของเดิม = คืนไฟล์เดิมเสมอ (ไม่ throw)
 * - PDF ที่มีลายเซ็นดิจิทัลไม่ย่อ เพราะแก้แม้ byte เดียวลายเซ็นก็ใช้ไม่ได้
 * - ใช้โปรแกรม qpdf, djpeg, cjpeg, pdftotext (ติดตั้งใน Dockerfile) เครื่องที่ไม่มีจะเก็บไฟล์ขนาดเดิม
 */

/** ด้านยาวของรูปหลังย่อ: กระดาษ A4 ราว 150 dpi ตัวหนังสือเล็กยังอ่านชัด */
const TARGET_IMAGE_SIDE = 1750
const JPEG_QUALITY = 60
const JOB_TIME_BUDGET_MS = 90_000
const COMMAND_OUTPUT_LIMIT = 64 * 1024 * 1024

const run = promisify(execFile)

const globalForCompress = globalThis as typeof globalThis & { __compressLimiter?: JobLimiter }
const limiter = (globalForCompress.__compressLimiter ??= createJobLimiter({
  maxActive: 1,
  maxWaiting: 4,
  maxWaitMs: 60_000,
}))

export async function compressPdf(bytes: Uint8Array): Promise<Uint8Array> {
  const source = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (source.includes("/ByteRange") || source.includes("/Encrypt")) return bytes
  try {
    const compressed = await limiter.run(() => shrinkPdf(source, AbortSignal.timeout(JOB_TIME_BUDGET_MS)))
    return compressed && compressed.byteLength < bytes.byteLength ? compressed : bytes
  } catch (error) {
    // ไม่ log ชื่อไฟล์หรือเนื้อหา บอกแค่สาเหตุ ไว้ดูว่า server ขาดโปรแกรมหรือไม่
    const reason = error instanceof Error ? ("code" in error ? String(error.code) : error.name) : "unknown"
    console.warn(`[compress] ย่อ PDF ไม่สำเร็จ ใช้ไฟล์เดิม (${reason})`)
    return bytes
  }
}

async function shrinkPdf(source: Buffer, signal: AbortSignal): Promise<Buffer | null> {
  const directory = await mkdtemp(path.join(tmpdir(), "hr-compress-"))
  const file = (name: string) => path.join(/* turbopackIgnore: true */ directory, name)
  const exec = (command: string, args: string[]) =>
    run(command, args, { signal, killSignal: "SIGKILL", windowsHide: true, maxBuffer: COMMAND_OUTPUT_LIMIT })
  const pack = ["--object-streams=generate", "--recompress-flate", "--compression-level=9"]
  try {
    await writeFile(file("source.pdf"), source)
    // รูปที่ไม่ใช่ JPEG แปลงเป็น JPEG ก่อน แล้วแยกรูปออกมาย่อทีละรูป
    await exec("qpdf", [file("source.pdf"), "--optimize-images", ...pack, file("packed.pdf")])
    await exec("qpdf", [
      file("packed.pdf"),
      "--json-output",
      "--decode-level=none",
      "--json-stream-data=file",
      `--json-stream-prefix=${file("stream")}`,
      file("packed.json"),
    ])

    const { header, images } = readPdfImages(JSON.parse(await readFile(file("packed.json"), "utf8")))
    const updates: Record<string, unknown> = {}
    for (const [index, image] of images.entries()) {
      signal.throwIfAborted()
      const eighths = scaleInEighths(Math.max(image.width, image.height))
      const bitmap = file(`image-${index}.pnm`)
      const smaller = file(`image-${index}.jpg`)
      try {
        await exec("djpeg", ["-scale", `${eighths}/8`, "-pnm", "-outfile", bitmap, image.datafile])
        await exec("cjpeg", ["-quality", String(JPEG_QUALITY), "-optimize", "-outfile", smaller, bitmap])
      } catch (error) {
        // ไม่มีโปรแกรมหรือหมดเวลา = เลิกทั้งไฟล์, รูปเดียวย่อไม่ได้ (เช่น สี CMYK) = ข้ามรูปนั้น
        if (signal.aborted || (error instanceof Error && "code" in error && error.code === "ENOENT")) throw error
        continue
      } finally {
        await rm(bitmap, { force: true })
      }
      const [before, after] = await Promise.all([readFile(image.datafile), readFile(smaller)])
      if (after.byteLength >= before.byteLength) continue
      updates[image.key] = {
        stream: {
          datafile: smaller,
          dict: {
            ...image.dict,
            "/Width": Math.ceil((image.width * eighths) / 8),
            "/Height": Math.ceil((image.height * eighths) / 8),
          },
        },
      }
    }

    let result = "packed.pdf"
    if (Object.keys(updates).length > 0) {
      await writeFile(file("update.json"), JSON.stringify({ version: 2, parameters: { decodelevel: "none" }, qpdf: [header, updates] }))
      result = "result.pdf"
      await exec("qpdf", [file("packed.pdf"), `--update-from-json=${file("update.json")}`, ...pack, file(result)])
    }

    // pdftotext ใส่ \f ท้ายทุกหน้า ข้อความตรงกันจึงแปลว่าจำนวนหน้าตรงกันด้วย
    const [before, after] = await Promise.all(
      ["source.pdf", result].map((name) => exec("pdftotext", ["-enc", "UTF-8", file(name), "-"])),
    )
    return before.stdout === after.stdout ? await readFile(file(result)) : null
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

/** djpeg ย่อได้เป็นเศษส่วน 8 เลือกขนาดเล็กที่สุดที่ด้านยาวยังไม่ต่ำกว่าเป้า */
export function scaleInEighths(longSide: number): number {
  return Math.min(8, Math.max(1, Math.ceil((TARGET_IMAGE_SIDE * 8) / longSide)))
}

type PdfImage = { key: string; dict: Record<string, unknown>; datafile: string; width: number; height: number }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** หารูป JPEG ใน PDF จาก JSON ของ qpdf (ข้ามรูปที่มีการตีความสีพิเศษ ซึ่งย่อแล้วสีอาจผิด) */
export function readPdfImages(dump: unknown): { header: unknown; images: PdfImage[] } {
  if (!isRecord(dump) || !Array.isArray(dump.qpdf) || !isRecord(dump.qpdf[1])) throw new Error("qpdf json")
  const [header, objects] = dump.qpdf as [unknown, Record<string, unknown>]
  const images: PdfImage[] = []
  for (const [key, object] of Object.entries(objects)) {
    if (!isRecord(object) || !isRecord(object.stream)) continue
    const { dict, datafile } = object.stream
    if (!isRecord(dict) || typeof datafile !== "string" || dict["/Subtype"] !== "/Image") continue
    if (dict["/Filter"] !== "/DCTDecode" || dict["/DecodeParms"] || dict["/Decode"] || Array.isArray(dict["/Mask"])) continue
    const width = dict["/Width"]
    const height = dict["/Height"]
    if (typeof width !== "number" || typeof height !== "number" || width < 1 || height < 1) continue
    images.push({ key, dict, datafile, width, height })
  }
  return { header, images }
}
