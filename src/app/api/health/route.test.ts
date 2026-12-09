import { beforeEach, describe, expect, it, vi } from "vitest"
import { GET } from "./route"

const { queryRaw } = vi.hoisted(() => ({ queryRaw: vi.fn() }))

vi.mock("@/lib/db", () => ({ db: { $queryRaw: queryRaw } }))

beforeEach(() => {
  queryRaw.mockReset()
})

describe("GET /api/health", () => {
  it("runs SELECT 1 and returns an uncached 200 when PostgreSQL responds", async () => {
    queryRaw.mockResolvedValue([{ "?column?": 1 }])

    const response = await GET()

    expect(queryRaw).toHaveBeenCalledExactlyOnceWith(expect.arrayContaining(["SELECT 1"]))
    expect(response.status).toBe(200)
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    await expect(response.text()).resolves.toBe("ok")
  })

  it("returns an uncached 503 without database error details", async () => {
    queryRaw.mockRejectedValue(new Error("synthetic database error"))

    const response = await GET()

    expect(response.status).toBe(503)
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    await expect(response.text()).resolves.toBe("")
  })
})
