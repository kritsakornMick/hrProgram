import { beforeEach, describe, expect, it, vi } from "vitest"
import { createCustomer, updateCustomer } from "./actions"
import { type CustomerWorkerInput, emptyCustomer, emptyCustomerWorker } from "./schema"

const { db, tx } = vi.hoisted(() => {
  const tx = {
    customer: { updateMany: vi.fn(), create: vi.fn() },
    customerContact: { deleteMany: vi.fn(), createMany: vi.fn() },
    customerVehicle: { findMany: vi.fn() },
    customerWorker: { findMany: vi.fn(), deleteMany: vi.fn(), update: vi.fn(), createMany: vi.fn() },
  }
  const db = {
    $transaction: vi.fn((run: (client: typeof tx) => unknown) => run(tx)),
    customerWorker: { findMany: vi.fn() },
    interview: { findMany: vi.fn() },
  }
  return { db, tx }
})

vi.mock("@/lib/db", () => ({ db }))
vi.mock("@/lib/session", () => ({ requireRole: vi.fn(async () => ({ ok: true, user: { id: "u1", role: "hr" } })) }))
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }))
vi.mock("@/lib/storage", () => ({ deleteUpload: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

const withWorkers = (...workers: Partial<CustomerWorkerInput>[]) => ({
  ...emptyCustomer,
  name: "หน่วยงานทดสอบ",
  workers: workers.map((worker) => ({ ...emptyCustomerWorker, ...worker })),
})

describe("พนักงานของหน่วยงานลูกค้า", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const saved = [
      { id: 1, interviewId: 10 },
      { id: 2, interviewId: null },
    ]
    db.customerWorker.findMany.mockResolvedValue(saved)
    tx.customerWorker.findMany.mockResolvedValue(saved)
    tx.customer.updateMany.mockResolvedValue({ count: 1 })
    tx.customer.create.mockResolvedValue({ id: 5 })
    tx.customerVehicle.findMany.mockResolvedValue([])
  })

  it("แก้คนเดิม เพิ่มคนใหม่ และลบคนที่เอาออก", async () => {
    db.interview.findMany.mockResolvedValue([{ id: 11 }])
    const result = await updateCustomer(
      7,
      withWorkers({ id: 1, interviewId: "10", name: "คนเดิม", equipment: "เสื้อ 1 ตัว" }, { interviewId: "11", name: "คนใหม่" }),
    )

    expect(result.ok).toBe(true)
    expect(tx.customerWorker.deleteMany).toHaveBeenCalledWith({ where: { customerId: 7, id: { notIn: [1] } } })
    expect(tx.customerWorker.update).toHaveBeenCalledTimes(1)
    expect(tx.customerWorker.update.mock.calls[0][0]).toMatchObject({ where: { id: 1 }, data: { equipment: "เสื้อ 1 ตัว" } })
    expect(tx.customerWorker.createMany.mock.calls[0][0].data).toMatchObject([
      { customerId: 7, interviewId: 11, name: "คนใหม่" },
    ])
  })

  it("คนใหม่ต้องผ่านสัมภาษณ์ของหน่วยงานนี้ ไม่งั้นไม่บันทึกอะไรเลย", async () => {
    db.interview.findMany.mockResolvedValue([])
    const result = await updateCustomer(7, withWorkers({ interviewId: "99", name: "คนหน่วยงานอื่น" }))

    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("คนหน่วยงานอื่น") })
    expect(db.interview.findMany).toHaveBeenCalledWith({
      where: { id: { in: [99] }, customerId: 7, result: "ผ่าน" },
      select: { id: true },
    })
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  it("คนที่บันทึกไว้แล้วบันทึกต่อได้ แม้การสัมภาษณ์ถูกย้ายหรือแก้ผล", async () => {
    db.interview.findMany.mockResolvedValue([])
    const result = await updateCustomer(7, withWorkers({ id: 1, interviewId: "10", name: "คนเดิม" }))

    expect(result.ok).toBe(true)
    expect(tx.customerWorker.update.mock.calls[0][0].data).not.toHaveProperty("interviewId")
  })

  it("เลข id ของหน่วยงานอื่นถือเป็นคนใหม่ ไม่ไปแก้ข้อมูลของหน่วยงานอื่น", async () => {
    const result = await updateCustomer(7, withWorkers({ id: 999, name: "ทดสอบ" }))

    expect(result.ok).toBe(true)
    expect(tx.customerWorker.update).not.toHaveBeenCalled()
    expect(tx.customerWorker.createMany).toHaveBeenCalledTimes(1)
  })

  it("เพิ่มหน่วยงานใหม่: พิมพ์ชื่อเองได้ แต่เลือกจากการสัมภาษณ์ไม่ได้", async () => {
    expect((await createCustomer(withWorkers({ name: "พิมพ์เอง" }))).ok).toBe(true)
    expect((await createCustomer(withWorkers({ interviewId: "10", name: "จากสัมภาษณ์" }))).ok).toBe(false)
  })
})
