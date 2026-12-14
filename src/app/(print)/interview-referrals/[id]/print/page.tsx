import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getReferralParties, toReferralInput } from "@/app/(app)/interview-referrals/data"
import { REFERRAL_EDITORS } from "@/app/(app)/interview-referrals/permissions"
import { ReferralDocument } from "@/app/(app)/interview-referrals/referral-document"
import { normalizeReferralPurpose, REFERRAL_PURPOSE_LABELS } from "@/app/(app)/interview-referrals/schema"
import { PrintableSignatureShell } from "@/components/document/printable-signature-shell"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"

export const metadata: Metadata = { title: "พิมพ์หนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบ" }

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

  await audit(user, "export", "interview_referral", record.id, { document: "interview_referral_letter" })

  const signatureUrl = uploadUrl(record.issuedBy?.signaturePath)
  const issuer = record.issuedBy
    ? { id: record.issuedBy.id, name: record.issuedBy.name, position: record.issuedBy.position ?? "" }
    : null
  const purposeLabel = REFERRAL_PURPOSE_LABELS[normalizeReferralPurpose(record.purpose)]
  const referralValues = toReferralInput(record, parties)

  return (
    <PrintableSignatureShell
      title={`หนังสือส่งตัว${purposeLabel} ลำดับที่ ${record.id}`}
      autoPrint={auto === "1"}
      initialMode={typeof sig === "string" ? sig : undefined}
      staffId={record.issuedBy?.id ?? null}
      staffName={record.issuedBy?.name ?? null}
      hasSignature={Boolean(signatureUrl)}
      wetNode={
        <ReferralDocument
          no={record.id}
          values={referralValues}
          parties={parties}
          issuer={issuer}
          signatureUrl={null}
          isPrint
        />
      }
      electronicNode={
        <ReferralDocument
          no={record.id}
          values={referralValues}
          parties={parties}
          issuer={issuer}
          signatureUrl={signatureUrl}
          isPrint
        />
      }
    />
  )
}