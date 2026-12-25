import dayjs from "dayjs"

/**
 * ระยะเวลาสัญญา นับรวมวันสุดท้ายด้วย เช่น 1 ม.ค. ถึง 31 ธ.ค. = 1 ปี 0 เดือน
 * รับวันที่แบบ YYYY-MM-DD จากฟอร์ม
 */
export function formatContractDuration(startDate: string, endDate: string) {
  if (!startDate || !endDate) return "กรุณากรอกวันเริ่มงานและวันสิ้นสุดงาน"
  const start = dayjs(startDate)
  const lastDay = dayjs(endDate)
  if (!start.isValid() || !lastDay.isValid() || lastDay.isBefore(start)) return "ไม่สามารถคำนวณได้"

  const end = lastDay.add(1, "day")
  const months = end.diff(start, "month")
  const days = end.diff(start.add(months, "month"), "day")
  const text = `${Math.floor(months / 12)} ปี ${months % 12} เดือน`
  return days > 0 ? `${text} ${days} วัน` : text
}
