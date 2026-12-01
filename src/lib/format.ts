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

const THAI_DIGITS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
const THAI_PLACES = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"]

/** อ่านจำนวนเต็มบวกเป็นภาษาไทย (ไม่มีคำว่าบาท) เช่น 21 → ยี่สิบเอ็ด, 1000001 → หนึ่งล้านเอ็ด */
function readThaiNumber(n: number, hasHigherPart = false): string {
  if (n === 0) return ""
  if (n >= 1_000_000) {
    const rest = n % 1_000_000
    return `${readThaiNumber(Math.floor(n / 1_000_000))}ล้าน${rest > 0 ? readThaiNumber(rest, true) : ""}`
  }
  const digits = String(n).split("").map(Number)
  let text = ""
  digits.forEach((d, i) => {
    const place = digits.length - 1 - i
    if (d === 0) return
    if (place === 0 && d === 1 && (digits.length > 1 || hasHigherPart)) text += "เอ็ด"
    else if (place === 1 && d === 1) text += "สิบ"
    else if (place === 1 && d === 2) text += "ยี่สิบ"
    else text += THAI_DIGITS[d] + THAI_PLACES[place]
  })
  return text
}

/**
 * จำนวนเงินเป็นตัวอักษรภาษาไทยแบบที่ใช้ในเอกสาร (แทน BahtText ใน Access)
 * 15000 → "หนึ่งหมื่นห้าพันบาทถ้วน", 350.50 → "สามร้อยห้าสิบบาทห้าสิบสตางค์"
 * ค่าว่างหรือไม่ใช่ตัวเลข = ""
 */
export function bahtText(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return ""
  const value = typeof amount === "number" ? amount : Number(String(amount).replaceAll(",", ""))
  if (!Number.isFinite(value) || value < 0 || value >= 1e12) return ""
  const satangTotal = Math.round(value * 100)
  const baht = Math.floor(satangTotal / 100)
  const satang = satangTotal % 100
  const bahtPart = baht > 0 ? `${readThaiNumber(baht)}บาท` : satang > 0 ? "" : "ศูนย์บาท"
  return satang > 0 ? `${bahtPart}${readThaiNumber(satang)}สตางค์` : `${bahtPart}ถ้วน`
}

/** อายุเป็นข้อความสำหรับเอกสาร เช่น ageText(birth, date, " ปี") → "25 ปี" (คำนวณไม่ได้ = "") */
export function ageText(birthDate: string | null | undefined, onDate?: string | null, suffix = "") {
  const years = ageOn(birthDate, onDate)
  return years === null ? "" : `${years}${suffix}`
}
