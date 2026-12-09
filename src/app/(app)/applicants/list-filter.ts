import type { Prisma } from "@/generated/prisma/client"
import { nationalIdSearchTerm } from "@/lib/pdpa"

/** แท็บของหน้ารายการใบสมัคร: ใบที่ส่งแล้ว หรือใบที่บันทึกร่างไว้ */
export type ApplicantListStatus = "submitted" | "draft"

/**
 * อ่านแท็บจาก ?status= (ค่าผิดหรือไม่มี = ใบที่ส่งแล้ว)
 * ร่างเห็นได้เฉพาะผู้ที่แก้ใบสมัครได้ viewer ส่ง ?status=draft มาก็ได้แท็บใบที่ส่งแล้ว (ตรวจฝั่ง server ไม่ใช่แค่ซ่อนปุ่ม)
 */
export function parseApplicantListStatus(value: unknown, canEdit: boolean): ApplicantListStatus {
  return canEdit && value === "draft" ? "draft" : "submitted"
}

/** เงื่อนไขค้นหาของหน้ารายการใบสมัคร ตามแท็บและคำค้น (ชื่อ, เบอร์มือถือ หรือเลขบัตรครบ 13 หลัก) */
export function applicantListWhere(status: ApplicantListStatus, query: string): Prisma.ApplicantWhereInput {
  const digits = query.replace(/[\s-]/g, "")
  const nationalId = nationalIdSearchTerm(query)

  return {
    isDraft: status === "draft",
    ...(query
      ? {
          OR: [
            { fullNameTh: { contains: query, mode: "insensitive" } },
            { fullNameEn: { contains: query, mode: "insensitive" } },
            { mobilePhone: { contains: query } },
            ...(/^\d+$/.test(digits) ? [{ mobilePhone: { contains: digits } }] : []),
            ...(nationalId ? [{ nationalId }] : []),
          ],
        }
      : {}),
  }
}

/** ลิงก์ไปแท็บที่เลือก โดยคงคำค้นไว้และเริ่มที่หน้า 1 */
export function applicantListHref(status: ApplicantListStatus, query: string): string {
  const params = new URLSearchParams()
  if (status === "draft") params.set("status", "draft")
  if (query) params.set("q", query)
  const qs = params.toString()
  return qs ? `/applicants?${qs}` : "/applicants"
}

/** ร่างเรียงตามที่แก้ล่าสุด (ร่างที่ทำค้างไว้จะอยู่บนสุด) ใบที่ส่งแล้วเรียงตามวันที่สมัคร */
export function applicantListOrderBy(status: ApplicantListStatus): Prisma.ApplicantOrderByWithRelationInput[] {
  return status === "draft" ? [{ updatedAt: "desc" }, { id: "desc" }] : [{ appliedAt: "desc" }, { id: "desc" }]
}
