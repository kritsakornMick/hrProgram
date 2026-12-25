import { beforeEach, describe, expect, it, vi } from "vitest"
import { auditView } from "@/lib/audit"
import { readMarketingFile } from "@/lib/marketing-files"
import { requireUser, type CurrentUser } from "@/lib/session"
import { readUpload } from "@/lib/storage"
import { GET } from "./route"

const { findSignature, findApplicant, findVehicleFile, findTorFile } = vi.hoisted(() => ({
  findSignature: vi.fn(),
  findApplicant: vi.fn(),
  findVehicleFile: vi.fn(),
  findTorFile: vi.fn(),
}))

vi.mock("@/lib/audit", () => ({ auditView: vi.fn() }))
vi.mock("@/lib/db", () => ({
  db: {
    staff: { findFirst: findSignature },
    applicant: { findFirst: findApplicant },
    customerVehicleFile: { findUnique: findVehicleFile },
    customerTorFile: { findFirst: findTorFile },
  },
}))
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }))
vi.mock("@/lib/storage", () => ({ readUpload: vi.fn() }))
vi.mock("@/lib/marketing-files", () => ({ readMarketingFile: vi.fn() }))

const viewer: CurrentUser = {
  id: "test-viewer",
  name: "บัญชีทดสอบ",
  email: "viewer@example.test",
  role: "viewer",
  impersonatedBy: null,
  department: null,
  menuAccess: null,
}
const file = { data: Buffer.from([0xff, 0xd8, 0xff]), contentType: "image/jpeg" }

function getUpload(segments: string[]) {
  return GET(new Request("http://localhost/files"), { params: Promise.resolve({ path: segments }) })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requireUser).mockResolvedValue(viewer)
})

