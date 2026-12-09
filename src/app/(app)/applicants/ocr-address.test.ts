import { describe, expect, it } from "vitest"
import { toApplicantData } from "./mapping"
import { parseApplicantOcrDocuments, withComposedAddress } from "./ocr-parser"
import { emptyApplicant } from "./schema"

/** จำลองหน้าฟอร์ม: applyOcrFields กรอกเฉพาะช่องที่ยังว่าง แล้วบันทึกผ่าน toApplicantData */
function saveFromOcr(fields: Record<string, unknown>) {
  const input = { ...emptyApplicant }
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "string" && key in input) Object.assign(input, { [key]: value })
  }
  return toApplicantData(input)
}

describe("OCR address written on separate lines", () => {
  const resume = {
    label: "เรซูเม่",
    kind: "RESUME",
    text: ["ชื่อ: ทดสอบ ระบบ", "บ้านเลขที่: 99/1", "หมู่: 4", "ตำบล: สุเทพ", "อำเภอ: เมืองเชียงใหม่", "จังหวัด: เชียงใหม่"].join(
      "\n",
    ),
  }

  it("fills the contact address from the separate parts", () => {
    const fields = parseApplicantOcrDocuments([resume])
    expect(fields.currentAddress).toBe("บ้านเลขที่ 99/1 หมู่ 4 ตำบลสุเทพ อำเภอเมืองเชียงใหม่ จังหวัดเชียงใหม่")
  })

  it("keeps every part when the application is saved", () => {
    const saved = saveFromOcr(parseApplicantOcrDocuments([resume]))
    expect(saved).toMatchObject({
      currentAddress: "บ้านเลขที่ 99/1 หมู่ 4 ตำบลสุเทพ อำเภอเมืองเชียงใหม่ จังหวัดเชียงใหม่",
      addressNo: "99/1",
      moo: "4",
      subdistrict: "สุเทพ",
      district: "เมืองเชียงใหม่",
      province: "เชียงใหม่",
    })
  })
})

describe("withComposedAddress", () => {
  it("keeps an address the document already gave", () => {
    const fields = { currentAddress: "12 ถนนทดสอบ เขตบางรัก กรุงเทพมหานคร", province: "เชียงใหม่" }
    expect(withComposedAddress(fields)).toBe(fields)
  })

  it("leaves fields without any address part unchanged", () => {
    const fields = { firstNameTh: "ทดสอบ" }
    expect(withComposedAddress(fields)).toEqual({ firstNameTh: "ทดสอบ" })
  })

  it("composes from whatever parts were read", () => {
    expect(withComposedAddress({ province: "ขอนแก่น" }).currentAddress).toBe("จังหวัดขอนแก่น")
  })
})
