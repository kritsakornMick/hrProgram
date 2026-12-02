import { z } from "zod"
import {
  applicantObject,
  checkRelatedFields,
  checkRequiredFields,
  emptyApplicant,
  type ApplicantInput,
} from "@/app/(app)/applicants/schema"

/*
 * กติกาตรวจข้อมูลหน้าสมัครงานออนไลน์ (/apply) — ใช้ทั้งในฟอร์มและใน Server Action
 * ใช้ช่องและช่องบังคับชุดเดียวกับใบสมัครในระบบ (applicants/schema.ts) แก้ที่นั่นที่เดียว
 * เพิ่มเฉพาะของหน้าสาธารณะ:
 * - ต้องเลือกความยินยอมครบ 4 ข้อ (ยินยอม/ไม่ยินยอม) และติ๊กรับรองข้อมูล
 * - website = ช่องดักบอต (ซ่อนจากคน ถ้ามีค่าแปลว่าบอตกรอก)
 */

const CONSENT_FIELDS = ["consentCriminalCheck", "consentHealthCheck", "consentIdentity", "consentReference"] as const

export const publicApplySchema = applicantObject
  .extend({
    certify: z.boolean(),
    website: z.string().max(200),
  })
  .superRefine((d, ctx) => {
    checkRelatedFields(d, ctx)
    checkRequiredFields(d, ctx)
    for (const field of CONSENT_FIELDS) {
      if (!d[field]) ctx.addIssue({ code: "custom", path: [field], message: "กรุณาเลือกยินยอมหรือไม่ยินยอม" })
    }
    if (!d.certify) ctx.addIssue({ code: "custom", path: ["certify"], message: "กรุณาติ๊กรับรองว่าข้อมูลเป็นความจริง" })
  })

export type PublicApplyInput = z.infer<typeof publicApplySchema>
export type PublicApplyFormInput = z.input<typeof publicApplySchema>

export const emptyPublicApply: PublicApplyInput = { ...emptyApplicant, certify: false, website: "" }

/** แยกเฉพาะช่องของใบสมัคร (ตัด certify / website ออก) ก่อนบันทึก */
export function toApplicantFields(data: PublicApplyInput): ApplicantInput {
  const keys = Object.keys(emptyApplicant) as (keyof ApplicantInput)[]
  return Object.fromEntries(keys.map((key) => [key, data[key]])) as ApplicantInput
}

/** หมายเหตุในแบบตรวจเอกสาร ใช้บอก HR ว่าใบสมัครมาจากหน้าสมัครงานออนไลน์ */
export const ONLINE_CHECK_COMMENT = "ผู้สมัครส่งเองจากหน้าสมัครงานออนไลน์ รอเจ้าหน้าที่ตรวจ"
