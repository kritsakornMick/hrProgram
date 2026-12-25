import { beforeEach, describe, expect, it, vi } from "vitest"
import { requireRole } from "@/lib/session"
import { deleteUpload, saveTorFile } from "@/lib/storage"
import { deleteCustomer } from "./actions"
import { addCustomerTorFile, deleteCustomerTorFile } from "./tor-actions"
import { cleanTorFileName } from "./tor-schema"

const { db, tx } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    customer: { deleteMany: vi.fn() },
    customerTorFile: { create: vi.fn(), deleteMany: vi.fn() },
  }
  const db = {
    $transaction: vi.fn((run: (client: typeof tx) => unknown) => run(tx)),
    customer: { findUnique: vi.fn() },
    customerTorFile: { findUnique: vi.fn(), findMany: vi.fn() },
    customerVehicleFile: { findMany: vi.fn() },
  }
  return { db, tx }
})

vi.mock("@/lib/db", () => ({ db }))
vi.mock("@/lib/session", () => ({ requireRole: vi.fn() }))
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }))
vi.mock("@/lib/storage", () => ({ deleteUpload: vi.fn(), saveTorFile: vi.fn() }))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

const PATH = "customer-tor/7/a.pdf"
function form() {
  const data = new FormData()
  data.append("file", new File(["%PDF-1.4"], "ขอบเขตงาน.pdf", { type: "application/pdf" }))
  return data
}

describe("ไฟล์ TOR", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(requireRole).mockResolvedValue({ ok: true, user: { id: "u1", role: "hr" } } as Awaited<ReturnType<typeof requireRole>>)
    vi.mocked(saveTorFile).mockResolvedValue({ ok: true, path: PATH, mimeType: "application/pdf", sizeBytes: 5 })
    db.customer.findUnique.mockResolvedValue({ id: 7 })
    tx.$queryRaw.mockResolvedValue([{ id: 7 }])
    tx.customerTorFile.create.mockResolvedValue({ id: 1 })
  })

  it("แนบแล้วเก็บชื่อเดิมกับขนาดหลังย่อ", async () => {
    expect((await addCustomerTorFile(7, form())).ok).toBe(true)
    expect(saveTorFile).toHaveBeenCalledWith(expect.any(File), "customer-tor/7")
    expect(tx.customerTorFile.create.mock.calls[0][0].data).toEqual({
      customerId: 7,
      filePath: PATH,
      originalName: "ขอบเขตงาน.pdf",
      mimeType: "application/pdf",
      sizeBytes: 5,
    })
  })

  it("ไม่มีสิทธิ์ แนบและลบไม่ได้", async () => {
    vi.mocked(requireRole).mockResolvedValue({ ok: false, error: "ไม่มีสิทธิ์" })
    expect((await addCustomerTorFile(7, form())).ok).toBe(false)
    expect((await deleteCustomerTorFile(1)).ok).toBe(false)
    expect(saveTorFile).not.toHaveBeenCalled()
    expect(deleteUpload).not.toHaveBeenCalled()
  })

  it("หน่วยงานถูกลบระหว่างย่อไฟล์ ไม่ทิ้งไฟล์ค้างไว้", async () => {
    tx.$queryRaw.mockResolvedValue([])
    expect((await addCustomerTorFile(7, form())).ok).toBe(false)
    expect(deleteUpload).toHaveBeenCalledWith(PATH)
  })

  it("ลบไฟล์แล้วลบจาก disk ด้วย", async () => {
    db.customerTorFile.findUnique.mockResolvedValue({ filePath: PATH, customerId: 7 })
    expect((await deleteCustomerTorFile(1)).ok).toBe(true)
    expect(deleteUpload).toHaveBeenCalledWith(PATH)
  })

  it("ลบหน่วยงานแล้วลบไฟล์ TOR จาก disk แต่ถ้าลบไม่ได้ต้องไม่แตะไฟล์", async () => {
    db.customerVehicleFile.findMany.mockResolvedValue([])
    db.customerTorFile.findMany.mockResolvedValue([{ filePath: PATH }])
    tx.customer.deleteMany.mockResolvedValueOnce({ count: 0 })
    db.customer.findUnique.mockResolvedValueOnce({ _count: { interviews: 2 } })
    expect((await deleteCustomer(7)).ok).toBe(false)
    expect(deleteUpload).not.toHaveBeenCalled()

    tx.customer.deleteMany.mockResolvedValueOnce({ count: 1 })
    expect((await deleteCustomer(7)).ok).toBe(true)
    expect(deleteUpload).toHaveBeenCalledWith(PATH)
  })

  it("ชื่อไฟล์ยาวมากไม่ตัดตัวอักษรขาดครึ่ง", () => {
    const name = cleanTorFileName("😀".repeat(300))
    expect([...name]).toHaveLength(200)
    expect(() => encodeURIComponent(name)).not.toThrow()
    expect(cleanTorFileName("a/b\\c")).toBe("a_b_c")
  })
})
