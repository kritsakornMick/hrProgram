import { z } from "zod"
import { optionalIdString, optionalText, requiredDate, requiredIdString, requiredText } from "@/lib/validators"

/*
 * กติกาตรวจข้อมูลหนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน (#10) — ใช้ทั้งในฟอร์มและใน Server Action
 * ทุกช่องเป็น string (ช่องว่าง = "") แปลงเป็นตัวเลข/วันที่/null ตอนบันทึก (ดู data.ts)
 * ข้อมูลพนักงาน (ชื่อ ที่อยู่ เลขบัตร อายุ วุฒิ โทรศัพท์ วันที่เริ่มงาน) ไม่ได้กรอกที่นี่ ดึงจากการสัมภาษณ์ที่เลือก
 */

export const assignmentSchema = z.object({
  interviewId: requiredIdString("การสัมภาษณ์"),
  letterNo: optionalText(50),
  documentDate: requiredDate("วันที่ทำหนังสือ"),
  addressedTo: requiredText("เรียน (ผู้รับหนังสือ)", 200),
  issuedById: optionalIdString("กรุณาเลือกพนักงานจากรายการ"),
})

export type AssignmentInput = z.infer<typeof assignmentSchema>

export const emptyAssignment: AssignmentInput = {
  interviewId: "",
  letterNo: "",
  documentDate: "",
  addressedTo: "",
  issuedById: "",
}
