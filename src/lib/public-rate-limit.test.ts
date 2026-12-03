import { randomUUID } from "node:crypto"
import { describe, expect, it } from "vitest"
import { takeRateLimit } from "./public-rate-limit"

describe("takeRateLimit", () => {
  it("allows up to the configured count and then blocks within the window", () => {
    const key = `limit-${randomUUID()}`

    expect(takeRateLimit(key, 2, 1_000, 10_000)).toBe(true)
    expect(takeRateLimit(key, 2, 1_000, 10_100)).toBe(true)
    expect(takeRateLimit(key, 2, 1_000, 10_200)).toBe(false)
  })

  it("allows requests again after the window expires", () => {
    const key = `expiry-${randomUUID()}`

    expect(takeRateLimit(key, 1, 1_000, 10_000)).toBe(true)
    expect(takeRateLimit(key, 1, 1_000, 11_001)).toBe(true)
  })
})
