import "server-only"
import type { SearchOption } from "@/components/form/fields"
import type { Prisma } from "@/generated/prisma/client"
import { formatThaiDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { RECENT_OPTION_LIMIT, SEARCH_OPTION_LIMIT } from "@/lib/options"
import { parseId } from "@/lib/validators"

/** ผู้สมัครให้เลือกในฟอร์มตรวจเอกสาร (ไม่ส่งเลขบัตร/ที่อยู่ไป browser) */
export type ApplicantOption = SearchOption & {
  fullNameTh: string
  position: string | null
  appliedAtLabel: string
}

const applicantOptionSelect = {
  id: true,
  fullNameTh: true,
  position: true,
  appliedAt: true,
} satisfies Prisma.ApplicantSelect

type ApplicantOptionRow = Prisma.ApplicantGetPayload<{ select: typeof applicantOptionSelect }>

function toApplicantOption(a: ApplicantOptionRow): ApplicantOption {
  return {
    value: String(a.id),
    label: `#${a.id} — ${a.fullNameTh}${a.position ? ` (${a.position})` : ""}`,
    fullNameTh: a.fullNameTh,
    position: a.position,
    appliedAtLabel: formatThaiDate(a.appliedAt),
  }
}

/**
 * query ว่าง = ใบสมัครล่าสุด 30 รายการ, มีคำค้น = ค้นจากเลขที่ (APP-0012 หรือ 12) ชื่อไทย/อังกฤษ ตำแหน่ง
 * ไม่รวมใบสมัครที่ยังเป็นร่าง, includeId = ผู้สมัครที่ฟอร์มเลือกไว้แล้ว (ใส่ไว้บนสุดเสมอ)
 */
export async function findApplicantOptions({
  query = "",
  includeId,
}: {
  query?: string
  includeId?: number | null
}): Promise<ApplicantOption[]> {
  const q = query.trim()
  const id = parseId(q.replace(/^#|^APP-0*/i, ""))
  const rows = await db.applicant.findMany({
    where: {
      isDraft: false,
      ...(q
        ? {
            OR: [
              ...(id ? [{ id }] : []),
              { fullNameTh: { contains: q, mode: "insensitive" } },
              { fullNameEn: { contains: q, mode: "insensitive" } },
              { position: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { id: "desc" },
    take: q ? SEARCH_OPTION_LIMIT : RECENT_OPTION_LIMIT,
    select: applicantOptionSelect,
  })
  const options = rows.map(toApplicantOption)

  if (includeId && !rows.some((r) => r.id === includeId)) {
    const current = await db.applicant.findUnique({ where: { id: includeId }, select: applicantOptionSelect })
    if (current) options.unshift(toApplicantOption(current))
  }
  return options
}
