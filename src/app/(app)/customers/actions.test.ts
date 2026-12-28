import { beforeEach, describe, expect, it, vi } from "vitest"
import { deleteUpload } from "@/lib/storage"
import { requireRole } from "@/lib/session"
import { deleteCustomer, saveCustomerWorkers } from "./actions"
import { type CustomerWorkerInput, emptyCustomerWorker, workersVersion } from "./schema"

const { db, tx } = vi.hoisted(() => {
  const tx = {
    customer: { updateMany: vi.fn(), deleteMany: vi.fn() },
    customerWorker: { findMany: vi.fn(), deleteMany: vi.fn(), update: vi.fn(), createMany: vi.fn() },
  }
  const db = {
    $transaction: vi.fn((run: (client: typeof tx) => unknown) => run(tx)),
    customerWorker: { findMany: vi.fn() },
    interview: { findMany: vi.fn() },
    customer: { findUnique: vi.fn() },
    customerVehicleFile: { findMany: vi.fn(async () => []) },
    customerTorFile: { findMany: vi.fn(async () => [{ filePath: "customer-tor/7/a.pdf" }]) },
  }
  return { db, tx }
})

vi.mock("@/lib/db", () => ({ db }))
vi.mock("@/lib/session", () => ({ requireRole: vi.fn(async () => ({ ok: true, user: { id: "u1", role: "hr" } })) }))
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }))
vi.mock("@/lib/storage", () => ({ deleteUpload: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

const withWorkers = (...workers: Partial<CustomerWorkerInput>[]) => ({
  workers: workers.map((worker) => ({ ...emptyCustomerWorker, ...worker })),
})

describe("พนักงานของหน่วยงานลูกค้า", () => {
  const savedAt = new Date("2026-01-01T00:00:00.000Z")
  const version = workersVersion([
    { id: 1, updatedAt: savedAt },
    { id: 2, updatedAt: savedAt },
  ])

  beforeEach(() => {
    vi.clearAllMocks()
    const saved = [
      { id: 1, interviewId: 10, updatedAt: savedAt },
      { id: 2, interviewId: null, updatedAt: savedAt },
    ]
    db.customerWorker.findMany.mockResolvedValue(saved)
    tx.customerWorker.findMany.mockResolvedValue(saved)
    tx.customer.updateMany.mockResolvedValue({ count: 1 })
  })

  it("แก้คนเดิม เพิ่มคนใหม่ และลบคนที่เอาออก", async () => {
    db.interview.findMany.mockResolvedValue([{ id: 11 }])
    const result = await saveCustomerWorkers(
      7,
      withWorkers({ id: 1, interviewId: "10", name: "คนเดิม", equipment: "เสื้อ 1 ตัว" }, { interviewId: "11", name: "คนใหม่" }),
      version,
    )

    expect(result.ok).toBe(true)
    expect(tx.customerWorker.deleteMany).toHaveBeenCalledWith({ where: { customerId: 7, id: { notIn: [1] } } })
    expect(tx.customerWorker.update).toHaveBeenCalledTimes(1)
    expect(tx.customerWorker.update.mock.calls[0][0]).toMatchObject({ where: { id: 1 }, data: { equipment: "เสื้อ 1 ตัว" } })
    expect(tx.customerWorker.createMany.mock.calls[0][0].data).toMatchObject([
      { customerId: 7, interviewId: 11, name: "คนใหม่" },
    ])
  })

  it.each([
    ["มีคนแก้ข้อมูลพนักงาน", [{ id: 1, updatedAt: new Date(savedAt.getTime() - 1000) }, { id: 2, updatedAt: savedAt }]],
    ["มีคนเพิ่มพนักงานในรายชื่อที่ว่าง", []],
    ["มีคนเพิ่มพนักงาน", [{ id: 1, updatedAt: savedAt }]],
    ["มีคนลบพนักงาน", [{ id: 1, updatedAt: savedAt }, { id: 2, updatedAt: savedAt }, { id: 3, updatedAt: savedAt }]],
  ])("%s หลังเปิดหน้า ไม่บันทึกทับ", async (_name, opened) => {
    const result = await saveCustomerWorkers(7, withWorkers({ name: "ทดสอบ" }), workersVersion(opened))
    expect(result).toEqual({ ok: false, error: "มีคนแก้ไปก่อน กรุณาโหลดใหม่" })
    expect(tx.customerWorker.deleteMany).not.toHaveBeenCalled()
    expect(tx.customerWorker.createMany).not.toHaveBeenCalled()
  })

  it("คนใหม่ต้องผ่านสัมภาษณ์ของหน่วยงานนี้ ไม่งั้นไม่บันทึกอะไรเลย", async () => {
    db.interview.findMany.mockResolvedValue([])
    const result = await saveCustomerWorkers(7, withWorkers({ interviewId: "99", name: "คนหน่วยงานอื่น" }), version)

    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("คนหน่วยงานอื่น") })
    expect(db.interview.findMany).toHaveBeenCalledWith({
      where: { id: { in: [99] }, customerId: 7, result: "ผ่าน" },
      select: { id: true },
    })
    expect(db.$transaction).not.toHaveBeenCalled()
  })

  it("คนที่บันทึกไว้แล้วบันทึกต่อได้ แม้การสัมภาษณ์ถูกย้ายหรือแก้ผล", async () => {
    db.interview.findMany.mockResolvedValue([])
    const result = await saveCustomerWorkers(7, withWorkers({ id: 1, interviewId: "10", name: "คนเดิม" }), version)

    expect(result.ok).toBe(true)
    expect(tx.customerWorker.update.mock.calls[0][0].data).not.toHaveProperty("interviewId")
  })

  it("เลข id ของหน่วยงานอื่นถือเป็นคนใหม่ ไม่ไปแก้ข้อมูลของหน่วยงานอื่น", async () => {
    const result = await saveCustomerWorkers(7, withWorkers({ id: 999, name: "ทดสอบ" }), version)

    expect(result.ok).toBe(true)
    expect(tx.customerWorker.update).not.toHaveBeenCalled()
    expect(tx.customerWorker.createMany).toHaveBeenCalledTimes(1)
  })

  it("ไม่มีสิทธิ์หรือหน่วยงานถูกลบไปแล้ว ไม่บันทึก", async () => {
    tx.customer.updateMany.mockResolvedValue({ count: 0 })
    expect((await saveCustomerWorkers(7, withWorkers({ name: "ทดสอบ" }), version)).ok).toBe(false)
    expect(tx.customerWorker.deleteMany).not.toHaveBeenCalled()

    db.$transaction.mockClear()
    vi.mocked(requireRole).mockResolvedValueOnce({ ok: false, error: "ไม่มีสิทธิ์" })
    expect((await saveCustomerWorkers(7, withWorkers({ name: "ทดสอบ" }), version)).ok).toBe(false)
    expect(db.$transaction).not.toHaveBeenCalled()
  })
})

describe("ลบหน่วยงานลูกค้าใน HR", () => {
  beforeEach(() => vi.clearAllMocks())

  it("ลบได้เฉพาะข้อมูลเดิมหรือที่การตลาดยกเลิกแล้ว", async () => {
    tx.customer.deleteMany.mockResolvedValue({ count: 1 })
    expect((await deleteCustomer(7)).ok).toBe(true)
    expect(tx.customer.deleteMany).toHaveBeenCalledWith({
      where: { id: 7, interviews: { none: {} }, OR: [{ marketingId: null }, { status: "ยกเลิก" }] },
    })
    expect(deleteUpload).toHaveBeenCalledWith("customer-tor/7/a.pdf")
  })

  it("หน่วยงานที่การตลาดดูแลอยู่ลบไม่ได้ และไม่ลบไฟล์", async () => {
    tx.customer.deleteMany.mockResolvedValue({ count: 0 })
    db.customer.findUnique.mockResolvedValue({ _count: { interviews: 0 } })
    expect(await deleteCustomer(7)).toMatchObject({ ok: false, error: expect.stringContaining("ระบบการตลาด") })
    expect(deleteUpload).not.toHaveBeenCalled()
  })
})
