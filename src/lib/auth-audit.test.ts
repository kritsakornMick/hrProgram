import { randomBytes } from "node:crypto"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { SIGN_IN_RATE_LIMIT, auth } from "./auth"
import { recordAuthAudit } from "./auth-audit"

const { findUser, createAudit } = vi.hoisted(() => ({ findUser: vi.fn(), createAudit: vi.fn() }))
vi.mock("@/lib/db", () => ({
  db: { user: { findUnique: findUser }, auditLog: { create: createAudit } },
}))

beforeEach(() => {
  findUser.mockReset()
  createAudit.mockReset()
})

describe("recordAuthAudit", () => {
  it.each(["login", "logout"] as const)("records %s with the session user", async (action) => {
    await recordAuthAudit({ action, userId: "test-user" })
    expect(findUser).not.toHaveBeenCalled()
    expect(createAudit).toHaveBeenCalledExactlyOnceWith({ data: { action, entity: "user", userId: "test-user" } })
  })

  it.each([{ id: "test-user" }, null])("stores only the matched user ID or null for a failure", async (user) => {
    findUser.mockResolvedValue(user)
    await recordAuthAudit({ action: "login_failed", email: "Applicant@Example.TEST" })
    expect(findUser).toHaveBeenCalledExactlyOnceWith({ where: { email: "applicant@example.test" }, select: { id: true } })
    expect(createAudit).toHaveBeenCalledExactlyOnceWith({
      data: { action: "login_failed", entity: "user", userId: user?.id ?? null },
    })
  })

  it("keeps audit errors out of the authentication response and logs no request data", async () => {
    using log = vi.spyOn(console, "error").mockImplementation(() => {})
    createAudit.mockRejectedValue(new Error("synthetic private value"))
    await expect(recordAuthAudit({ action: "login", userId: "test-user" })).resolves.toBeUndefined()
    expect(log).toHaveBeenCalledExactlyOnceWith("บันทึกประวัติการยืนยันตัวตนไม่สำเร็จ", "login")
  })
})

it("records the email sign-in and sign-out hooks and limits sign-ins from one IP after SIGN_IN_RATE_LIMIT.max attempts", async () => {
  const baseURL = "http://localhost:3001"
  const testAuth = betterAuth({
    ...auth.options,
    baseURL,
    secret: randomBytes(32).toString("hex"),
    database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
    logger: { disabled: true },
  })
  const email = "audit@example.test"
  const password = "synthetic-test-password"
  const { user } = await testAuth.api.createUser({ body: { email, password, name: "ผู้ใช้ทดสอบ" } })
  findUser.mockResolvedValue({ id: user.id })
  const post = (path: string, body: object, ip: string, cookie = "") => testAuth.handler(
    new Request(`${baseURL}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseURL, "x-forwarded-for": ip, cookie },
      body: JSON.stringify(body),
    }),
  )

  for (let attempt = 0; attempt < SIGN_IN_RATE_LIMIT.max; attempt++) {
    const failure = await post("/sign-in/email", { email, password: "incorrect" }, "192.0.2.1")
    expect(failure.status).toBe(401)
  }
  const limited = await post("/sign-in/email", { email, password }, "192.0.2.1")
  expect(limited.status).toBe(429)
  expect(Number(limited.headers.get("x-retry-after"))).toBeGreaterThan(290)
  expect(createAudit).toHaveBeenCalledTimes(SIGN_IN_RATE_LIMIT.max)
  expect(createAudit).toHaveBeenLastCalledWith({ data: { action: "login_failed", entity: "user", userId: user.id } })

  const success = await post("/sign-in/email", { email, password }, "192.0.2.2")
  expect(success.status).toBe(200)
  expect(createAudit).toHaveBeenLastCalledWith({ data: { action: "login", entity: "user", userId: user.id } })
  const cookie = success.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ")
  const logout = await post("/sign-out", {}, "192.0.2.2", cookie)
  expect(logout.status).toBe(200)
  expect(createAudit).toHaveBeenCalledTimes(SIGN_IN_RATE_LIMIT.max + 2)
  expect(createAudit).toHaveBeenLastCalledWith({ data: { action: "logout", entity: "user", userId: user.id } })
})
