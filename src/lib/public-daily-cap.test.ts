import { describe, expect, it } from "vitest"
import { ACTION_LABELS, ENTITY_LABELS } from "@/app/(app)/settings/audit-log/labels"
import {
  PUBLIC_OCR_PER_DAY,
  PUBLIC_SUBMISSIONS_PER_DAY,
  createDailyCap,
  publicDailyCaps,
  thaiDayNumber,
} from "./public-daily-cap"
import { takeRateLimit } from "./public-rate-limit"

/** 9 ธ.ค. 2026 เวลา 23:59:59 น. ตามเวลาไทย (16:59:59 UTC) */
const LAST_SECOND_OF_THAI_DAY = Date.UTC(2026, 11, 9, 16, 59, 59)
const NEXT_THAI_DAY = LAST_SECOND_OF_THAI_DAY + 1000

function takeMany(cap: ReturnType<typeof createDailyCap>, count: number, now: number) {
  for (let i = 0; i < count; i++) {
    if (!cap.take(now).allowed) throw new Error(`rejected at ${i + 1}`)
  }
}

describe("thaiDayNumber", () => {
  it("rolls over at midnight Thai time, not UTC", () => {
    expect(thaiDayNumber(NEXT_THAI_DAY)).toBe(thaiDayNumber(LAST_SECOND_OF_THAI_DAY) + 1)
    // 9 ธ.ค. 17:30 UTC กับ 10 ธ.ค. 00:30 UTC คนละวันตาม UTC แต่เป็นวันที่ 10 ธ.ค. เหมือนกันตามเวลาไทย
    expect(thaiDayNumber(Date.UTC(2026, 11, 9, 17, 30))).toBe(thaiDayNumber(Date.UTC(2026, 11, 10, 0, 30)))
    // 9 ธ.ค. 16:30 UTC ยังเป็นวันที่ 9 ธ.ค. 23:30 น. ตามเวลาไทย
    expect(thaiDayNumber(Date.UTC(2026, 11, 9, 16, 30))).not.toBe(thaiDayNumber(Date.UTC(2026, 11, 10, 0, 30)))
  })
})

describe("createDailyCap", () => {
  it("allows the 300th submission, rejects the 301st, and allows again the next Thai day", () => {
    const cap = createDailyCap(PUBLIC_SUBMISSIONS_PER_DAY)
    takeMany(cap, 300, LAST_SECOND_OF_THAI_DAY)
    expect(cap.take(LAST_SECOND_OF_THAI_DAY)).toEqual({ allowed: false, firstRejectionToday: true })
    expect(cap.take(NEXT_THAI_DAY)).toEqual({ allowed: true })
  })

  it("reports the first rejection only once per day", () => {
    const cap = createDailyCap(2)
    takeMany(cap, 2, LAST_SECOND_OF_THAI_DAY)
    expect(cap.take(LAST_SECOND_OF_THAI_DAY)).toEqual({ allowed: false, firstRejectionToday: true })
    expect(cap.take(LAST_SECOND_OF_THAI_DAY)).toEqual({ allowed: false, firstRejectionToday: false })
    expect(cap.take(LAST_SECOND_OF_THAI_DAY)).toEqual({ allowed: false, firstRejectionToday: false })

    takeMany(cap, 2, NEXT_THAI_DAY)
    expect(cap.take(NEXT_THAI_DAY)).toEqual({ allowed: false, firstRejectionToday: true })
  })

  it("is not reset when the per-IP rate-limit table fills up", () => {
    const cap = createDailyCap(3)
    takeMany(cap, 3, LAST_SECOND_OF_THAI_DAY)
    for (let i = 0; i <= 10_000; i++) {
      takeRateLimit(`public-applicant:submit:203.0.113.${i}`, 20, 60 * 60 * 1000, LAST_SECOND_OF_THAI_DAY)
    }
    expect(cap.take(LAST_SECOND_OF_THAI_DAY).allowed).toBe(false)
  })
})

describe("publicDailyCaps", () => {
  it("uses the configured limits and one shared instance per process", async () => {
    expect(PUBLIC_SUBMISSIONS_PER_DAY).toBe(300)
    expect(PUBLIC_OCR_PER_DAY).toBe(1_000)
    const again = await import("./public-daily-cap")
    expect(again.publicDailyCaps).toBe(publicDailyCaps)
  })

  it("has Thai labels for the audit row HR sees", () => {
    expect(ACTION_LABELS.limit_reached).toBe("ถึงเพดานรายวัน")
    expect(ENTITY_LABELS.public_application).toContain("/apply")
  })
})
