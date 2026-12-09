import { describe, expect, it } from "vitest"
import { composeApplicantAddress } from "./compose"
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

  const previous = {
    currentAddress: "เลขที่ 11 หมู่ 2 ถนนสมมติเดิม ต.ตัวอย่างเดิม อ.ตัวอย่างเหนือ จ.เชียงใหม่",
    addressNo: "11",
    moo: "2",
    road: "สมมติเดิม",
    subdistrict: "ตัวอย่างเดิม",
    district: "ตัวอย่างเหนือ",
    province: "เชียงใหม่",
  }
  const newAddress = "เลขที่ 22 หมู่ 7 ถนนสมมติใหม่ ต.ตัวอย่างใหม่ อ.ตัวอย่างอีสาน จ.ขอนแก่น"

  it("replaces all six stored parts when the contact address changes", () => {
    const data = toApplicantData({ ...emptyApplicant, ...previous, currentAddress: newAddress }, previous)

    expect(data).toMatchObject({
      currentAddress: newAddress,
      addressNo: "22",
      moo: "7",
      road: "สมมติใหม่",
      subdistrict: "ตัวอย่างใหม่",
      district: "ตัวอย่างอีสาน",
      province: "ขอนแก่น",
    })
  })

  it("clears missing parts when the new address has no village number", () => {
    const data = toApplicantData({ ...emptyApplicant, ...previous, currentAddress: "เลขที่ 22 จ.ขอนแก่น" }, previous)

    expect(data).toMatchObject({
      addressNo: "22", moo: null, road: null, subdistrict: null, district: null, province: "ขอนแก่น",
    })
  })

  it("keeps the stored parts when the same free-form address cannot be parsed", () => {
    const stored = { ...previous, currentAddress: "ติดต่อที่อาคารตัวอย่าง" }
    const data = toApplicantData({ ...emptyApplicant, currentAddress: stored.currentAddress }, stored)

    expect(data).toMatchObject(stored)
  })

  it("keeps legacy parts when the composed address shown in the form is unchanged", () => {
    const stored = { ...previous, currentAddress: null, road: "ถนนสมมติเดิม" }
    const displayed = composeApplicantAddress(stored)
    const data = toApplicantData({ ...emptyApplicant, currentAddress: displayed }, stored)

    expect(data).toMatchObject({ ...stored, currentAddress: displayed })
  })

  it("clears every part when an address is removed from a draft", () => {
    const data = toApplicantData({ ...emptyApplicant, ...previous, currentAddress: "" }, previous)

    expect(data).toMatchObject({
      currentAddress: null, addressNo: null, moo: null, road: null, subdistrict: null, district: null, province: null,
    })
  })

  it("derives a new application's address from the submitted text even with stale OCR suggestions", () => {
    const data = toApplicantData({ ...emptyApplicant, ...previous, currentAddress: "จ.ขอนแก่น" })

    expect(data).toMatchObject({
      addressNo: null, moo: null, road: null, subdistrict: null, district: null, province: "ขอนแก่น",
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
