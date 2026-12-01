/**
 * ซ่อนเลขบัตรประชาชนให้เหลือ 3 ตัวท้าย สำหรับแสดงในตาราง/รายการ (PDPA)
 * 1234567890123 → X-XXXX-XXXXX-12-3
 */
/**
 * แปลงคำค้นเป็นเลขบัตรประชาชนสำหรับค้นแบบ "ตรงทั้งหมด" (ต้องครบ 13 หลัก) ไม่ใช่เลขบัตร = null
 * ห้ามค้นเลขบัตรแบบบางส่วน (contains) เด็ดขาด: หน้ารายการซ่อนเลขบัตรไว้ ถ้าค้นบางส่วนได้
 * ผู้ใช้ (รวม viewer) พิมพ์ไล่ทีละหลักแล้วดูว่ารายการไหนยังขึ้น ก็ประกอบเลขเต็มกลับมาได้
 */
export function nationalIdSearchTerm(query: string): string | null {
  const digits = query.replace(/[\s-]/g, "")
  return /^\d{13}$/.test(digits) ? digits : null
}

export function maskNationalId(value: string | null | undefined) {
  if (!value) return "-"
  const digits = value.replace(/\D/g, "")
  if (digits.length !== 13) return `${"X".repeat(Math.max(digits.length - 3, 0))}${digits.slice(-3)}`
  return `X-XXXX-XXXXX-${digits.slice(10, 12)}-${digits[12]}`
}
