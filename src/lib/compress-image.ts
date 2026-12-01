/*
 * ย่อรูปในเบราว์เซอร์ก่อนอัปโหลด (ไม่ต้องติดตั้ง library เพิ่ม และไม่กิน CPU ของ server)
 * - ย่อด้านยาวไม่เกิน maxSide แล้วบันทึกเป็น WEBP (ถ้าเบราว์เซอร์ทำไม่ได้ใช้ JPEG) คุณภาพ 0.82
 *   รูปจากมือถือ 3-6 MB มักเหลือ 150-500 KB ตัวหนังสือบนบัตรยังอ่านได้
 * - ได้ลบข้อมูล EXIF (พิกัด GPS, รุ่นมือถือ) ทิ้งไปด้วย เพราะวาดลง canvas ใหม่ (ลดข้อมูลส่วนบุคคลที่ไม่จำเป็น)
 * - หมุนรูปตามที่ถ่ายจริง (imageOrientation) รูปจากมือถือจะไม่ตะแคง
 * - ถ้าย่อแล้วไม่เล็กลง (รูปเล็กอยู่แล้ว) ใช้ไฟล์เดิม
 * ใช้ได้เฉพาะฝั่ง browser
 */

const QUALITY = 0.82

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY))
}

export async function compressImage(file: File, maxSide: number): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) return file
    // พื้นขาว: PNG โปร่งใสแปลงแล้วจะไม่กลายเป็นพื้นดำ
    context.fillStyle = "#fff"
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)

    // Safari รุ่นเก่าสร้าง WEBP ไม่ได้ (คืน PNG มาแทน) ให้ใช้ JPEG
    let blob = await canvasToBlob(canvas, "image/webp")
    if (!blob || blob.type !== "image/webp") blob = await canvasToBlob(canvas, "image/jpeg")
    if (!blob || blob.size >= file.size) return file

    const extension = blob.type === "image/webp" ? "webp" : "jpg"
    const baseName = file.name.replace(/\.[^.]+$/, "") || "image"
    return new File([blob], `${baseName}.${extension}`, { type: blob.type, lastModified: Date.now() })
  } finally {
    bitmap.close()
  }
}
