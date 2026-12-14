import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { AssignmentDocument } from "@/app/(app)/assignment-letters/assignment-document"
import { toAssignmentInput } from "@/app/(app)/assignment-letters/data"
import { ASSIGNMENT_EDITORS } from "@/app/(app)/assignment-letters/permissions"
import { getReferralParties } from "@/app/(app)/interview-referrals/data"
import { PrintableSignatureShell } from "@/components/document/printable-signature-shell"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"

export const metadata: Metadata = { title: "พิมพ์หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน" }

export default async function PrintAssignmentPage({ params, searchParams }: PageProps<"/assignment-letters/[id]/print">) {
  const user = await requirePageRole(ASSIGNMENT_EDITORS, "/assignment-letters")
  const { id } = await params
  const { auto, sig } = await searchParams
  const recordId = Number(id)
  if (!isValidInt4Id(recordId)) notFound()

  const record = await db.assignmentLetter.findUnique({
    where: { id: recordId },
    include: { issuedBy: { select: { id: true, name: true, position: true, signaturePath: true } } },
  })
  if (!record) notFound()
  const parties = await getReferralParties(record.interviewId)

  await audit(user, "export", "assignment_letter", record.id, { document: "assignment_letter" })

  const signatureUrl = uploadUrl(record.issuedBy?.signaturePath)
  const issuer = record.issuedBy
    ? { id: record.issuedBy.id, name: record.issuedBy.name, position: record.issuedBy.position ?? "" }
    : null
  const assignmentValues = toAssignmentInput(record, parties)

  return (
    <PrintableSignatureShell
      title={`หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน ลำดับที่ ${record.id}`}
      autoPrint={auto === "1"}
      initialMode={typeof sig === "string" ? sig : undefined}
      staffId={record.issuedBy?.id ?? null}
      staffName={record.issuedBy?.name ?? null}
      hasSignature={Boolean(signatureUrl)}
      wetNode={
        <AssignmentDocument
          no={record.id}
          values={assignmentValues}
          parties={parties}
          issuer={issuer}
          signatureUrl={null}
          isPrint
        />
      }
      electronicNode={
        <AssignmentDocument
          no={record.id}
          values={assignmentValues}
          parties={parties}
          issuer={issuer}
          signatureUrl={signatureUrl}
          isPrint
        />
      }
    />
  )
}