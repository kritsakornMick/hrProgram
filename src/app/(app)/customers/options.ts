import "server-only"

import type { SearchOption } from "@/components/form/fields"
import { formatThaiDate, toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { RECENT_OPTION_LIMIT, SEARCH_OPTION_LIMIT } from "@/lib/options"
import { parseId } from "@/lib/validators"
import { INTERVIEW_PASSED } from "../interviews/schema"

/** คนที่ผ่านสัมภาษณ์ของหน่วยงาน พร้อมข้อมูลที่เติมลงรายชื่อพนักงานให้ทันที */
export type CustomerInterviewOption = SearchOption & {
  name: string
  position: string
  startDate: string
}

/** เฉพาะการสัมภาษณ์ของหน่วยงานนี้ที่ผล "ผ่าน" (query ว่าง = ล่าสุด 30 รายการ) ไม่ส่งเลขบัตรไป browser */
export async function findCustomerInterviewOptions({
  customerId,
  query = "",
}: {
  customerId: number
  query?: string
}): Promise<CustomerInterviewOption[]> {
  const q = query.trim()
  const id = parseId(q.replace(/^#/, ""))
  const rows = await db.interview.findMany({
    where: {
      customerId,
      result: INTERVIEW_PASSED,
      documentCheck: { applicant: { isDraft: false } },
      ...(q
        ? {
            OR: [
              ...(id ? [{ id }] : []),
              { documentCheck: { applicant: { fullNameTh: { contains: q, mode: "insensitive" } } } },
              { position: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { id: "desc" },
    take: q ? SEARCH_OPTION_LIMIT : RECENT_OPTION_LIMIT,
    select: {
      id: true,
      position: true,
      startDate: true,
      documentCheck: { select: { applicant: { select: { fullNameTh: true } } } },
    },
  })

  return rows.map((row) => {
    const name = row.documentCheck.applicant.fullNameTh
    return {
      value: String(row.id),
      label: [`#${row.id}`, name, row.position, row.startDate ? `เริ่มงาน ${formatThaiDate(row.startDate)}` : null]
        .filter(Boolean)
        .join(" · "),
      name,
      position: row.position ?? "",
      startDate: toDateInput(row.startDate),
    }
  })
}
