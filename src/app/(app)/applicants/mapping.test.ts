import { describe, expect, it } from "vitest"
import { toApplicantData } from "./mapping"
import { emptyApplicant } from "./schema"

describe("toApplicantData", () => {
  it("persists the form2 address and derives legacy address parts", () => {
    const data = toApplicantData({
      ...emptyApplicant,
      currentAddress: "บ้านเลขที่ 12/3 หมู่ 4 ถนนสุขสวัสดิ์ ตำบลบางปะกอก อำเภอราษฎร์บูรณะ จังหวัดกรุงเทพมหานคร",
      otherSkills: "ขับรถโฟล์คลิฟท์",
      applicantSignature: "ผู้สมัครตัวอย่าง",
      signatureDate: "2026-12-02",
    })

    expect(data).toMatchObject({
      currentAddress: "บ้านเลขที่ 12/3 หมู่ 4 ถนนสุขสวัสดิ์ ตำบลบางปะกอก อำเภอราษฎร์บูรณะ จังหวัดกรุงเทพมหานคร",
      addressNo: "12/3",
      moo: "4",
      road: "สุขสวัสดิ์",
      subdistrict: "บางปะกอก",
      district: "ราษฎร์บูรณะ",
      province: "กรุงเทพมหานคร",
      otherSkills: "ขับรถโฟล์คลิฟท์",
      applicantSignature: "ผู้สมัครตัวอย่าง",
    })
    expect(data.signatureDate).toBeInstanceOf(Date)
  })

  it("keeps a recognized Thai province when the address is written in English", () => {
    const data = toApplicantData({
      ...emptyApplicant,
      currentAddress: "Thung Song District, Nakhon Si Thammarat Province",
    })

    expect(data.district).toBe("Thung Song")
    expect(data.province).toBe("นครศรีธรรมราช")
  })
})
