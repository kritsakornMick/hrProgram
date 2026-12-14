/**
 * รูปแบบลายมือชื่อบนหน้าพิมพ์ (?sig=)
 * - wet = เว้นช่องให้ลงนามสด (ค่าเริ่มต้น)
 * - electronic = ใส่รูปลายเซ็นที่พนักงานอัปโหลดไว้ในหน้าพนักงาน
 * แยกไฟล์ (ไม่ใช่ "use client") เพื่อให้หน้าพิมพ์ฝั่ง server เรียก parseSignatureMode ได้
 */
export type SignatureMode = "wet" | "electronic"

/** ค่าอื่นนอกจาก "electronic" (รวมไม่ส่งมา) = ลงนามสด */
export function parseSignatureMode(raw: string | string[] | undefined): SignatureMode {
  return raw === "electronic" ? "electronic" : "wet"
}
