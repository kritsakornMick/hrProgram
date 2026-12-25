const workingDayOptions = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"] as const

export type WorkingDay = (typeof workingDayOptions)[number]

const ABBREVIATIONS: Record<WorkingDay, string> = {
  จันทร์: "จ.",
  อังคาร: "อ.",
  พุธ: "พ.",
  พฤหัสบดี: "พฤ.",
  ศุกร์: "ศ.",
  เสาร์: "ส.",
  อาทิตย์: "อา.",
}

/** ชุดวันที่เขียนย่อได้ */
const PRESETS: { label: string; days: WorkingDay[] }[] = [
  { label: "ทุกวัน", days: [...workingDayOptions] },
  { label: "จ.-ศ.", days: ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์"] },
  { label: "จ.-ส.", days: ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"] },
  { label: "ส.-อา.", days: ["เสาร์", "อาทิตย์"] },
]

/** เรียงตามลำดับในสัปดาห์และตัดตัวซ้ำ ไม่ขึ้นกับลำดับที่ผู้ใช้ติ๊ก */
export function sortWorkingDays(days: readonly string[]): WorkingDay[] {
  return workingDayOptions.filter((day) => days.includes(day))
}

function formatDays(days: readonly string[]) {
  const sorted = sortWorkingDays(days)
  const preset = PRESETS.find((item) => item.days.join() === sorted.join())
  return preset?.label ?? sorted.map((day) => ABBREVIATIONS[day]).join(",")
}

export type WorkingHoursInput = {
  days: readonly string[]
  /** วันทำงานที่พิมพ์เอง ถ้ามีจะใช้แทน days */
  daysOther: string
  start: string
  end: string
}

/** รวมวันและเวลาเป็นข้อความเดียวสำหรับช่อง workingHours เช่น "จ.-ศ. 08:00-17:00" มีแต่วันก็เก็บได้ */
export function formatWorkingHours({ days, daysOther, start, end }: WorkingHoursInput): string | null {
  const dayPart = daysOther.trim() || formatDays(days)
  if (!dayPart) return null
  return start && end ? `${dayPart} ${start}-${end}` : dayPart
}

/**
 * แยกข้อความใน workingHours กลับเป็นค่าของฟอร์ม
 * ติ๊กวันให้เฉพาะเมื่ออ่านออกครบทุกคำ ถ้าอ่านไม่ออกแม้คำเดียวให้คงข้อความเดิมไว้ในช่องพิมพ์เอง ข้อมูลจะได้ไม่หาย
 */
export function parseWorkingHours(value: string | null) {
  const text = value?.trim() ?? ""
  const match = /^(.+?)\s(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(text)
  const dayPart = match ? match[1] : text
  const start = match ? match[2] : ""
  const end = match ? match[3] : ""

  const preset = PRESETS.find((item) => item.label === dayPart)
  if (preset) return { days: preset.days, daysOther: "", start, end }

  const parts = dayPart.split(",").map((part) => part.trim())
  const days = workingDayOptions.filter((day) => parts.includes(ABBREVIATIONS[day]) || parts.includes(day))
  const allKnown = parts.every((part) => workingDayOptions.some((day) => part === day || part === ABBREVIATIONS[day]))
  return allKnown ? { days, daysOther: "", start, end } : { days: [], daysOther: dayPart, start, end }
}

/** ข้อความสำหรับรายงานและ Excel: ข้อมูลเก่าที่เก็บครบ 7 วันแบบ "จ.,อ.,…,อา." ก็แสดงเป็น "ทุกวัน" */
export function displayWorkingHours(value: string | null) {
  return formatWorkingHours(parseWorkingHours(value))
}
