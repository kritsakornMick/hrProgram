/**
 * เลือกแบบตรวจเอกสารที่ใช้จริงของผู้สมัคร (checks ต้องเรียงจากใหม่ไปเก่า)
 * ใช้ใบล่าสุดที่มีการสัมภาษณ์แล้ว ถ้าไม่มีเลยใช้ใบล่าสุด
 * ปกติ 1 คนมีใบเดียว แต่ข้อมูลเดิมอาจมีหลายใบ ถ้าหยิบใบใหม่ที่ยังไม่สัมภาษณ์ ค่าจ้างในสัญญาจะว่าง
 */
export function pickCurrentCheck<T extends { interviews: readonly unknown[] }>(checks: readonly T[]): T | null {
  return checks.find((check) => check.interviews.length > 0) ?? checks[0] ?? null
}
