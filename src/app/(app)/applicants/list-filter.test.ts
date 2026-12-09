import { describe, expect, it } from "vitest"
import { duplicateNationalIdMessage } from "./duplicate-national-id"
import {
  applicantListHref,
  applicantListOrderBy,
  applicantListWhere,
  parseApplicantListStatus,
} from "./list-filter"

describe("parseApplicantListStatus", () => {
  it("shows drafts to editors who ask for them", () => {
    expect(parseApplicantListStatus("draft", true)).toBe("draft")
  })

  it("never shows drafts to viewers, even with ?status=draft", () => {
    expect(parseApplicantListStatus("draft", false)).toBe("submitted")
  })

  it("defaults to submitted applications", () => {
    expect(parseApplicantListStatus(undefined, true)).toBe("submitted")
    expect(parseApplicantListStatus("submitted", true)).toBe("submitted")
    expect(parseApplicantListStatus(["draft"], true)).toBe("submitted")
    expect(parseApplicantListStatus("DRAFT", true)).toBe("submitted")
  })
})

describe("applicantListWhere", () => {
  it("filters by tab", () => {
    expect(applicantListWhere(parseApplicantListStatus("draft", true), "")).toEqual({ isDraft: true })
    expect(applicantListWhere(parseApplicantListStatus("draft", false), "")).toEqual({ isDraft: false })
    expect(applicantListWhere(parseApplicantListStatus(undefined, true), "")).toEqual({ isDraft: false })
  })

  it("keeps the search inside the selected tab", () => {
    const where = applicantListWhere("draft", "ทดสอบ")
    expect(where.isDraft).toBe(true)
    expect(where.OR).toContainEqual({ fullNameTh: { contains: "ทดสอบ", mode: "insensitive" } })
  })

  it("matches a national ID only when all 13 digits are given", () => {
    expect(applicantListWhere("draft", "1-1111-11111-11-1").OR).toContainEqual({ nationalId: "1111111111111" })
    expect(applicantListWhere("draft", "111111").OR).not.toContainEqual(
      expect.objectContaining({ nationalId: expect.anything() }),
    )
  })
})

describe("applicantListOrderBy", () => {
  it("puts the most recently edited draft first", () => {
    expect(applicantListOrderBy("draft")[0]).toEqual({ updatedAt: "desc" })
    expect(applicantListOrderBy("submitted")[0]).toEqual({ appliedAt: "desc" })
  })
})

describe("applicantListHref", () => {
  it("keeps the search and resets the page", () => {
    expect(applicantListHref("submitted", "")).toBe("/applicants")
    expect(applicantListHref("draft", "")).toBe("/applicants?status=draft")
    expect(applicantListHref("draft", "ทดสอบ ระบบ")).toBe(`/applicants?status=draft&q=${encodeURIComponent("ทดสอบ").replace(/%20/g, "+")}+${encodeURIComponent("ระบบ")}`)
  })
})

describe("duplicateNationalIdMessage", () => {
  it("says when the other application is a draft", () => {
    const message = duplicateNationalIdMessage({ id: 42, isDraft: true })
    expect(message).toContain("ใบสมัครเลขที่ 42")
    expect(message).toContain("ร่าง")
  })

  it("keeps the plain message for a submitted application", () => {
    expect(duplicateNationalIdMessage({ id: 42, isDraft: false })).toBe("เลขบัตรประชาชนนี้มีอยู่แล้วในใบสมัครเลขที่ 42")
    expect(duplicateNationalIdMessage()).toBe("เลขบัตรประชาชนนี้มีอยู่แล้วในใบสมัครอื่น")
  })
})
