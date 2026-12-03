import type { Bbox, Line, Worker } from "tesseract.js"

/*
 * เรียก OCR (tesseract.js) อ่านรูปบัตรในเบราว์เซอร์ของผู้สมัคร ใช้ได้เฉพาะฝั่ง browser
 * - รูปไม่ถูกส่งไปที่ไหน อ่านในเครื่องผู้สมัครเอง (PDPA) และไม่กินแรงเครื่อง server
 * - ไฟล์ตัวอ่าน + ภาษาไทย/อังกฤษโหลดจากเซิร์ฟเวอร์เราเอง /ocr/* (คัดลอกด้วย scripts/copy-ocr-assets.mjs)
 *   ครั้งแรกโหลดราว 8 MB เบราว์เซอร์เก็บไฟล์ภาษาไว้ (IndexedDB) ครั้งต่อไปเร็วขึ้น
 * - โหลด library ตอนแนบบัตรเท่านั้น (dynamic import) หน้าสมัครงานเปิดเร็วเหมือนเดิม
 * - สร้างตัวอ่านครั้งเดียวแล้วใช้ซ้ำ (เปลี่ยนรูปบัตรไม่ต้องโหลดใหม่)
 *
 * ขั้นตอน
 * 1. ปรับรูป: ขาวดำ ยืด contrast (ลดลายพื้นหลัง/แสงสะท้อน) และปรับขนาดให้ด้านยาวราว 2000 px
 * 2. อ่านทั้งใบด้วยภาษาไทย+อังกฤษ (อังกฤษ = ชื่อ-นามสกุลอังกฤษ, Date of Birth)
 * 3. ถ้ายังไม่ได้เลขบัตรที่ถูกต้อง: อ่านซ้ำเฉพาะบรรทัดเลขบัตร แบบรับเฉพาะตัวเลข
 */

export type OcrProgress = { stage: "loading" | "reading"; percent: number }

const LANGUAGES = ["tha", "eng"]
const TARGET_LONG_SIDE = 2000
/** ขยายรูปเล็กได้ไม่เกินเท่านี้ (ขยายมากไปตัวอักษรแตก) */
const MAX_UPSCALE = 2

let workerPromise: Promise<Worker> | null = null
let progressListener: ((progress: OcrProgress) => void) | null = null

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM } = await import("tesseract.js")
      const base = `${window.location.origin}/ocr`
      return createWorker(LANGUAGES, OEM.LSTM_ONLY, {
        workerPath: `${base}/worker.min.js`,
        corePath: base,
        langPath: base,
        logger: (message) => {
          const stage = message.status === "recognizing text" ? "reading" : "loading"
          progressListener?.({ stage, percent: Math.round((message.progress ?? 0) * 100) })
        },
      })
    })()
    // โหลดไม่สำเร็จ (เน็ตหลุด) ให้ลองใหม่ได้ครั้งหน้า
    workerPromise.catch(() => {
      workerPromise = null
    })
  }
  return workerPromise
}

/**
 * ปรับรูปก่อนอ่าน: เป็นขาวดำ แล้วยืดช่วงความสว่าง (ตัดมืด/สว่างสุด 1%) ให้ตัวอักษรเข้มชัดขึ้น
 * ไม่ทำขาว-ดำแบบตัดขาด เพราะตัวอ่าน (LSTM) อ่านภาพเทาได้ดีกว่า และลายพื้นหลังบัตรจะกลายเป็นจุดรบกวน
 */
async function preprocess(image: Blob): Promise<{ image: Blob; width: number }> {
  const bitmap = await createImageBitmap(image, { imageOrientation: "from-image" })
  try {
    const scale = Math.min(MAX_UPSCALE, TARGET_LONG_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d", { willReadFrequently: true })
    if (!context) return { image, width: bitmap.width }
    context.imageSmoothingQuality = "high"
    context.drawImage(bitmap, 0, 0, width, height)

    const pixels = context.getImageData(0, 0, width, height)
    const data = pixels.data
    const gray = new Uint8ClampedArray(width * height)
    const histogram = new Uint32Array(256)
    for (let i = 0; i < gray.length; i++) {
      const value = Math.round(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2])
      gray[i] = value
      histogram[value]++
    }
    const low = percentile(histogram, gray.length * 0.01)
    const high = percentile(histogram, gray.length * 0.99)
    const range = Math.max(1, high - low)
    const stretch = range > 20
    for (let i = 0; i < gray.length; i++) {
      const value = stretch ? ((gray[i] - low) * 255) / range : gray[i]
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value
    }
    context.putImageData(pixels, 0, 0)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
    return png ? { image: png, width } : { image, width: bitmap.width }
  } finally {
    bitmap.close()
  }
}

function percentile(histogram: Uint32Array, count: number) {
  let total = 0
  for (let value = 0; value < histogram.length; value++) {
    total += histogram[value]
    if (total >= count) return value
  }
  return histogram.length - 1
}

/**
 * บรรทัดที่น่าจะเป็นเลขบัตร: มีป้าย "เลขประจำตัว" หรือแทบทั้งบรรทัดเป็นตัวเลข
 * (บรรทัดวันที่ เช่น "1 Feb 2022  11 Jan 2031" ก็มีตัวเลขเยอะ แต่มีตัวอักษรปนมากกว่า)
 */
