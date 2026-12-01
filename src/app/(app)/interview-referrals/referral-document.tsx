import { PlacementLetter } from "./placement-letter"
import type { ReferralInput } from "./schema"
import type { ReferralParties } from "./types"

/*
 * หนังสือส่งตัวพนักงานเพื่อเข้าสัมภาษณ์ (1 หน้า A4) ตามแบบฟอร์ม rpt ของ Access ที่ HR ส่งมา
 * ใช้ทั้งตัวอย่างข้างฟอร์ม (อัปเดตทันทีที่พิมพ์), หน้าพิมพ์ /interview-referrals/[id]/print และหน้า /documents
 * โครงหนังสือใช้ร่วมกับหนังสือเข้าปฏิบัติงาน (placement-letter.tsx)
 */

export function ReferralDocument({
  values,
  parties,
  issuer,
  size,
  isPrint = false,
}: {
  /** ลำดับที่หนังสือ (แบบฟอร์ม Access ไม่พิมพ์ลำดับที่ เก็บไว้ให้ผู้เรียกใช้เหมือนเดิม) */
  no: number | null
  values: ReferralInput
  /** ใช้เฉพาะท้ายกระดาษ (โทรศัพท์/โทรสารของบริษัท) ยังไม่เลือก = null */
  parties: ReferralParties | null
  /** พนักงานผู้ทำหนังสือ (ยังไม่เลือก = null) */
  issuer: { name: string; position: string } | null
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const company = parties?.company

  return (
    <PlacementLetter
      title="หนังสือส่งตัวพนักงานเพื่อเข้าสัมภาษณ์"
      subject="ขอจัดส่งพนักงานเข้าสัมภาษณ์"
      purpose="เพื่อเข้าสัมภาษณ์"
      values={values}
      issuer={issuer}
      footer={["ฝ่ายบุคคล", `โทรศัพท์ : ${company?.phone || "-"}`, `โทรสาร : ${company?.fax || "-"}`]}
      size={size}
      isPrint={isPrint}
    />
  )
}
