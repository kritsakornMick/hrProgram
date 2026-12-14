import { type LetterIssuer, PlacementLetter } from "./placement-letter"
import { normalizeReferralPurpose, type ReferralInput, type ReferralPurpose } from "./schema"
import type { ReferralParties } from "./types"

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
  no: number | null
  values: ReferralInput
  parties: ReferralParties | null
  issuer: LetterIssuer | null
  signatureUrl?: string | null
  size?: "fit" | "actual"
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