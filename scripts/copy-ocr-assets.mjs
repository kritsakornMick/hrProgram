/*
 * คัดลอกไฟล์ของตัวอ่านตัวอักษรจากรูป (OCR, tesseract.js) จาก node_modules ไปไว้ที่ public/ocr
 * เพื่อให้เบราว์เซอร์โหลดจากเซิร์ฟเวอร์เราเอง ไม่ต้องโหลดจาก CDN ภายนอก
 * (รูปบัตรอ่านในเบราว์เซอร์ของผู้สมัคร ไม่ถูกส่งไปที่ไหน ดู src/app/apply/id-card-ocr-runner.ts)
 *
 * รันเองอัตโนมัติก่อน `npm run dev` และ `npm run build` (predev / prebuild ใน package.json)
 * public/ocr ไม่เก็บใน git (ไฟล์ใหญ่หลาย MB และสร้างใหม่ได้จาก node_modules)
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const target = join(root, "public", "ocr")

// ใช้เฉพาะโหมด LSTM (oem 1) จึงคัดลอกเฉพาะ core รุ่น lstm 3 แบบ (เบราว์เซอร์เลือกตามความสามารถเครื่อง)
const files = [
  ["node_modules/tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract-core-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["node_modules/@tesseract.js-data/tha/4.0.0_best_int/tha.traineddata.gz", "tha.traineddata.gz"],
  // อังกฤษ: อ่านชื่อ-นามสกุลอังกฤษและ Date of Birth บนบัตร (ไฟล์ภาษาไทยอ่านตัวอังกฤษไม่ได้)
  ["node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "eng.traineddata.gz"],
]

mkdirSync(target, { recursive: true })
for (const [from, to] of files) {
  const source = join(root, from)
  if (!existsSync(source)) {
    console.error(`[copy-ocr-assets] ไม่พบ ${from} (ลอง npm install ใหม่)`)
    process.exit(1)
  }
  const destination = join(target, to)
  // ข้ามไฟล์ที่คัดลอกไว้แล้วและขนาดเท่าเดิม (dev เปิดบ่อย ไม่ต้องคัดลอกซ้ำ)
  if (existsSync(destination) && statSync(destination).size === statSync(source).size) continue
  copyFileSync(source, destination)
}
