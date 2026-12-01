import dayjs from "dayjs"
import { todayInputValue } from "@/lib/dates"

/*
 * จัดรูปแบบข้อมูลสำหรับแสดงในฟอร์มและเอกสารที่พิมพ์ (ใช้ได้ทั้งฝั่ง server และ browser)
 * การซ่อนเลขบัตรในหน้ารายการ (PDPA) อยู่ที่ src/lib/pdpa.ts
 */

/**
 * เลขบัตรประชาชนแบบมีขีด: 1234567890123 → 1-2345-67890-12-3
 * พิมพ์ยังไม่ครบก็จัดเท่าที่มี (ใช้กับช่องกรอกที่จัดรูปแบบระหว่างพิมพ์ได้)
 */
export function formatNationalId(value: string) {
  const d = value.replace(/\D/g, "")
  return [d.slice(0, 1), d.slice(1, 5), d.slice(5, 10), d.slice(10, 12), d.slice(12, 13)].filter(Boolean).join("-")
}

/**
 * อายุเป็นปีเต็ม ณ วันที่ onDate (YYYY-MM-DD, ไม่ระบุ = วันนี้ตามเวลาไทย)
 * วันเกิดว่างหรือไม่ถูกต้อง หรือวันเกิดอยู่หลัง onDate = null
 */
export function ageOn(birthDate: string | null | undefined, onDate?: string | null): number | null {
  if (!birthDate) return null
  const birth = dayjs(birthDate)
  const at = dayjs(onDate || todayInputValue())
  if (!birth.isValid() || !at.isValid()) return null
  const years = at.diff(birth, "year")
  return years >= 0 ? years : null
}

/** อายุเป็นข้อความสำหรับเอกสาร เช่น ageText(birth, date, " ปี") → "25 ปี" (คำนวณไม่ได้ = "") */
export function ageText(birthDate: string | null | undefined, onDate?: string | null, suffix = "") {
  const years = ageOn(birthDate, onDate)
  return years === null ? "" : `${years}${suffix}`
}
