import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { AssignmentDocument } from "@/app/(app)/assignment-letters/assignment-document"
import { toAssignmentInput } from "@/app/(app)/assignment-letters/data"
import { ASSIGNMENT_EDITORS } from "@/app/(app)/assignment-letters/permissions"
import { getReferralParties } from "@/app/(app)/interview-referrals/data"
import { PrintableSignatureShell } from "@/components/document/printable-signature-shell"
import { parseSignatureMode } from "@/components/document/signature-mode"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"

export const metadata: Metadata = { title: "พิมพ์หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน" }

/**
 * หน้าพิมพ์หนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน (กระดาษ A4 ขนาดจริง)
 * ใช้ข้อมูลที่บันทึกแล้วเท่านั้น และบันทึก audit "export" ทุกครั้งที่เปิด (มีเลขบัตรเต็ม = PDPA)
 * พร้อมรูปแบบลายมือชื่อที่ใช้จริง (ลายเซ็นอิเล็กทรอนิกส์ของผู้ทำหนังสือ = ต้องตรวจย้อนได้)
 * ?auto=1 เปิดหน้าต่างพิมพ์ให้เอง · ?sig=electronic ใส่ลายเซ็นอิเล็กทรอนิกส์ (ไม่ส่ง = เว้นช่องลงนามสด)
 */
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

  const signatureMode = parseSignatureMode(sig)
  const signatureUrl = uploadUrl(record.issuedBy?.signaturePath)
  // ใส่ลายเซ็นเฉพาะเมื่อเลือกแบบอิเล็กทรอนิกส์ และผู้ทำหนังสืออัปโหลดลายเซ็นไว้แล้ว
  const appliedSignatureUrl = signatureMode === "electronic" ? signatureUrl : null

  await audit(user, "export", "assignment_letter", record.id, {
    document: "assignment_letter",
    signatureMode: appliedSignatureUrl ? "electronic" : "wet",
    ...(appliedSignatureUrl ? { signedByStaffId: record.issuedBy?.id } : {}),
  })

  const issuer = record.issuedBy
    ? { id: record.issuedBy.id, name: record.issuedBy.name, position: record.issuedBy.position ?? "" }
    : null

  return (
    <PrintableSignatureShell
      title={`หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน ลำดับที่ ${record.id}`}
      autoPrint={auto === "1"}
      mode={signatureMode}
      staffId={record.issuedBy?.id ?? null}
      staffName={record.issuedBy?.name ?? null}
      hasSignature={Boolean(signatureUrl)}
    >
      <AssignmentDocument
        no={record.id}
        values={toAssignmentInput(record, parties)}
        parties={parties}
        issuer={issuer}
        signatureUrl={appliedSignatureUrl}
        isPrint
      />
    </PrintableSignatureShell>
  )
}