function idNumberLines(lines: Line[]) {
  const digitCount = (text: string) => text.match(/\d/g)?.length ?? 0
  const mostlyDigits = (text: string) => digitCount(text) >= 10 && digitCount(text) / text.replace(/\s/g, "").length >= 0.8
  return lines
    .filter((line) => /เลขประจ|Identification/i.test(line.text) || mostlyDigits(line.text))
    .sort((a, b) => digitCount(b.text) - digitCount(a.text))
    .slice(0, 2)
}

function union(boxes: Bbox[]): Bbox {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  }
}

type Area = { left: number; top: number; width: number; height: number }

/** แถบเหนือบรรทัดชื่อ (บนบัตรจริง เลขบัตรอยู่เหนือชื่อเสมอ) ใช้เมื่อรอบแรกไม่เห็นบรรทัดเลขบัตรเลย */
function bandAboveName(lines: Line[], imageWidth: number): Area | null {
  const name = lines.find((line) => /นาย|นาง|ชื่อ|สกุล/.test(line.text))
  if (!name) return null
  const height = name.bbox.y1 - name.bbox.y0
  const top = Math.max(0, name.bbox.y0 - height * 2.5)
  return { left: 0, top, width: imageWidth, height: Math.max(1, name.bbox.y0 - top) }
}

/** ข้อความที่อ่านแบบรับเฉพาะตัวเลข: เอาเฉพาะบรรทัดที่มีตัวเลข 13-15 ตัว (ยาวกว่านั้น = ป้ายข้างๆ ถูกอ่านเป็นตัวเลขมั่ว) */
function idNumberCandidate(text: string) {
  return text.split("\n").find((line) => {
    const count = line.replace(/\D/g, "").length
    return count >= 13 && count <= 15
  })
}

/**
 * อ่านเลขบัตรซ้ำเฉพาะบริเวณตัวเลข (รับเฉพาะ 0-9) ลดการอ่านเลขผิดเป็นตัวอักษร เช่น 0 → O, 1 → l
 * กรอบ = คำที่มีตัวเลขในบรรทัดนั้น (ไม่รวมป้ายภาษาไทย ไม่อย่างนั้นป้ายจะถูกบังคับอ่านเป็นตัวเลขมั่วๆ)
 * สุดท้ายลองแถบเหนือบรรทัดชื่อ
 */
async function rereadIdNumber(worker: Worker, image: Blob, lines: Line[], imageWidth: number) {
  const { PSM } = await import("tesseract.js")
  const areas: Area[] = idNumberLines(lines).map((line) => {
    const digitWords = line.words.filter((word) => /\d/.test(word.text))
    const box = digitWords.length ? union(digitWords.map((word) => word.bbox)) : line.bbox
    const pad = Math.round((box.y1 - box.y0) * 0.5)
    return {
      left: Math.max(0, box.x0 - pad),
      top: Math.max(0, box.y0 - pad),
      width: box.x1 - box.x0 + pad * 2,
      height: box.y1 - box.y0 + pad * 2,
    }
  })
  // ทางสุดท้าย: แถบเหนือบรรทัดชื่อ (รอบแรกอาจไม่เห็นบรรทัดเลขบัตรเลย ถ้าตัวเลขจาง)
  const band = bandAboveName(lines, imageWidth)
  if (band) areas.push(band)

  try {
    await worker.setParameters({ tessedit_char_whitelist: "0123456789 " })
    for (const area of areas) {
      await worker.setParameters({ tessedit_pageseg_mode: area === band ? PSM.SINGLE_BLOCK : PSM.SINGLE_LINE })
      const { data } = await worker.recognize(image, { rectangle: area })
      const candidate = idNumberCandidate(data.text)
      if (candidate) return candidate.trim()
    }
    return null
  } finally {
    await worker.setParameters({ tessedit_char_whitelist: "", tessedit_pageseg_mode: PSM.AUTO })
  }
}

/**
 * อ่านข้อความจากรูปบัตร (คืนข้อความดิบ ให้ parseThaiIdCard แยกเป็นช่อง)
 * needsIdNumber: ตรวจว่าข้อความรอบแรกยังไม่มีเลขบัตรที่ถูกต้อง → อ่านบรรทัดเลขบัตรซ้ำ
 */
export async function readIdCardText(
  image: Blob,
  needsIdNumber: (text: string) => boolean,
  onProgress?: (progress: OcrProgress) => void,
) {
  progressListener = onProgress ?? null
  try {
    const worker = await getWorker()
    const prepared = await preprocess(image)
    const { PSM } = await import("tesseract.js")
    // หน้าบัตรมีหลายกลุ่มข้อความ (ซ้าย/ขวา/รูป) ให้ tesseract แบ่งบล็อกเอง
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" })
    const { data } = await worker.recognize(prepared.image, {}, { text: true, blocks: true })
    if (!needsIdNumber(data.text)) return data.text

    const lines = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines))
    const digits = await rereadIdNumber(worker, prepared.image, lines, prepared.width)
    // ต่อท้ายพร้อมป้าย ให้ตัวแยกข้อความหาเลขบัตรจากบรรทัดนี้ก่อน
    return digits ? `${data.text}\nเลขประจำตัวประชาชน ${digits}` : data.text
  } finally {
    progressListener = null
  }
}
