"use server"

import type { SearchOption } from "@/components/form/fields"
import type { ActionResult } from "@/lib/action-result"
import { normalizeOptionQuery } from "@/lib/options"
import { HR_ROLES } from "@/lib/permissions"
import { requireRole } from "@/lib/session"
import { type DocumentCheckOption, findDocumentCheckOptions, findInterviewOptions } from "./options"

/*
 * Server Action สำหรับช่องค้นหาใน SearchSelectField (อ่านอย่างเดียว ไม่ต้อง audit เพราะไม่มีเลขบัตร/ที่อยู่)
 * ฟอร์มที่ใช้ช่องเหล่านี้เปิดได้เฉพาะ admin/hr จึงจำกัดสิทธิ์เท่ากัน
 */

export async function searchInterviewOptions(
  query: string,
  filter?: { passedOnly?: boolean },
): Promise<ActionResult<SearchOption[]>> {
  const access = await requireRole(HR_ROLES, "/interviews")
  if (!access.ok) return access
  const options = await findInterviewOptions({
    query: normalizeOptionQuery(query),
    filter: { passedOnly: filter?.passedOnly === true },
  })
  return { ok: true, data: options }
}

export async function searchDocumentCheckOptions(query: string): Promise<ActionResult<DocumentCheckOption[]>> {
  const access = await requireRole(HR_ROLES, "/interviews")
  if (!access.ok) return access
  return { ok: true, data: await findDocumentCheckOptions({ query: normalizeOptionQuery(query) }) }
}
