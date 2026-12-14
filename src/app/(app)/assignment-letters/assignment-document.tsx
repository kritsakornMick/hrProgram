import { type LetterIssuer, PlacementLetter } from "@/app/(app)/interview-referrals/placement-letter"
import type { ReferralParties } from "@/app/(app)/interview-referrals/types"
import { Blank } from "@/components/document/a4-sheet"
import { formatThaiDateFull } from "@/lib/dates"
import type { AssignmentInput } from "./schema"

/*
 * หนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน (1 หน้า A4) ตามแบบฟอร์ม rpt ของ Access ที่ HR ส่งมา
 * ใช้ทั้งตัวอย่างข้างฟอร์ม (อัปเดตทันทีที่พิมพ์), หน้าพิมพ์ /assignment-letters/[id]/print และหน้า /documents
 * โครงหนังสือใช้ร่วมกับหนังสือเข้าสัมภาษณ์ (interview-referrals/placement-letter.tsx)
 *
 * TODO(HR): เทียบข้อความที่ถูกตัดในภาพกับหนังสือจริง
 *   - "เรื่อง" ในภาพอ่านได้ว่า "ขอจัดส่งพนักงานเข้าสั..." (เหมือนคัดลอกมาจากหนังสือเข้าสัมภาษณ์)
 *     ใช้ "ขอจัดส่งพนักงานเข้าปฏิบัติงาน" ตามชื่อหนังสือ
 *   - "...เป็นที่เรียบร้อยแล้วโดยพ... [วันที่]" เรียบเรียงเป็น "โดยพนักงานจะเริ่มปฏิบัติงานวันที่"
 */

export function AssignmentDocument({
  values,
  parties,
  issuer,
  signatureUrl,
  size,
  isPrint = false,
}: {
  /** ลำดับที่หนังสือ (แบบฟอร์ม Access ไม่พิมพ์ลำดับที่ เก็บไว้ให้ผู้เรียกใช้เหมือนเดิม) */
  no: number | null
  values: AssignmentInput
  /** ใช้เฉพาะท้ายกระดาษ (โทรศัพท์/โทรสาร/อีเมลของบริษัท) ยังไม่เลือก = null */
  parties: ReferralParties | null
  /** พนักงานผู้ทำหนังสือ (ยังไม่เลือก = null) */
  issuer: LetterIssuer | null
  signatureUrl?: string | null
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const company = parties?.company
  const activeUrl = signatureUrl ?? null
  const title = "หนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน"

  return (
    <PlacementLetter
      title={title}
      subject="ขอจัดส่งพนักงานเข้าปฏิบัติงาน"
      purpose="เพื่อเข้าปฏิบัติงาน"
      detailsLine3="เกี่ยวกับผู้เข้าปฏิบัติงาน"
      acknowledgementTail={
        <>
          โดยพนักงานจะเริ่มปฏิบัติงานวันที่
          <Blank value={formatThaiDateFull(values.startDate)} width={9} />
        </>
      }
      values={values}
      issuer={issuer}
      signatureUrl={activeUrl}
      signatureNote={activeUrl ? `ลายมือชื่ออิเล็กทรอนิกส์ ใช้เพื่อ${title}เท่านั้น` : null}
      footer={[
        "ฝ่ายบุคคล",
        `โทรศัพท์ ${company?.phone || "-"} ; โทรสาร ${company?.fax || "-"}`,
        `อีเมล : ${company?.email || "-"}`,
      ]}
      size={size}
      isPrint={isPrint}
    />
  )
}