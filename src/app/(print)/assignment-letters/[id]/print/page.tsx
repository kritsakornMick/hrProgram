import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { AssignmentDocument } from "@/app/(app)/assignment-letters/assignment-document"
import { toAssignmentInput } from "@/app/(app)/assignment-letters/data"
import { ASSIGNMENT_EDITORS } from "@/app/(app)/assignment-letters/permissions"
import { getReferralParties } from "@/app/(app)/interview-referrals/data"
import { A4Frame } from "@/components/document/a4-sheet"
import { PrintToolbar } from "@/components/document/print-toolbar"
import { audit } from "@/lib/audit"
import { db } from "@/lib/db"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"

export const metadata: Metadata = { title: "พิมพ์หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน" }

/**
 * หน้าพิมพ์หนังสือส่งตัวพนักงานเพื่อเข้าปฏิบัติงาน (กระดาษ A4 ขนาดจริง)
 * ใช้ข้อมูลที่บันทึกแล้วเท่านั้น และบันทึก audit "export" ทุกครั้งที่เปิด (มีเลขบัตรเต็ม = PDPA)
 * ?auto=1 เปิดหน้าต่างพิมพ์ให้เอง
 */
export default async function PrintAssignmentPage({ params, searchParams }: PageProps<"/assignment-letters/[id]/print">) {
  const user = await requirePageRole(ASSIGNMENT_EDITORS, "/assignment-letters")
  const { id } = await params
  const { auto } = await searchParams
  const recordId = Number(id)
  if (!isValidInt4Id(recordId)) notFound()

  const record = await db.assignmentLetter.findUnique({
    where: { id: recordId },
    include: { issuedBy: { select: { name: true, position: true } } },
  })
  if (!record) notFound()
  const parties = await getReferralParties(record.interviewId)

  await audit(user, "export", "assignment_letter", record.id, { document: "assignment_letter" })

  const issuer = record.issuedBy ? { name: record.issuedBy.name, position: record.issuedBy.position ?? "" } : null

  return (
    <>
      <PrintToolbar title={`หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน ลำดับที่ ${record.id}`} autoPrint={auto === "1"} />
      {/* กว้าง 210 มม. (ขนาดจริง) จอแคบย่อให้พอดี ตอนพิมพ์เป็นขนาดจริงเสมอ */}
      <A4Frame className="mx-auto w-[210mm] max-w-[calc(100vw-2rem)] print:w-auto print:max-w-none">
        <AssignmentDocument no={record.id} values={toAssignmentInput(record, parties)} parties={parties} issuer={issuer} isPrint />
      </A4Frame>
    </>
  )
}
