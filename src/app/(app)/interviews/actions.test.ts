import { beforeEach, describe, expect, it, vi } from "vitest"
import { updateInterview } from "./actions"
import { emptyInterview, type InterviewInput } from "./schema"

const { db, tx } = vi.hoisted(() => {
  const tx = {
    interview: { updateMany: vi.fn(), findUnique: vi.fn() },
    interviewAllowance: { deleteMany: vi.fn(), createMany: vi.fn() },
  }
  const db = {
    $transaction: vi.fn((run: (client: typeof tx) => unknown) => run(tx)),
    documentCheck: { findUnique: vi.fn() },
    interview: { findUnique: vi.fn(), findFirst: vi.fn() },
    customer: { findUnique: vi.fn() },
    staff: { findUnique: vi.fn() },
  }
  return { db, tx }
})

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }))
vi.mock("@/lib/db", () => ({ db }))
vi.mock("@/lib/session", () => ({
  requireRole: vi.fn().mockResolvedValue({ ok: true, user: { id: "user-1", role: "hr" } }),
}))

const buildInterviewInput = (overrides: Partial<InterviewInput> = {}): InterviewInput => ({
  ...emptyInterview,
  documentCheckId: "10",
  customerId: "20",
  staffId: "30",
  result: "ผ่าน",
  ...overrides,
})

describe("แก้ไขข้อมูลการสัมภาษณ์ (updateInterview)", () => {
  const now = new Date("2026-01-01T00:00:00.000Z")

  beforeEach(() => {
    vi.clearAllMocks()
    db.documentCheck.findUnique.mockResolvedValue({ id: 10 })
    db.interview.findUnique.mockResolvedValue({ id: 1 })
    db.interview.findFirst.mockResolvedValue(null)
    db.customer.findUnique.mockResolvedValue({ id: 20 })
    db.staff.findUnique.mockResolvedValue({ id: 30 })

    tx.interview.updateMany.mockResolvedValue({ count: 1 })
    tx.interview.findUnique.mockResolvedValue({ id: 1 })
    tx.interviewAllowance.deleteMany.mockResolvedValue({ count: 0 })
    tx.interviewAllowance.createMany.mockResolvedValue({ count: 0 })
  })

  it("บันทึกสำเร็จเมื่อ updatedAt ตรงกับข้อมูลในระบบ", async () => {
    const result = await updateInterview(
      1,
      buildInterviewInput({
        updatedAt: now.toISOString(),
        bankAccountNo: "123-4-56789-0",
      }),
    )

    expect(result).toEqual({ ok: true, message: "บันทึกการแก้ไขเรียบร้อย" })
    expect(tx.interview.updateMany).toHaveBeenCalledTimes(1)
    expect(tx.interview.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 1, updatedAt: now },
      data: { bankAccountNo: "123-4-56789-0" },
    })
  })

  it("ถ้ามีคนแก้ไปก่อน (updateMany count = 0 และแถวยังอยู่) ไม่ให้บันทึกและแจ้งเตือนให้โหลดใหม่", async () => {
    tx.interview.updateMany.mockResolvedValueOnce({ count: 0 })
    tx.interview.findUnique.mockResolvedValueOnce({ id: 1 })

    const result = await updateInterview(
      1,
      buildInterviewInput({
        updatedAt: now.toISOString(),
        bankAccountNo: "999-9-99999-9",
      }),
    )

    expect(result).toEqual({ ok: false, error: "มีคนแก้ไปก่อน กรุณาโหลดใหม่" })
    expect(tx.interviewAllowance.deleteMany).not.toHaveBeenCalled()
    expect(tx.interviewAllowance.createMany).not.toHaveBeenCalled()
  })

  it("ถ้าแถวถูกลบไประหว่างกำลังแก้ไข แจ้งเตือนไม่พบข้อมูล", async () => {
    tx.interview.updateMany.mockResolvedValueOnce({ count: 0 })
    tx.interview.findUnique.mockResolvedValueOnce(null)

    const result = await updateInterview(
      1,
      buildInterviewInput({ updatedAt: now.toISOString() }),
    )

    expect(result).toEqual({
      ok: false,
      error: "ไม่พบข้อมูลการสัมภาษณ์ที่ต้องการแก้ไข อาจถูกลบไปแล้ว",
    })
  })

  it("ถ้าส่ง updatedAt รูปแบบไม่ถูกต้อง ไม่ให้บันทึกและแจ้งเตือนให้โหลดใหม่", async () => {
    const result = await updateInterview(
      1,
      buildInterviewInput({ updatedAt: "not-a-valid-date" }),
    )

    expect(result).toEqual({ ok: false, error: "ข้อมูลเวอร์ชันไม่ถูกต้อง กรุณาโหลดใหม่" })
    expect(tx.interview.updateMany).not.toHaveBeenCalled()
  })
})