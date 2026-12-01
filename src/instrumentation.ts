/**
 * Next.js เรียก register() ครั้งเดียวตอนเปิดเซิร์ฟเวอร์ (ไม่เรียกตอน build)
 * ใช้ตรวจค่าตั้งระบบที่ขาดไม่ได้ให้เจอตั้งแต่เริ่ม แทนที่จะไปเจอตอนผู้ใช้อัปโหลดไฟล์
 * ถ้าตั้งผิด เซิร์ฟเวอร์ยังเปิดอยู่แต่ทุกหน้าตอบ 500 และ log บอกสาเหตุ
 * (health check ตอน deploy จึงต้องเช็คว่าหน้าเว็บตอบ 200 ไม่ใช่แค่เช็คว่าพอร์ตเปิด)
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getUploadRoot } = await import("./lib/storage")
    getUploadRoot() // throw ทันทีถ้าตั้ง UPLOAD_DIR ผิดใน production
  }
}
