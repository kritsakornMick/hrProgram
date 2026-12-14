import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getReferralParties, toReferralInput } from "@/app/(app)/interview-referrals/data"
import { REFERRAL_EDITORS } from "@/app/(app)/interview-referrals/permissions"
import { ReferralDocument } from "@/app/(app)/interview-referrals/referral-document"
import { normalizeReferralPurpose, REFERRAL_PURPOSE_LABELS } from "@/app/(app)/interview-referrals/schema"
import { PrintableSignatureShell } from "@/components/document/printable-signature-shell"
import { parseSignatureMode } from "@/components/document/signature-mode"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"

export const metadata: Metadata = { title: "พิมพ์หนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบ" }

/**
 * หน้าพิมพ์หนังสือส่งตัวพนักงานเพื่อสัมภาษณ์และทดสอบ (กระดาษ A4 ขนาดจริง)
 * ใช้ข้อมูลที่บันทึกแล้วเท่านั้น และบันทึก audit "export" ทุกครั้งที่เปิด (มีเลขบัตรเต็ม = PDPA)
 * พร้อมรูปแบบลายมือชื่อที่ใช้จริง (ลายเซ็นอิเล็กทรอนิกส์ของผู้ทำหนังสือ = ต้องตรวจย้อนได้)
 * ?auto=1 เปิดหน้าต่างพิมพ์ให้เอง · ?sig=electronic ใส่ลายเซ็นอิเล็กทรอนิกส์ (ไม่ส่ง = เว้นช่องลงนามสด)
 */
export default async function PrintReferralPage({ params, searchParams }: PageProps<"/interview-referrals/[id]/print">) {
  const user = await requirePageRole(REFERRAL_EDITORS, "/interview-referrals")
  const { id } = await params
  const { auto, sig } = await searchParams
  const recordId = Number(id)
  if (!isValidInt4Id(recordId)) notFound()

  const record = await db.interviewReferralLetter.findUnique({
    where: { id: recordId },
    include: { issuedBy: { select: { id: true, name: true, position: true, signaturePath: true } } },
  })
  if (!record) notFound()
  const parties = await getReferralParties(record.interviewId)

  const signatureMode = parseSignatureMode(sig)
  const signatureUrl = uploadUrl(record.issuedBy?.signaturePath)
  // ใส่ลายเซ็นเฉพาะเมื่อเลือกแบบอิเล็กทรอนิกส์ และผู้ทำหนังสืออัปโหลดลายเซ็นไว้แล้ว
  const appliedSignatureUrl = signatureMode === "electronic" ? signatureUrl : null

  await audit(user, "export", "interview_referral", record.id, {
    document: "interview_referral_letter",
    signatureMode: appliedSignatureUrl ? "electronic" : "wet",
    ...(appliedSignatureUrl ? { signedByStaffId: record.issuedBy?.id } : {}),
  })

  const issuer = record.issuedBy
    ? { id: record.issuedBy.id, name: record.issuedBy.name, position: record.issuedBy.position ?? "" }
    : null
  const purposeLabel = REFERRAL_PURPOSE_LABELS[normalizeReferralPurpose(record.purpose)]

  return (
    <PrintableSignatureShell
      title={`หนังสือส่งตัว${purposeLabel} ลำดับที่ ${record.id}`}
      autoPrint={auto === "1"}
      mode={signatureMode}
      staffId={record.issuedBy?.id ?? null}
      staffName={record.issuedBy?.name ?? null}
      hasSignature={Boolean(signatureUrl)}
    >
      <ReferralDocument
        no={record.id}
        values={toReferralInput(record, parties)}
        parties={parties}
        issuer={issuer}
        signatureUrl={appliedSignatureUrl}
        isPrint
      />
    </PrintableSignatureShell>
  )
}
