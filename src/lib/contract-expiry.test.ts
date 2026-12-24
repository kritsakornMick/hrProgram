import { describe, expect, it } from "vitest"
import {
  getBangkokEndOfDayAfterDays,
  getBangkokStartOfToday,
  getContractExpiryAlert,
} from "./contract-expiry"

const today = new Date(Date.UTC(2026, 11, 24)) // 24 ธ.ค. 2026

function dateAt(year: number, monthIndex: number, day: number) {
  return new Date(Date.UTC(year, monthIndex, day))
}

describe("getContractExpiryAlert", () => {
  it("แจ้งเตือนเมื่อเหลือ 45 วันพอดี", () => {
    const end = dateAt(2026, 11, 24 + 45)
    expect(getContractExpiryAlert(end, "อยู่ในสัญญา", today)).toEqual({
      kind: "expiring",
      daysLeft: 45,
      label: "เหลือ 45 วัน",
    })
  })

  it("ไม่แจ้งเตือนเมื่อเหลือ 46 วัน", () => {
    const end = dateAt(2026, 11, 24 + 46)
    expect(getContractExpiryAlert(end, "อยู่ในสัญญา", today)).toBeNull()
  })

  it("ยังแจ้งเตือนในวันสุดท้ายของสัญญา (เหลือ 0 วัน)", () => {
    const end = dateAt(2026, 11, 24)
    expect(getContractExpiryAlert(end, "อยู่ในสัญญา", today)).toEqual({
      kind: "expiring",
      daysLeft: 0,
      label: "เหลือ 0 วัน",
    })
  })

  it("ขึ้นป้ายเลยกำหนดเมื่อเลยวันแล้วแต่สถานะยังเป็น อยู่ในสัญญา", () => {
    const end = dateAt(2026, 11, 23)
    expect(getContractExpiryAlert(end, "อยู่ในสัญญา", today)).toEqual({
      kind: "overdue",
      daysLeft: -1,
      label: "เลยกำหนด",
    })
  })

  it("ไม่แจ้งเตือนเมื่อสถานะเป็น หมดสัญญา แม้จะเลยวันหรือใกล้หมด", () => {
    expect(getContractExpiryAlert(dateAt(2026, 11, 23), "หมดสัญญา", today)).toBeNull()
    expect(getContractExpiryAlert(dateAt(2026, 11, 30), "หมดสัญญา", today)).toBeNull()
  })

  it("รองรับ status เป็น null (ค่าเริ่มต้นในระบบคือ อยู่ในสัญญา)", () => {
    const end = dateAt(2026, 11, 30)
    expect(getContractExpiryAlert(end, null, today)).toEqual({
      kind: "expiring",
      daysLeft: 6,
      label: "เหลือ 6 วัน",
    })
  })

  it("ไม่แจ้งเตือนเมื่อไม่มีวันสิ้นสุดสัญญา", () => {
    expect(getContractExpiryAlert(null, "อยู่ในสัญญา", today)).toBeNull()
  })
})

describe("getContractExpiryAlert - edge cases เพิ่มเติม", () => {
  it("เลยกำหนดหลายวัน (เช่น -15 วัน) ยังขึ้นป้ายเลยกำหนดหากไม่ใช่ หมดสัญญา", () => {
    const end = dateAt(2026, 11, 9)
    expect(getContractExpiryAlert(end, "อยู่ในสัญญา", today)).toEqual({
      kind: "overdue",
      daysLeft: -15,
      label: "เลยกำหนด",
    })
  })

  it("คำนวณข้ามปีและจำนวนวันในเดือนต่างกัน (ธ.ค. -> ก.พ.) ได้ตรง", () => {
    const end45 = dateAt(2027, 1, 7) // +45 วัน = 7 ก.พ. 2027
    const end46 = dateAt(2027, 1, 8) // +46 วัน = 8 ก.พ. 2027

    expect(getContractExpiryAlert(end45, "อยู่ในสัญญา", today)?.daysLeft).toBe(45)
    expect(getContractExpiryAlert(end46, "อยู่ในสัญญา", today)).toBeNull()
  })

  it("รองรับปีอธิกสุรทิน (2028) และ endDate เป็น undefined", () => {
    const leapToday = dateAt(2028, 1, 1) // 1 ก.พ. 2028
    const feb29 = dateAt(2028, 1, 29) // +28 วัน
    expect(getContractExpiryAlert(feb29, "อยู่ในสัญญา", leapToday, 30)).toEqual({
      kind: "expiring",
      daysLeft: 28,
      label: "เหลือ 28 วัน",
    })
    expect(getContractExpiryAlert(undefined, "อยู่ในสัญญา", today)).toBeNull()
  })

  it("เคารพค่า windowDays ที่ส่งเข้ามาเอง", () => {
    const end = dateAt(2026, 11, 31) // +7 วัน
    expect(getContractExpiryAlert(end, "อยู่ในสัญญา", today, 7)?.label).toBe("เหลือ 7 วัน")
    expect(getContractExpiryAlert(end, "อยู่ในสัญญา", today, 5)).toBeNull()
  })
})

describe("Bangkok UTC+7 helpers", () => {
  it("รอยต่อเที่ยงคืนไทย (16:59 UTC = 23:59 BKK vs 17:00 UTC = 00:00 BKK วันถัดไป)", () => {
    const beforeMidnightBkk = new Date("2026-12-23T16:59:59.999Z")
    const afterMidnightBkk = new Date("2026-12-23T17:00:00.000Z")

    expect(getBangkokStartOfToday(beforeMidnightBkk).toISOString()).toBe("2026-12-23T00:00:00.000Z")
    expect(getBangkokStartOfToday(afterMidnightBkk).toISOString()).toBe("2026-12-24T00:00:00.000Z")
  })

  it("ขอบบนของหน้าต่าง 45 วันอยู่ที่ 23:59:59.999 UTC ของวันครบกำหนด", () => {
    const now = new Date("2026-12-24T03:00:00.000Z")
    const endWindow = getBangkokEndOfDayAfterDays(45, now)
    expect(endWindow.toISOString()).toBe("2027-02-07T23:59:59.999Z")
  })
})