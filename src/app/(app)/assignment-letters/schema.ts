import { z } from "zod"
import {
  emptyReferral,
  letterFieldsShape,
  referralPartyFields,
  type ReferralPartyFields,
} from "@/app/(app)/interview-referrals/schema"
import type { ReferralParties } from "@/app/(app)/interview-referrals/types"
import { optionalDateInput } from "@/lib/validators"

/*
 * กติกาตรวจข้อมูลหนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน (#10) — ใช้ทั้งในฟอร์มและใน Server Action
 * ทุกช่องเป็น string (ช่องว่าง = "") แปลงเป็นตัวเลข/วันที่/null ตอนบันทึก (ดู data.ts)
 * ทุกช่องว่างบนหนังสือกรอกได้ในฟอร์ม ยกเว้นลายเซ็น
 * ช่องร่วมกับหนังสือส่งตัวเพื่อเข้าสัมภาษณ์ (letterFieldsShape) + วันที่เริ่มงาน
 * ค่าเริ่มต้นดึงจากใบสมัครและการสัมภาษณ์ที่เลือก แก้ในหนังสือได้ และเก็บแยกในหนังสือ (ไม่แก้ใบสมัคร)
 */

export const assignmentSchema = z.object({
  ...letterFieldsShape,
  startDate: optionalDateInput,
})

export type AssignmentInput = z.infer<typeof assignmentSchema>

export const emptyAssignment: AssignmentInput = { ...emptyReferral, startDate: "" }

/** ช่องที่ดึงจากใบสมัคร/การสัมภาษณ์ได้ (เติมให้เมื่อเลือกการสัมภาษณ์) */
export type AssignmentPartyFields = ReferralPartyFields & Pick<AssignmentInput, "startDate">

/** ค่าของช่องพนักงาน/หน่วยงาน/วันที่เริ่มงานจากการสัมภาษณ์ (อายุนับถึงวันที่ทำหนังสือ) */
export function assignmentPartyFields(parties: ReferralParties, documentDate: string): AssignmentPartyFields {
  return { ...referralPartyFields(parties, documentDate), startDate: parties.startDate }
}
