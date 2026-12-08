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

  it("persists separately entered address fields when the free-form address has no address parts", () => {
    const data = toApplicantData({
      ...emptyApplicant,
      currentAddress: "ติดต่อผ่านพี่สาว โทร 0800000000",
      addressNo: "99/1",
      moo: "5",
      subdistrict: "บางแก้ว",
      district: "บางพลี",
      province: "สมุทรปราการ",
    })

    expect(data).toMatchObject({
      addressNo: "99/1",
      moo: "5",
      subdistrict: "บางแก้ว",
      district: "บางพลี",
      province: "สมุทรปราการ",
    })
  })

  it("prefers a separately selected province over the one parsed from the free-form address", () => {
    const data = toApplicantData({
      ...emptyApplicant,
      currentAddress: "บ้านเลขที่ 12/3 หมู่ 4 ตำบลบางแก้ว อำเภอบางพลี จังหวัดนนทบุรี",
      province: "กรุงเทพมหานคร",
    })

    expect(data).toMatchObject({
      addressNo: "12/3",
      moo: "4",
      subdistrict: "บางแก้ว",
      district: "บางพลี",
      province: "กรุงเทพมหานคร",
    })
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
