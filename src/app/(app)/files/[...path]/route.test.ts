import { beforeEach, describe, expect, it, vi } from "vitest"
import { auditView } from "@/lib/audit"
import { requireUser, type CurrentUser } from "@/lib/session"
import { readUpload } from "@/lib/storage"
import { GET } from "./route"

const { findSignature, findApplicant } = vi.hoisted(() => ({
  findSignature: vi.fn(),
  findApplicant: vi.fn(),
}))

vi.mock("@/lib/audit", () => ({ auditView: vi.fn() }))
vi.mock("@/lib/db", () => ({
  db: {
    staff: { findFirst: findSignature },
    applicant: { findFirst: findApplicant },
  },
}))
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }))
vi.mock("@/lib/storage", () => ({ readUpload: vi.fn() }))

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
})
