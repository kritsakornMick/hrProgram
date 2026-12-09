/**
 * ข้อความค่าจ้างและเงินได้อื่น ๆ สำหรับแสดงในเอกสาร (สัญญาจ้าง หนังสือแจ้งผล รายชื่อผู้ประกันตน)
 * ใช้ได้ทั้งฝั่ง server และ client (ไม่มีการเรียกฐานข้อมูล)
 */

export type AllowanceText = {
  name: string
  /** จำนวนเงิน (บาท) เป็นข้อความ เพราะ Decimal ส่งข้าม Server/Client Component ไม่ได้ */
  amount: string
  unit: string | null
}

/** หน่วยค่าจ้างแบบเต็ม ใช้ต่อท้าย "บาท" เช่น "350 บาทต่อวัน" */
export function wageUnitText(wageType: string | null | undefined): string {
  if (wageType === "รายวัน") return "ต่อวัน"
  if (wageType === "รายเดือน") return "ต่อเดือน"
  return ""
}

/** หน่วยค่าจ้างแบบสั้น ใช้ในตาราง เช่น "12,000.00 /เดือน" */
export function wageUnitShort(wageType: string | null | undefined): string {
  if (wageType === "รายวัน") return "/วัน"
  if (wageType === "รายเดือน") return "/เดือน"
  return ""
}

function formatAmount(amount: string) {
  const num = Number(amount)
  return Number.isFinite(num) ? num.toLocaleString("th-TH", { maximumFractionDigits: 2 }) : amount
}

/** รวมเงินได้อื่น ๆ เป็นประโยคเดียว เช่น "ค่าครองชีพ 1,000 บาทต่อเดือน และค่าเดินทาง 50 บาทต่อวัน" */
export function allowancesText(allowances: readonly AllowanceText[]): string {
  const parts = allowances.map((item) => `${item.name} ${formatAmount(item.amount)} บาท${item.unit ?? ""}`)
  if (parts.length <= 1) return parts.join("")
  return `${parts.slice(0, -1).join(" ")} และ${parts.at(-1)}`
}
