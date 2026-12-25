import "server-only"
import type { SearchOption } from "@/components/form/fields"
import type { Prisma } from "@/generated/prisma/client"
import { CUSTOMER_CANCELLED_STATUS } from "@/lib/contract-expiry"
import { formatThaiDate } from "@/lib/dates"
import { db } from "@/lib/db"
import { RECENT_OPTION_LIMIT, SEARCH_OPTION_LIMIT } from "@/lib/options"
import { parseId } from "@/lib/validators"
import { INTERVIEW_PASSED } from "./schema"

/*
 * ตัวเลือก "การสัมภาษณ์" และ "ผู้สมัครที่ตรวจเอกสารแล้ว" สำหรับช่องเลือกในฟอร์มต่างๆ
 * ดึงทีละไม่กี่สิบรายการ (ล่าสุด หรือตามคำค้น) ไม่ส่งเลขบัตร/ที่อยู่ไป browser
 */

/** หน่วยงานที่เลือกในใบสัมภาษณ์ได้: ไม่รวมที่การตลาดยกเลิกแล้ว (includeId = ที่บันทึกไว้เดิม ต้องยังแสดง) */
export function selectableCustomers(includeId?: number | null): Prisma.CustomerWhereInput {
  return {
    OR: [
      { status: null },
      { status: { not: CUSTOMER_CANCELLED_STATUS } },
      ...(includeId ? [{ id: includeId }] : []),
    ],
  }
}

export type InterviewOptionFilter = {
  /** เฉพาะผล "ผ่าน" (หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน ตาม Access) */
  passedOnly?: boolean
}

const interviewOptionSelect = {
  id: true,
  interviewedAt: true,
  startDate: true,
  position: true,
  result: true,
  customer: { select: { name: true } },
  documentCheck: { select: { applicant: { select: { fullNameTh: true } } } },
} satisfies Prisma.InterviewSelect

type InterviewOptionRow = Prisma.InterviewGetPayload<{ select: typeof interviewOptionSelect }>

function toInterviewOption(i: InterviewOptionRow, filter: InterviewOptionFilter): SearchOption {
  return {
    value: String(i.id),
    label: [
      `#${i.id}`,
      i.documentCheck.applicant.fullNameTh,
      i.interviewedAt ? `สัมภาษณ์ ${formatThaiDate(i.interviewedAt)}` : null,
      filter.passedOnly && i.startDate ? `เริ่มงาน ${formatThaiDate(i.startDate)}` : null,
      i.customer?.name,
      i.position,
      i.result,
    ]
      .filter(Boolean)
      .join(" · "),
  }
}

/**
 * การสัมภาษณ์ให้เลือกในฟอร์มเอกสาร (หนังสือส่งตัว 2 แบบ หนังสือมอบอำนาจ สัญญาค้ำ)
 * - query ว่าง = ล่าสุด 30 รายการ, มีคำค้น = ค้นจากเลขที่ ชื่อผู้สมัคร หน่วยงาน ตำแหน่ง (ไม่เกิน 50)
 * - includeId: รายการที่ฟอร์มเลือกไว้แล้ว ใส่ไว้บนสุดเสมอ (แม้ผลจะเปลี่ยนไปภายหลังจนไม่ตรงตัวกรอง)
 */
export async function findInterviewOptions({
  query = "",
  filter = {},
  includeId,
}: {
  query?: string
  filter?: InterviewOptionFilter
  includeId?: number | null
}): Promise<SearchOption[]> {
  const q = query.trim()
  const id = parseId(q.replace(/^#/, ""))
  const rows = await db.interview.findMany({
    where: {
      documentCheck: { applicant: { isDraft: false } },
      ...(filter.passedOnly ? { result: INTERVIEW_PASSED } : {}),
      ...(q
        ? {
            OR: [
              ...(id ? [{ id }] : []),
              { documentCheck: { applicant: { fullNameTh: { contains: q, mode: "insensitive" } } } },
              { customer: { name: { contains: q, mode: "insensitive" } } },
              { position: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ interviewedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
    take: q ? SEARCH_OPTION_LIMIT : RECENT_OPTION_LIMIT,
    select: interviewOptionSelect,
  })
  const options = rows.map((r) => toInterviewOption(r, filter))

  if (includeId && !rows.some((r) => r.id === includeId)) {
    const current = await db.interview.findUnique({ where: { id: includeId }, select: interviewOptionSelect })
    if (current) options.unshift(toInterviewOption(current, filter))
  }
  return options
}

/** ผู้สมัครที่ตรวจเอกสารแล้ว (1 รายการ = แบบตรวจเอกสาร 1 ใบ) ให้เลือกในฟอร์มบันทึกผลสัมภาษณ์ */
export type DocumentCheckOption = SearchOption & {
  applicantName: string
  appliedAt: string
  appliedPosition: string
  expectedSalary: string
}

const documentCheckOptionSelect = {
  id: true,
  applicant: { select: { fullNameTh: true, appliedAt: true, position: true, expectedSalary: true } },
} satisfies Prisma.DocumentCheckSelect

type DocumentCheckOptionRow = Prisma.DocumentCheckGetPayload<{ select: typeof documentCheckOptionSelect }>

function toDocumentCheckOption(d: DocumentCheckOptionRow): DocumentCheckOption {
  const a = d.applicant
  return {
    value: String(d.id),
    label: `DC-${String(d.id).padStart(4, "0")} - ${a.fullNameTh} (${a.position || "ไม่ระบุตำแหน่ง"})`,
    applicantName: a.fullNameTh,
    appliedAt: formatThaiDate(a.appliedAt),
    appliedPosition: a.position ?? "",
    expectedSalary: a.expectedSalary ? Number(a.expectedSalary).toLocaleString("th-TH") : "-",
  }
}

/** query ว่าง = ล่าสุด 30 รายการ, มีคำค้น = ค้นจากเลขที่ (DC-0012 หรือ 12) ชื่อ ตำแหน่ง */
export async function findDocumentCheckOptions({
  query = "",
  includeId,
}: {
  query?: string
  includeId?: number | null
}): Promise<DocumentCheckOption[]> {
  const q = query.trim()
  const id = parseId(q.replace(/^DC-0*/i, ""))
  const rows = await db.documentCheck.findMany({
    where: {
      applicant: { isDraft: false },
      ...(q
        ? {
            OR: [
              ...(id ? [{ id }] : []),
              { applicant: { fullNameTh: { contains: q, mode: "insensitive" } } },
              { applicant: { position: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: { id: "desc" },
    take: q ? SEARCH_OPTION_LIMIT : RECENT_OPTION_LIMIT,
    select: documentCheckOptionSelect,
  })
  const options = rows.map(toDocumentCheckOption)

  if (includeId && !rows.some((r) => r.id === includeId)) {
    const current = await db.documentCheck.findUnique({ where: { id: includeId }, select: documentCheckOptionSelect })
    if (current) options.unshift(toDocumentCheckOption(current))
  }
  return options
}
