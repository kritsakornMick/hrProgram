/**
 * หน้าที่จะไปต่อหลังล็อกอิน (?next=) ต้องเป็นหน้าในเว็บนี้เท่านั้น กันลิงก์หลอกพาไปเว็บอื่น (open redirect)
 * ต้องให้ URL parser ของมาตรฐานเดียวกับเบราว์เซอร์ตรวจ ไม่ใช่เช็คตัวอักษรเอง เพราะเบราว์เซอร์ตัดแท็บ/ขึ้นบรรทัดทิ้ง
 * และแปลง \ เป็น / เช่น "/%09/evil.com" จะกลายเป็น "//evil.com"
 * ต้องเช็คผลลัพธ์ซ้ำด้วย เพราะ "/..//evil.com" ผ่าน origin แต่ได้ path "//evil.com" ซึ่งเบราว์เซอร์ตีความเป็นเว็บอื่น
 */
export function safeNextPath(next: string | string[] | undefined) {
  if (typeof next !== "string" || !next.startsWith("/")) return "/"
  const base = "http://localhost"
  const url = new URL(next, base)
  const path = `${url.pathname}${url.search}${url.hash}`
  return url.origin === base && !path.startsWith("//") ? path : "/"
}
