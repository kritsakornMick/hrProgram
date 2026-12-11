import { describe, expect, it } from "vitest"
import { emptyApplicant, schemaFor } from "./schema"

const consentFields = [
  "consentCriminalCheck",
  "consentHealthCheck",
  "consentIdentity",
  "consentReference",
] as const

describe("public applicant consent validation", () => {
  it("requires all four consents for public submissions", () => {
    const result = schemaFor("submit", true).safeParse(emptyApplicant)

    expect(result.success).toBe(false)
    if (result.success) return

    const invalidFields = result.error.issues.map((issue) => issue.path[0])
    for (const field of consentFields) {
      expect(invalidFields).toContain(field)
    }
  })

  it("does not require consents for HR submissions with legacy values", () => {
    const result = schemaFor("submit").safeParse(emptyApplicant)

    expect(result.success).toBe(false)
    if (result.success) return

    const invalidFields = result.error.issues.map((issue) => issue.path[0])
    for (const field of consentFields) {
      expect(invalidFields).not.toContain(field)
    }
  })

  it("accepts each consent once selected on a public submission", () => {
    const values = {
      ...emptyApplicant,
      consentCriminalCheck: "ยินยอม",
      consentHealthCheck: "ยินยอม",
      consentIdentity: "ยินยอม",
      consentReference: "ยินยอม",
    }
    const result = schemaFor("submit", true).safeParse(values)

    expect(result.success).toBe(false)
    if (result.success) return

    const invalidFields = result.error.issues.map((issue) => issue.path[0])
    for (const field of consentFields) {
      expect(invalidFields).not.toContain(field)
    }
  })
})
