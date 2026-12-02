import type { Worker } from "tesseract.js"

/*
 * เรียก OCR (tesseract.js) อ่านรูปในเบราว์เซอร์ของผู้สมัคร ใช้ได้เฉพาะฝั่ง browser
 * - รูปไม่ถูกส่งไปที่ไหน อ่านในเครื่องผู้สมัครเอง (PDPA)
 * - ไฟล์ตัวอ่านและภาษาไทยโหลดจากเซิร์ฟเวอร์เราเอง /ocr/* (คัดลอกด้วย scripts/copy-ocr-assets.mjs)
 *   ครั้งแรกโหลดราว 5 MB เบราว์เซอร์เก็บไฟล์ภาษาไว้ (IndexedDB) ครั้งต่อไปเร็วขึ้น
 * - โหลด library ตอนแนบบัตรเท่านั้น (dynamic import) หน้าสมัครงานเปิดเร็วเหมือนเดิม
 * - สร้างตัวอ่านครั้งเดียวแล้วใช้ซ้ำ (เปลี่ยนรูปบัตรไม่ต้องโหลดใหม่)
 */

export type OcrProgress = { stage: "loading" | "reading"; percent: number }

let workerPromise: Promise<Worker> | null = null
let progressListener: ((progress: OcrProgress) => void) | null = null

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM, PSM } = await import("tesseract.js")
      const base = `${window.location.origin}/ocr`
      const worker = await createWorker("tha", OEM.LSTM_ONLY, {
        workerPath: `${base}/worker.min.js`,
        corePath: base,
        langPath: base,
        logger: (message) => {
          const stage = message.status === "recognizing text" ? "reading" : "loading"
          progressListener?.({ stage, percent: Math.round((message.progress ?? 0) * 100) })
        },
      })
      // หน้าบัตรมีหลายกลุ่มข้อความ (ซ้าย/ขวา/รูป) ให้ tesseract แบ่งบล็อกเอง
      await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" })
      return worker
    })()
    // โหลดไม่สำเร็จ (เน็ตหลุด) ให้ลองใหม่ได้ครั้งหน้า
    workerPromise.catch(() => {
      workerPromise = null
    })
  }
  return workerPromise
}

/** อ่านข้อความทั้งหมดจากรูป (คืนข้อความดิบ ให้ parseThaiIdCard แยกเป็นช่อง) */
export async function readImageText(image: Blob, onProgress?: (progress: OcrProgress) => void) {
  progressListener = onProgress ?? null
  try {
    const worker = await getWorker()
    const { data } = await worker.recognize(image)
    return data.text
  } finally {
    progressListener = null
  }
}
