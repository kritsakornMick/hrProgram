/*
 * จำนวนรายการในช่องเลือกที่ข้อมูลเยอะ (ผู้สมัคร การสัมภาษณ์ ฯลฯ ดู SearchSelectField)
 * ห้ามโหลดทั้งตาราง: ย้ายข้อมูลจาก Access แล้วจะมีหลายพันแถว หน้าจะช้าและส่งชื่อทุกคนไปที่ browser (PDPA)
 */

/** ตอนเปิดหน้า: รายการล่าสุด */
export const RECENT_OPTION_LIMIT = 30

/** ตอนพิมพ์ค้นหา (ข้อความใน SearchSelectField อ้างถึงเลขนี้) */
export const SEARCH_OPTION_LIMIT = 50

/** คำค้นจาก browser: ตัดช่องว่างและจำกัดความยาว (ค่าที่ไม่ใช่ข้อความ = "") */
export function normalizeOptionQuery(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 100) : ""
}
