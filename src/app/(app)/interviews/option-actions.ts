"use server"

import { ASSIGNMENT_EDITORS } from "@/app/(app)/assignment-letters/permissions"
import { BACKGROUND_CHECK_EDITORS } from "@/app/(app)/background-checks/permissions"
import { EMPLOYMENT_CONTRACT_EDITORS } from "@/app/(app)/employment-contracts/permissions"
import { GUARANTEE_CONTRACT_EDITORS } from "@/app/(app)/guarantee-contracts/permissions"
import { REFERRAL_EDITORS } from "@/app/(app)/interview-referrals/permissions"
import type { SearchOption } from "@/components/form/fields"
import type { ActionResult } from "@/lib/action-result"
import { normalizeOptionQuery } from "@/lib/options"
import { HR_ROLES, type Role } from "@/lib/permissions"
import { requireRole } from "@/lib/session"
import { type DocumentCheckOption, findDocumentCheckOptions, findInterviewOptions } from "./options"
import type { InterviewPickerMenu } from "./picker-menus"

/*
 * Server Action สำหรับช่องค้นหาใน SearchSelectField (อ่านอย่างเดียว ไม่ต้อง audit เพราะไม่มีเลขบัตร/ที่อยู่)
 */

/**
 * ฟอร์มเอกสารที่มีช่องเลือกการสัมภาษณ์ และสิทธิ์ของฟอร์มนั้น
 * เช็คสิทธิ์ "แก้ไข" ของเมนูเอกสารที่เรียกใช้ ไม่ใช่เมนูสัมภาษณ์
 * (ฝ่ายที่แก้หนังสือส่งตัวได้แต่ดูเมนูสัมภาษณ์อย่างเดียว ต้องเลือกผู้สมัครได้)
 */
const INTERVIEW_PICKER_ROLES: Record<InterviewPickerMenu, readonly Role[]> = {
  "/employment-contracts": EMPLOYMENT_CONTRACT_EDITORS,
  "/background-checks": BACKGROUND_CHECK_EDITORS,
  "/interview-referrals": REFERRAL_EDITORS,
  "/assignment-letters": ASSIGNMENT_EDITORS,
  "/guarantee-contracts": GUARANTEE_CONTRACT_EDITORS,
}

export async function searchInterviewOptions(
  menu: InterviewPickerMenu,
  query: string,
  filter?: { passedOnly?: boolean },
): Promise<ActionResult<SearchOption[]>> {
  // ค่า menu มาจาก browser: รับเฉพาะเมนูในรายการ (กันส่งเมนูอื่นมาเพื่อข้ามการเช็คสิทธิ์)
  if (typeof menu !== "string" || !Object.hasOwn(INTERVIEW_PICKER_ROLES, menu)) {
    return { ok: false, error: "บัญชีนี้ไม่มีสิทธิ์ทำรายการ กรุณาติดต่อผู้ดูแลระบบ" }
  }
  const access = await requireRole(INTERVIEW_PICKER_ROLES[menu], menu)
  if (!access.ok) return access
  const options = await findInterviewOptions({
    query: normalizeOptionQuery(query),
    filter: { passedOnly: filter?.passedOnly === true },
  })
  return { ok: true, data: options }
}

/** ช่องเลือกรายการตรวจเอกสารในฟอร์มสัมภาษณ์ */
export async function searchDocumentCheckOptions(query: string): Promise<ActionResult<DocumentCheckOption[]>> {
  const access = await requireRole(HR_ROLES, "/interviews")
  if (!access.ok) return access
  return { ok: true, data: await findDocumentCheckOptions({ query: normalizeOptionQuery(query) }) }
}
