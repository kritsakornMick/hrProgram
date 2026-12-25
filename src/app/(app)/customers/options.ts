import "server-only"

import type { SearchOption } from "@/components/form/fields"
import { db } from "@/lib/db"

const INTERVIEW_PASSED_VALUES = new Set(["ผ่าน", "passed", "pass"])

export async function findCustomerInterviewOptions(params: {
  customerId: number
  query?: string
  includeInterviewId?: number | null
}): Promise<SearchOption[]> {
  const q = params.query?.trim() ?? ""

  const rows = await db.interview.findMany({
    where: {
      customerId: params.customerId,
      ...(q
        ? {
            OR: [
              { position: { contains: q, mode: "insensitive" as const } },
              {
                documentCheck: {
                  applicant: {
                    fullNameTh: { contains: q, mode: "insensitive" as const },
                  },
                },
              },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      result: true,
      position: true,
      documentCheck: {
        select: {
          applicant: {
            select: {
              fullNameTh: true,
            },
          },
        },
      },
    },
    orderBy: { id: "desc" },
    take: 50,
  })

  const filtered = rows.filter((row) => {
    if (params.includeInterviewId && row.id === params.includeInterviewId) return true
    const normalized = (row.result ?? "").trim().toLowerCase()
    return INTERVIEW_PASSED_VALUES.has(normalized) || normalized.includes("ผ่าน")
  })

  return filtered.slice(0, 30).map((row) => {
    const fullName = row.documentCheck?.applicant?.fullNameTh?.trim() || `ผู้ผ่านสัมภาษณ์ #${row.id}`
    const position = row.position?.trim()
    return {
      value: String(row.id),
      label: position ? `${fullName} (${position})` : fullName,
    }
  })
}