import { z } from "zod"
import { requiredDate, requiredIdString } from "@/lib/validators"

/*
 * สัญญาจ้างงาน (#8) ตามตาราง EmploymentContract (ใน Access คือ ~TMPCLP ที่ใช้กับ rpt-สัญญาจ้างงาน)
 * บันทึกแค่ "การสัมภาษณ์ที่ผ่าน" กับ "วันที่ทำสัญญา" ข้อมูลอื่นในสัญญา (ชื่อ ตำแหน่ง ค่าจ้าง วันเริ่มงาน)
 * ดึงจากใบสมัครและการสัมภาษณ์ แล้วพิมพ์จากหน้า /documents (แบบ "สัญญาจ้างงาน")
 */
export const employmentContractSchema = z.object({
  interviewId: requiredIdString("การสัมภาษณ์"),
  contractDate: requiredDate("วันที่ทำสัญญา"),
})

export type EmploymentContractInput = z.infer<typeof employmentContractSchema>

export const emptyEmploymentContract: EmploymentContractInput = { interviewId: "", contractDate: "" }
