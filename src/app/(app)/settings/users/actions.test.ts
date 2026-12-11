import { beforeEach, describe, expect, it, vi } from "vitest"
import { createUser, resetUserPassword, setUserBanned, updateUser } from "./actions"

const { api, tx, audit, transaction } = vi.hoisted(() => ({
  api: {
    createUser: vi.fn(), setRole: vi.fn(), banUser: vi.fn(), unbanUser: vi.fn(),
    setUserPassword: vi.fn(), revokeUserSessions: vi.fn(),
  },
  tx: {
    $queryRaw: vi.fn(),
    staff: { findUnique: vi.fn(), update: vi.fn() },
    user: { findUnique: vi.fn(), update: vi.fn() },
    department: { findUnique: vi.fn() },
  },
  audit: vi.fn(),
  transaction: vi.fn(),
}))
const admin = { id: "test-admin", role: "admin" }
vi.mock("@/lib/session", () => ({ requireRole: async () => ({ ok: true, user: admin }) }))
vi.mock("@/lib/db", () => ({ db: { $transaction: transaction } }))
vi.mock("@/lib/auth", () => ({ authForUserTransaction: () => ({ api }) }))
vi.mock("@/lib/audit", () => ({ audit }))
vi.mock("next/headers", () => ({ headers: async () => new Headers() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

beforeEach(() => {
  vi.resetAllMocks()
  transaction.mockImplementation((work: (client: typeof tx) => Promise<unknown>) => work(tx))
  tx.$queryRaw.mockResolvedValue([{ role: "viewer" }])
  tx.staff.findUnique.mockResolvedValue(null)
  tx.user.findUnique.mockResolvedValue({ departmentId: null })
})

describe("updateUser", () => {
  it("audits the role before a staff conflict and reports the partial success", async () => {
    tx.staff.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ userId: "other" })
    const result = await updateUser("target", { role: "hr", staffId: "8", departmentId: "" })
    expect(result).toMatchObject({ ok: false, error: "เปลี่ยนสิทธิ์แล้ว แต่ผูกพนักงานไม่สำเร็จ: พนักงานคนนี้ผูกกับบัญชีอื่นอยู่แล้ว" })
    expect(api.setRole).toHaveBeenCalledExactlyOnceWith({ body: { userId: "target", role: "hr" }, headers: expect.any(Headers) })
    expect(audit).toHaveBeenCalledExactlyOnceWith(admin, "update", "user", "target", { previousRole: "viewer", role: "hr" }, tx)
    expect(api.setRole).toHaveBeenCalledBefore(audit)
    expect(audit).toHaveBeenCalledBefore(tx.staff.findUnique)
    expect(tx.staff.update).not.toHaveBeenCalled()
  })

  it("skips the role write and audit when nothing changed", async () => {
    expect((await updateUser("target", { role: "viewer", staffId: "", departmentId: "" })).ok).toBe(true)
    expect(api.setRole).not.toHaveBeenCalled()
    expect(audit).not.toHaveBeenCalled()
  })

  it("rejects changing your own role", async () => {
    expect(await updateUser(admin.id, { role: "hr", staffId: "", departmentId: "" })).toMatchObject({ ok: false, fieldErrors: { role: expect.any(Array) } })
    expect(api.setRole).not.toHaveBeenCalled()
    expect(transaction).not.toHaveBeenCalled()
    expect(audit).not.toHaveBeenCalled()
  })

  it("records a successful reassignment separately from the role change", async () => {
    tx.staff.findUnique.mockResolvedValueOnce({ id: 4 }).mockResolvedValueOnce({ userId: null })
    expect((await updateUser("target", { role: "hr", staffId: "8", departmentId: "" })).ok).toBe(true)
    expect(audit).toHaveBeenCalledTimes(2)
    expect(audit).toHaveBeenNthCalledWith(2, admin, "update", "user", "target", { previousStaffId: 4, staffId: 8 }, tx)
  })

  it("records only the unlink when the role stays the same", async () => {
    tx.staff.findUnique.mockResolvedValueOnce({ id: 4 })
    expect((await updateUser("target", { role: "viewer", staffId: "", departmentId: "" })).ok).toBe(true)
    expect(api.setRole).not.toHaveBeenCalled()
    expect(audit).toHaveBeenCalledExactlyOnceWith(admin, "update", "user", "target", { previousStaffId: 4, staffId: null }, tx)
  })

  it("does not write a success audit or link staff when setRole fails", async () => {
    api.setRole.mockRejectedValue(new Error("test"))
    expect((await updateUser("target", { role: "hr", staffId: "8", departmentId: "" })).ok).toBe(false)
    expect(audit).not.toHaveBeenCalled()
    expect(tx.staff.findUnique).not.toHaveBeenCalled()
  })

  it("moves the user into a department and records the previous one", async () => {
    tx.user.findUnique.mockResolvedValue({ departmentId: 1 })
    tx.department.findUnique.mockResolvedValue({ id: 3 })
    expect((await updateUser("target", { role: "viewer", staffId: "", departmentId: "3" })).ok).toBe(true)
    expect(tx.user.update).toHaveBeenCalledExactlyOnceWith({ where: { id: "target" }, data: { departmentId: 3 } })
    expect(audit).toHaveBeenCalledExactlyOnceWith(admin, "update", "user", "target", { previousDepartmentId: 1, departmentId: 3 }, tx)
  })

  it("rejects a department that no longer exists", async () => {
    tx.department.findUnique.mockResolvedValue(null)
    const result = await updateUser("target", { role: "viewer", staffId: "", departmentId: "3" })
    expect(result).toMatchObject({ ok: false, fieldErrors: { departmentId: [expect.stringContaining("ไม่พบฝ่าย")] } })
    expect(tx.user.update).not.toHaveBeenCalled()
    expect(audit).not.toHaveBeenCalled()
  })
})

describe("other account changes", () => {
  it("records account creation even when the staff transaction throws", async () => {
    api.createUser.mockResolvedValue({ user: { id: "target" } })
    tx.staff.findUnique.mockRejectedValue(new Error("test"))
    const result = await createUser({ name: "ผู้ใช้สมมติ", email: "fixture@example.test", password: "test-only-password", role: "hr", staffId: "8", departmentId: "" })
    expect(result).toMatchObject({ ok: true, data: { id: "target" }, message: expect.stringContaining("เพิ่มผู้ใช้แล้ว แต่ผูกพนักงานไม่สำเร็จ") })
    expect(audit).toHaveBeenCalledExactlyOnceWith(admin, "create", "user", "target", { role: "hr" }, tx)
    expect(audit).toHaveBeenCalledBefore(tx.staff.findUnique)
  })

  it.each([true, false])("audits the account status in the same transaction (banned=%s)", async (banned) => {
    expect((await setUserBanned("target", banned)).ok).toBe(true)
    expect(banned ? api.banUser : api.unbanUser).toHaveBeenCalledBefore(audit)
    expect(audit).toHaveBeenCalledExactlyOnceWith(admin, "update", "user", "target", { banned }, tx)
  })

  it("audits a password reset before revoking sessions in the same transaction", async () => {
    api.revokeUserSessions.mockRejectedValue(new Error("test"))
    expect((await resetUserPassword("target", { password: "test-only-password" })).ok).toBe(false)
    expect(transaction).toHaveBeenCalledTimes(1)
    expect(api.setUserPassword).toHaveBeenCalledBefore(audit)
    expect(audit).toHaveBeenCalledExactlyOnceWith(admin, "update", "user", "target", { passwordReset: true }, tx)
    expect(audit).toHaveBeenCalledBefore(api.revokeUserSessions)
  })
})
