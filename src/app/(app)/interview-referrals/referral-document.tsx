import { type LetterIssuer, PlacementLetter } from "./placement-letter"
import { normalizeReferralPurpose, type ReferralInput, type ReferralPurpose } from "./schema"
import type { ReferralParties } from "./types"

/*
 * หนังสือส่งตัวพนักงานเพื่อสัมภาษณ์และทดสอบ (1 หน้า A4) ตามแบบฟอร์ม rpt ของ Access ที่ HR ส่งมา
 * หัวหนังสือ เรื่อง และวัตถุประสงค์ เปลี่ยนตามประเภทหนังสือ (purpose) ที่เลือก
 * ใช้ทั้งตัวอย่างข้างฟอร์ม (อัปเดตทันทีที่พิมพ์), หน้าพิมพ์ /interview-referrals/[id]/print และหน้า /documents
 * โครงหนังสือใช้ร่วมกับหนังสือเข้าปฏิบัติงาน (placement-letter.tsx)
 */

/** ข้อความบนหนังสือแยกตามประเภท */
const REFERRAL_COPY: Record<ReferralPurpose, { title: string; subject: string; purpose: string }> = {
  INTERVIEW: {
    title: "หนังสือส่งตัวพนักงานเพื่อเข้าสัมภาษณ์",
    subject: "ขอจัดส่งพนักงานเข้าสัมภาษณ์",
    purpose: "เพื่อเข้าสัมภาษณ์",
  },
  TEST: {
    title: "หนังสือส่งตัวพนักงานเพื่อทดสอบ",
    subject: "ขอจัดส่งพนักงานเพื่อทดสอบ",
    purpose: "เพื่อทดสอบ",
  },
  TEST_AND_INTERVIEW: {
    title: "หนังสือส่งตัวพนักงานเพื่อทดสอบและเพื่อสัมภาษณ์",
    subject: "ขอจัดส่งพนักงานเพื่อทดสอบและเพื่อสัมภาษณ์",
    purpose: "เพื่อทดสอบและเพื่อสัมภาษณ์",
  },
}

export function ReferralDocument({
  values,
  parties,
  issuer,
  signatureUrl,
  size,
  isPrint = false,
}: {
  /** ลำดับที่หนังสือ (แบบฟอร์ม Access ไม่พิมพ์ลำดับที่ เก็บไว้ให้ผู้เรียกใช้เหมือนเดิม) */
  no: number | null
  values: ReferralInput
  /** ใช้เฉพาะท้ายกระดาษ (โทรศัพท์/โทรสารของบริษัท) ยังไม่เลือก = null */
  parties: ReferralParties | null
  /** พนักงานผู้ทำหนังสือ (ยังไม่เลือก = null) */
  issuer: LetterIssuer | null
  /** รูปลายเซ็นอิเล็กทรอนิกส์ของผู้ทำหนังสือ (null = เว้นช่องให้ลงนามสด) */
  signatureUrl?: string | null
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const company = parties?.company
  const copy = REFERRAL_COPY[normalizeReferralPurpose(values.purpose)]
  const activeUrl = signatureUrl ?? null

  return (
    <PlacementLetter
      title={copy.title}
      subject={copy.subject}
      purpose={copy.purpose}
      values={values}
      issuer={issuer}
      signatureUrl={activeUrl}
      signatureNote={activeUrl ? `ลายมือชื่ออิเล็กทรอนิกส์ ใช้เพื่อ${copy.title}เท่านั้น` : null}
      footer={["ฝ่ายบุคคล", `โทรศัพท์ : ${company?.phone || "-"}`, `โทรสาร : ${company?.fax || "-"}`]}
      size={size}
      isPrint={isPrint}
    />
  )
}