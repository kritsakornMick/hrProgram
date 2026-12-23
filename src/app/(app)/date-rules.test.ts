import { describe, expect, it } from "vitest"
import { applicantDraftSchema, emptyApplicant } from "./applicants/schema"
import { createEmptyDocumentCheck, documentCheckSchema } from "./document-checks/schema"
import { emptyInterview, interviewSchema } from "./interviews/schema"
import { emptyStaff, staffSchema } from "./staff/schema"

type Result = { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }
const errorPaths = (result: Result) => result.error?.issues.map((issue) => issue.path.join(".")) ?? []

describe("กติกาวันที่ของแต่ละฟอร์ม", () => {
  it("พนักงาน: วันลาออกต้องไม่ก่อนวันเข้างาน", () => {
    const staff = { ...emptyStaff, name: "พนักงานตัวอย่าง", startDate: "2026-02-01" }
    expect(errorPaths(staffSchema.safeParse({ ...staff, endDate: "2026-01-31" }))).toEqual(["endDate"])
    expect(staffSchema.safeParse({ ...staff, endDate: "2026-02-01" }).success).toBe(true)
    expect(errorPaths(staffSchema.safeParse({ ...staff, startDate: "2569-02-01" }))).toEqual(["startDate"])
  })
  it("สัมภาษณ์: วันจบทดลองงานต้องไม่ก่อนวันเริ่ม และไม่รับปี พ.ศ.", () => {
    const interview = { ...emptyInterview, documentCheckId: "1", probationStartDate: "2026-02-01" }
    expect(errorPaths(interviewSchema.safeParse({ ...interview, probationEndDate: "2026-01-01" }))).toEqual(["probationEndDate"])
    expect(interviewSchema.safeParse({ ...interview, probationEndDate: "2026-05-01" }).success).toBe(true)
    expect(errorPaths(interviewSchema.safeParse({ ...interview, interviewedAt: "2569-01-01" }))).toEqual(["interviewedAt"])
  })
  it("ตรวจเอกสาร: วันที่ต้องถูกต้อง", () => {
    const check = { ...createEmptyDocumentCheck("2026-01-15"), applicantId: "1" }
    expect(documentCheckSchema.safeParse(check).success).toBe(true)
    for (const checkedAt of ["", "2569-01-15", "15/01"]) {
      expect(errorPaths(documentCheckSchema.safeParse({ ...check, checkedAt }))).toContain("checkedAt")
    }
  })
  it("ผู้สมัคร: วันเกิดต้องไม่อยู่ในอนาคต", () => {
    const applicant = { ...emptyApplicant, appliedAt: "2026-01-15", firstNameTh: "ตัวอย่าง" }
    expect(errorPaths(applicantDraftSchema.safeParse({ ...applicant, birthDate: "2199-01-01" }))).toEqual(["birthDate"])
    expect(applicantDraftSchema.safeParse({ ...applicant, birthDate: "1995-01-01" }).success).toBe(true)
  })
})