describe("GET /files/[...path]", () => {
  it.each([
    { segments: ["staff", "a/b.jpg"] },
    { segments: ["constructor", "a.jpg"] },
  ])("ตอบ 404 โดยไม่ค้นหรืออ่านไฟล์เมื่อ path ใช้ไม่ได้ $segments", async ({ segments }) => {
    const response = await getUpload(segments)
    expect(response.status).toBe(404)
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    expect(findSignature).not.toHaveBeenCalled()
    expect(findApplicant).not.toHaveBeenCalled()
    expect(auditView).not.toHaveBeenCalled()
    expect(readUpload).not.toHaveBeenCalled()
  })

  it("viewer เปิดรูปพนักงานได้", async () => {
    findSignature.mockResolvedValue(null)
    vi.mocked(readUpload).mockResolvedValue(file)

    const response = await getUpload(["staff", "12", "photo.jpg"])
    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Type")).toBe(file.contentType)
    expect(readUpload).toHaveBeenCalledWith("staff/12/photo.jpg", "staff")
    expect(auditView).not.toHaveBeenCalled()
  })

  it("viewer เปิดลายเซ็นพนักงานไม่ได้", async () => {
    findSignature.mockResolvedValue({ id: 12 })

    const response = await getUpload(["staff", "12", "signature.jpg"])
    expect(response.status).toBe(404)
    expect(findSignature).toHaveBeenCalledWith({
      where: { signaturePath: "staff/12/signature.jpg" },
      select: { id: true },
    })
    expect(readUpload).not.toHaveBeenCalled()
  })

  it("HR เปิดไฟล์ผู้สมัครได้พร้อมบันทึก audit", async () => {
    const hr: CurrentUser = { ...viewer, id: "test-hr", role: "hr" }
    vi.mocked(requireUser).mockResolvedValue(hr)
    findApplicant.mockResolvedValue({ id: 23 })
    vi.mocked(readUpload).mockResolvedValue(file)

    const response = await getUpload(["applicants", "photo.jpg"])
    expect(response.status).toBe(200)
    expect(readUpload).toHaveBeenCalledWith("applicants/photo.jpg", "applicants")
    expect(auditView).toHaveBeenCalledWith(hr, "applicant", 23)
  })

  it("HR ในฝ่ายที่ไม่เห็นเมนูผู้สมัคร เปิดไฟล์ผู้สมัครไม่ได้", async () => {
    const marketing: CurrentUser = {
      ...viewer,
      id: "test-marketing",
      role: "hr",
      department: { id: 2, name: "ฝ่ายทดสอบ" },
      menuAccess: { "/customers": "edit" },
    }
    vi.mocked(requireUser).mockResolvedValue(marketing)

    const response = await getUpload(["applicants", "photo.jpg"])
    expect(response.status).toBe(404)
    expect(findApplicant).not.toHaveBeenCalled()
    expect(readUpload).not.toHaveBeenCalled()
  })

  it("HR เปิดไฟล์ TOR ได้ บันทึก audit และใช้ชื่อไฟล์เดิม", async () => {
    const hr: CurrentUser = { ...viewer, id: "test-hr", role: "hr" }
    vi.mocked(requireUser).mockResolvedValue(hr)
    findTorFile.mockResolvedValue({ id: 9, originalName: "งาน (1).pdf", customer: { marketingId: null } })
    vi.mocked(readUpload).mockResolvedValue({ ...file, contentType: "application/pdf" })

    const response = await getUpload(["customer-tor", "3", "a.pdf"])
    expect(response.status).toBe(200)
    expect(response.headers.get("Content-Disposition")).toBe(
      "inline; filename*=UTF-8''%E0%B8%87%E0%B8%B2%E0%B8%99%20%281%29.pdf",
    )
    expect(auditView).toHaveBeenCalledWith(hr, "customer_tor_file", 9)
  })

  it("ไฟล์ของหน่วยงานจากระบบการตลาดไปขอที่ระบบการตลาด และบอกเมื่อระบบนั้นไม่ตอบ", async () => {
    vi.mocked(requireUser).mockResolvedValue({ ...viewer, role: "hr" })
    findTorFile.mockResolvedValue({ id: 9, originalName: "a.pdf", customer: { marketingId: 3 } })
    vi.mocked(readMarketingFile).mockResolvedValue({ ...file, contentType: "application/pdf" })
    expect((await getUpload(["customer-tor", "3", "a.pdf"])).status).toBe(200)
    expect(readMarketingFile).toHaveBeenCalledWith("customer-tor/3/a.pdf")

    vi.mocked(readMarketingFile).mockResolvedValue("unavailable")
    const response = await getUpload(["customer-tor", "3", "a.pdf"])
    expect(response.status).toBe(503)
    expect(await response.text()).toContain("ระบบการตลาดไม่ตอบ")
    expect(readUpload).not.toHaveBeenCalled()
  })

  it("viewer เปิดไฟล์ TOR จากลิงก์ตรงไม่ได้", async () => {
    const response = await getUpload(["customer-tor", "3", "a.pdf"])
    expect(response.status).toBe(404)
    expect(findTorFile).not.toHaveBeenCalled()
    expect(readUpload).not.toHaveBeenCalled()
  })

  it("HR เปิดไฟล์ของรถเช่าได้พร้อมบันทึก audit", async () => {
    const hr: CurrentUser = { ...viewer, id: "test-hr", role: "hr" }
    vi.mocked(requireUser).mockResolvedValue(hr)
    findVehicleFile.mockResolvedValue({ id: 7, vehicle: { customer: { marketingId: null } } })
    vi.mocked(readUpload).mockResolvedValue(file)

    const response = await getUpload(["customer-vehicles", "3", "photo.jpg"])
    expect(response.status).toBe(200)
    expect(readUpload).toHaveBeenCalledWith("customer-vehicles/3/photo.jpg", "customer-vehicles")
    expect(auditView).toHaveBeenCalledWith(hr, "customer_vehicle_file", 7)
  })

  it("viewer เปิดไฟล์ของรถเช่าไม่ได้ และ HR เปิดไฟล์ที่ไม่มีในตารางไม่ได้", async () => {
    expect((await getUpload(["customer-vehicles", "3", "photo.jpg"])).status).toBe(404)
    expect(findVehicleFile).not.toHaveBeenCalled()

    vi.mocked(requireUser).mockResolvedValue({ ...viewer, role: "hr" })
    findVehicleFile.mockResolvedValue(null)
    expect((await getUpload(["customer-vehicles", "3", "photo.jpg"])).status).toBe(404)
    expect(readUpload).not.toHaveBeenCalled()
  })
})
