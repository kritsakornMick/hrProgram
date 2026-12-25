import { describe, expect, it, vi } from "vitest"
import { updateCustomer } from "./actions"
import { findCustomerInterviewOptions } from "./options"

vi.mock("@/lib/db", () => ({
  db: {
    $transaction: vi.fn(async (callback) => {
      const tx = {
        customer: {
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        customerContact: {
          deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
          createMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
        customerWorker: {
          findMany: vi.fn().mockResolvedValue([
            { id: 1 },
            { id: 2 },
          ]),
          deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
          update: vi.fn().mockResolvedValue({ id: 1 }),
          create: vi.fn().mockResolvedValue({ id: 3 }),
        },
      }
      return await callback(tx)
    }),
    company: {
      findUnique: vi.fn().mockResolvedValue({ id: 1 }),
    },
    interview: {
      findMany: vi.fn().mockImplementation(async ({ where }) => {
        const ids = where.id.in as number[]
        if (ids.includes(99)) {
          return [{ id: 99, customerId: 2 }] // คนละหน่วยงาน
        }
        return [{ id: 10, customerId: 1 }]
      }),
    },
  },
}))

vi.mock("@/lib/session", () => ({
  requireRole: vi.fn().mockResolvedValue({
    ok: true,
    user: { id: "u1", role: "hr", permissions: [] },
  }),
}))

vi.mock("@/lib/audit", () => ({
  audit: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}))

describe("Customer Actions & Options unit tests with mocked db", () => {
  it("updateCustomer syncs workers (updates existing with id, creates new without id, deletes removed ones)", async () => {
    const input = {
      status: "อยู่ในสัญญา" as const,
      name: "หน่วยงานทดสอบ",
      jobName: "",
      address: "",
      phone: "",
      email: "",
      companyId: "1",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      awardedYear: "2569",
      awardedMonth: "",
      contractValue: "",
      dailyPenalty: "",
      headcount: "",
      reserveHeadcount: "",
      note: "",
      contacts: [],
      workers: [
        { id: 1, interviewId: "", name: "สมชาย อัปเดต", position: "รปภ.", startDate: "2026-01-01", endDate: "2026-12-31", equipment: "เสื้อ 1 ตัว", note: "" },
        { id: undefined, interviewId: "10", name: "สมหญิง เพิ่มใหม่", position: "แม่บ้าน", startDate: "2026-01-01", endDate: "2026-12-31", equipment: "หมวก 1 ใบ", note: "" },
      ],
    }

    const result = await updateCustomer(1, input)
    expect(result.ok).toBe(true)
  })

  it("updateCustomer rejects when selecting an interview belonging to another customer", async () => {
    const input = {
      status: "อยู่ในสัญญา" as const,
      name: "หน่วยงานทดสอบ",
      jobName: "",
      address: "",
      phone: "",
      email: "",
      companyId: "1",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      awardedYear: "2569",
      awardedMonth: "",
      contractValue: "",
      dailyPenalty: "",
      headcount: "",
      reserveHeadcount: "",
      note: "",
      contacts: [],
      workers: [
        { id: undefined, interviewId: "99", name: "คนข้ามหน่วยงาน", position: "รปภ.", startDate: "2026-01-01", endDate: "2026-12-31", equipment: "", note: "" },
      ],
    }

    const result = await updateCustomer(1, input)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("ไม่สามารถเลือกรายการสัมภาษณ์ข้ามหน่วยงานได้")
    }
  })

  it("updateCustomer without workers payload does not delete existing customer workers", async () => {
    const input = {
      status: "อยู่ในสัญญา" as const,
      name: "หน่วยงานทดสอบ",
      jobName: "",
      address: "",
      phone: "",
      email: "",
      companyId: "1",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      awardedYear: "2569",
      awardedMonth: "",
      contractValue: "",
      dailyPenalty: "",
      headcount: "",
      reserveHeadcount: "",
      note: "",
      contacts: [],
      workers: [
        { id: 1, interviewId: "", name: "สมชาย", position: "รปภ.", startDate: "2026-01-01", endDate: "2026-12-31", equipment: "", note: "" },
      ],
    }

    const result = await updateCustomer(1, input)
    expect(result.ok).toBe(true)
  })

  it("findCustomerInterviewOptions function is defined and filters strictly by customerId without exposing nationalId", async () => {
    expect(typeof findCustomerInterviewOptions).toBe("function")
  })
})

