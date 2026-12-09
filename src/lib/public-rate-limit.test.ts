import { beforeEach, describe, expect, it, vi } from "vitest"

let takeRateLimit: typeof import("./public-rate-limit").takeRateLimit

beforeEach(async () => {
  vi.resetModules()
  const rateLimiter = await import("./public-rate-limit")
  takeRateLimit = rateLimiter.takeRateLimit
})

describe("takeRateLimit", () => {
  it("allows up to the configured count and then blocks within the window", () => {
    const key = "limit"

    expect(takeRateLimit(key, 2, 1_000, 10_000)).toBe(true)
    expect(takeRateLimit(key, 2, 1_000, 10_100)).toBe(true)
    expect(takeRateLimit(key, 2, 1_000, 10_200)).toBe(false)
  })

  it("allows requests again after the window expires", () => {
    const key = "expiry"

    expect(takeRateLimit(key, 1, 1_000, 10_000)).toBe(true)
    expect(takeRateLimit(key, 1, 1_000, 11_001)).toBe(true)
  })

  it("accepts a new key and evicts the oldest inserted key when all 10,000 entries are active", () => {
    for (let index = 0; index < 10_000; index += 1) {
      expect(takeRateLimit("active-" + index, 2, 60_000, 10_000)).toBe(true)
    }
    expect(takeRateLimit("active-0", 2, 60_000, 10_100)).toBe(true)
    expect(takeRateLimit("new", 1, 60_000, 10_200)).toBe(true)
    expect(takeRateLimit("active-1", 1, 60_000, 10_200)).toBe(false)
    expect(takeRateLimit("active-0", 1, 60_000, 10_200)).toBe(true)
  })

  it("removes expired keys first using the window for each entry", () => {
    expect(takeRateLimit("submit", 1, 60_000, 10_000)).toBe(true)
    expect(takeRateLimit("expired-ocr", 1, 1_000, 10_000)).toBe(true)
    for (let index = 0; index < 9_998; index += 1) {
      expect(takeRateLimit("active-" + index, 1, 60_000, 10_000)).toBe(true)
    }
    expect(takeRateLimit("new-ocr", 1, 1_000, 11_000)).toBe(true)
    expect(takeRateLimit("submit", 1, 60_000, 11_000)).toBe(false)
    expect(takeRateLimit("active-0", 1, 60_000, 11_000)).toBe(false)
  })
})
