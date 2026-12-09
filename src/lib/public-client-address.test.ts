import { describe, expect, it } from "vitest"
import { normalizePublicClientAddress } from "./public-client-address"

describe("normalizePublicClientAddress", () => {
  it("uses one key for the same IPv6 /64 in compressed and expanded forms", () => {
    const prefix = normalizePublicClientAddress("2001:db8::1")
    expect(prefix).toBe("2001:db8:0:0::/64")
    expect(normalizePublicClientAddress("2001:db8::2")).toBe(prefix)
    expect(normalizePublicClientAddress("2001:0DB8:0000:0000:0000:0000:0000:0002")).toBe(prefix)
    expect(normalizePublicClientAddress("2001:db8:0:1::2")).not.toBe(prefix)
  })

  it("uses the full address for IPv4 and the equivalent IPv4-mapped IPv6", () => {
    expect(normalizePublicClientAddress("192.0.2.1")).toBe("192.0.2.1")
    expect(normalizePublicClientAddress("192.0.2.2")).not.toBe("192.0.2.1")
    expect(normalizePublicClientAddress("::ffff:192.0.2.1")).toBe("192.0.2.1")
    expect(normalizePublicClientAddress("0:0:0:0:0:ffff:c000:201")).toBe("192.0.2.1")
  })

  it("uses the same fallback key for missing or invalid addresses", () => {
    expect(normalizePublicClientAddress(undefined)).toBe("unknown")
    expect(normalizePublicClientAddress("not-an-address")).toBe("unknown")
  })
})
