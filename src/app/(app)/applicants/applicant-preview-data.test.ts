import { describe, expect, it } from "vitest"
import { emptyApplicant } from "./schema"
import { toApplicantApplicationPreview } from "./applicant-preview-data"

describe("toApplicantApplicationPreview", () => {
  it("maps entered values and safely omits incomplete numeric and date values", () => {
    const preview = toApplicantApplicationPreview(
      {
        ...emptyApplicant,
        appliedAt: "2026-03-04",
        titleTh: "นางสาว",
        firstNameTh: "สมหญิง",
        lastNameTh: "ใจดี",
        firstNameEn: "Somying",
        lastNameEn: "Jaidee",
        position: "พนักงานคลังสินค้า",
        siblingsCount: "3",
        birthOrder: ".",
        speakLevel: "ดี",
        readLevel: "พอใช้",
        birthDate: "invalid-date",
      },
      "blob:applicant-photo",
    )

    expect(preview.appliedAt).toEqual(new Date("2026-03-04T00:00:00.000Z"))
    expect(preview.position).toBe("พนักงานคลังสินค้า")
    expect(preview.fullNameTh).toBe("นางสาวสมหญิง ใจดี")
    expect(preview.fullNameEn).toBe("Miss Somying Jaidee")
    expect(preview.siblingsCount).toBe(3)
    expect(preview.birthOrder).toBeNull()
    expect(preview.birthDate).toBeNull()
    expect(preview.languageDetail).toBe("พูด: ดี, อ่าน: พอใช้")
    expect(preview.applicantPhotoUrl).toBe("blob:applicant-photo")
  })
})
