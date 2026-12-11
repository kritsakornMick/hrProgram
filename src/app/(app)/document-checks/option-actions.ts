"use server"

import type { ActionResult } from "@/lib/action-result"
import { normalizeOptionQuery } from "@/lib/options"
import { requireRole } from "@/lib/session"
import { type ApplicantOption, findApplicantOptions } from "./options"
import { DOCUMENT_CHECK_EDITORS } from "./permissions"

/** ช่องค้นหาผู้สมัครในฟอร์มตรวจเอกสาร (อ่านอย่างเดียว ไม่มีเลขบัตร/ที่อยู่) */
export async function searchApplicantOptions(query: string): Promise<ActionResult<ApplicantOption[]>> {
  const access = await requireRole(DOCUMENT_CHECK_EDITORS, "/document-checks")
  if (!access.ok) return access
  return { ok: true, data: await findApplicantOptions({ query: normalizeOptionQuery(query) }) }
}
