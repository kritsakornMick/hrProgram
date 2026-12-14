import { PlacementLetter } from "./placement-letter"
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
  size,
  isPrint = false,
}: {
  no: number | null
  values: ReferralInput
  parties: ReferralParties | null
  issuer: { name: string; position: string } | null
  size?: "fit" | "actual"
  isPrint?: boolean
}) {
  const company = parties?.company
  const copy = REFERRAL_COPY[normalizeReferralPurpose(values.purpose)]

  return (
    <PlacementLetter
      title={copy.title}
      subject={copy.subject}
      purpose={copy.purpose}
      values={values}
      issuer={issuer}
      footer={["ฝ่ายบุคคล", `โทรศัพท์ : ${company?.phone || "-"}`, `โทรสาร : ${company?.fax || "-"}`]}
      size={size}
      isPrint={isPrint}
    />
  )
}