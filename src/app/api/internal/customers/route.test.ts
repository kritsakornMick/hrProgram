import { beforeEach, describe, expect, it, vi } from "vitest"
import { applyCustomerSync } from "@/app/(app)/customers/sync"
import { POST } from "./route"

vi.mock("@/app/(app)/customers/sync", () => ({ applyCustomerSync: vi.fn(async () => "created") }))

const TOKEN = "test-token-0123456789-0123456789-0123456789"
const customer = {
  company: { code: "T01", nameTh: "บริษัททดสอบ" },
  ...{ status: "อยู่ในสัญญา", name: "หน่วยงานทดสอบ", jobName: null, jobType: null, customerType: null, workingHours: null },
  ...{ awardedYear: 2026, awardedMonth: 1, address: null, phone: null, email: null, startDate: "2026-01-01", endDate: null },
  ...{ contractValue: "1500000.5", dailyPenalty: null, dailyPenaltyPercent: null, headcount: 3, reserveHeadcount: null, note: null },
  ...{ contacts: [], vehicles: [] },
  torFiles: [
    {
      filePath: "customer-tor/5/0a1b2c3d-0000-4000-8000-000000000000.pdf",
      originalName: "งาน.pdf",
      mimeType: "application/pdf",
      sizeBytes: 10,
      uploadedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
}
const body = { marketingId: 5, revision: 1_790_000_000_000, customer }

function post(payload: unknown, token = TOKEN) {
  return POST(
    new Request("http://hr.test/api/internal/customers", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    }),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("INTERNAL_API_TOKEN", TOKEN)
})

describe("POST /api/internal/customers", () => {
  it("รหัสถูกต้อง: แปลงข้อมูลแล้วบันทึก", async () => {
    const response = await post(body)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ result: "created" })
    expect(vi.mocked(applyCustomerSync).mock.calls[0][0].customer?.startDate).toEqual(new Date("2026-01-01T00:00:00.000Z"))
  })

  it.each([
    ["รหัสผิด", "wrong", TOKEN],
    ["ไม่ได้ส่งรหัส", "", TOKEN],
    ["server ยังไม่ได้ตั้งรหัส", "", ""],
    ["รหัสที่ตั้งสั้นเกินไป", "short", "short"],
  ])("%s ไม่รับข้อมูล", async (_name, sent, configured) => {
    vi.stubEnv("INTERNAL_API_TOKEN", configured)
    expect((await post(body, sent)).status).toBe(401)
    expect(applyCustomerSync).not.toHaveBeenCalled()
  })

  it.each([
    ["ไม่ใช่ JSON", "x"],
    ["path ไฟล์ออกนอกโฟลเดอร์", { ...body, customer: { ...customer, torFiles: [{ ...customer.torFiles[0], filePath: "customer-tor/../staff/a.pdf" }] } }],
    ["วันที่ไม่มีจริง", { ...body, customer: { ...customer, startDate: "2026-02-30" } }],
    ["ไม่มีชื่อหน่วยงาน", { ...body, customer: { ...customer, name: "" } }],
  ])("ข้อมูลผิด (%s) ตอบ 422 และไม่บันทึก", async (_name, payload) => {
    expect((await post(payload)).status).toBe(422)
    expect(applyCustomerSync).not.toHaveBeenCalled()
  })

  it("customer เป็น null = แจ้งลบ", async () => {
    expect((await post({ ...body, customer: null })).status).toBe(200)
    expect(applyCustomerSync).toHaveBeenCalledWith({ ...body, customer: null })
  })
})
