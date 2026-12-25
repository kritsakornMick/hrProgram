import { describe, expect, it } from "vitest"
import { customerWorkersSchema, emptyCustomerWorker } from "./schema"

describe("customerWorkersSchema พนักงานและอุปกรณ์", () => {
  const issuePaths = (workers: object[]) =>
    customerWorkersSchema
      .safeParse({ workers: workers.map((worker) => ({ ...emptyCustomerWorker, ...worker })) })
      .error?.issues.map((issue) => issue.path.join("."))

  it("พิมพ์ชื่อเองได้หลายคนโดยไม่ต้องเลือกจากการสัมภาษณ์", () => {
    expect(issuePaths([{ name: "ทดสอบ หนึ่ง", equipment: "เสื้อ 2 ตัว" }, { name: "ทดสอบ สอง" }])).toBeUndefined()
  })

  it("บังคับชื่อพนักงาน และแถวว่างหลายแถวไม่ถูกนับเป็นชื่อซ้ำ", () => {
    const result = issuePaths([{ name: "" }, { name: " " }])
    expect(result).toEqual(["workers.0.name", "workers.1.name"])
  })

  it("ไม่ให้เลือกการสัมภาษณ์เดิมหรือใส่ชื่อเดิมซ้ำ", () => {
    expect(issuePaths([{ interviewId: "10", name: "ทดสอบ หนึ่ง" }, { interviewId: "10", name: "ทดสอบ สอง" }])).toEqual([
      "workers.1.name",
    ])
    expect(issuePaths([{ interviewId: "10", name: " ทดสอบ หนึ่ง " }, { name: "ทดสอบ หนึ่ง" }])).toEqual(["workers.1.name"])
  })

  it("วันสิ้นสุดต้องไม่ก่อนวันเริ่มงาน", () => {
    expect(issuePaths([{ name: "ทดสอบ", startDate: "2026-06-01", endDate: "2026-01-01" }])).toEqual(["workers.0.endDate"])
  })
})
