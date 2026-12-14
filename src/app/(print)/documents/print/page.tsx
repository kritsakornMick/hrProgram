import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { parseApplicationHeaderBrand } from "@/app/(app)/documents/applicant-application-document"
import { getApplicantDocumentData, isValidDocType } from "@/app/(app)/documents/data"
import { DocumentPreviewSheet, getDocumentSignerStaff } from "@/app/(app)/documents/document-templates"
import { PrintToolbar } from "@/components/document/print-toolbar"
import { PrintableSignatureShell } from "@/components/document/printable-signature-shell"
import { parseSignatureMode } from "@/components/document/signature-mode"
import { audit } from "@/lib/audit"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { parseId } from "@/lib/validators"

export const metadata: Metadata = { title: "พิมพ์เอกสารแนบท้ายใบสมัคร" }

/**
 * หน้าพิมพ์เอกสารแนบท้ายใบสมัคร (กระดาษ A4 ขนาดจริง)
 * จำกัดสิทธิ์เฉพาะ admin / hr และบันทึก audit "export" ทุกครั้งที่เปิด (PDPA)
 * เอกสารที่ผู้ลงนามฝั่งบริษัทเป็นพนักงานในระบบ (ดู getDocumentSignerStaff) เลือกใส่ลายเซ็นอิเล็กทรอนิกส์ได้ด้วย ?sig=electronic
 * และ audit บันทึกรูปแบบลายมือชื่อที่ใช้จริง
 */
export default async function PrintApplicantDocumentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const user = await requirePageRole(HR_ROLES, "/documents")
  const resolvedSearch = await searchParams

  const rawApplicantId = typeof resolvedSearch.applicantId === "string" ? resolvedSearch.applicantId : undefined
  const rawDoc = typeof resolvedSearch.doc === "string" ? resolvedSearch.doc : undefined
  const rawBrand = typeof resolvedSearch.brand === "string" ? resolvedSearch.brand : undefined
  const auto = typeof resolvedSearch.auto === "string" ? resolvedSearch.auto : undefined

  const applicantId = parseId(rawApplicantId)
  if (!applicantId || !isValidDocType(rawDoc)) notFound()

  const applicant = await getApplicantDocumentData(applicantId)
  if (!applicant) notFound()

  const headerBrand = parseApplicationHeaderBrand(rawBrand)
  const signer = getDocumentSignerStaff(applicant, rawDoc)
  const signatureMode = parseSignatureMode(resolvedSearch.sig)
  // ใส่ลายเซ็นเฉพาะเอกสารที่รองรับ เมื่อเลือกแบบอิเล็กทรอนิกส์ และผู้ลงนามอัปโหลดลายเซ็นไว้แล้ว
  const appliedMode = signer.supported && signatureMode === "electronic" && signer.signatureUrl ? "electronic" : "wet"

  await audit(user, "export", "applicant", applicant.id, {
    document: rawDoc,
    brand: headerBrand,
    ...(signer.supported ? { signatureMode: appliedMode } : {}),
    ...(appliedMode === "electronic" ? { signedByStaffId: signer.staffId } : {}),
  })

  const appCode = `APP-${String(applicant.id).padStart(4, "0")}`
  const title = `${rawDoc} — ${appCode} ${applicant.fullNameTh}`

  if (signer.supported) {
    return (
      <PrintableSignatureShell
        title={title}
        autoPrint={auto === "1"}
        mode={signatureMode}
        staffId={signer.staffId}
        staffName={signer.staffName}
        hasSignature={Boolean(signer.signatureUrl)}
      >
        <DocumentPreviewSheet
          applicant={applicant}
          docType={rawDoc}
          mode="print"
          headerBrand={headerBrand}
          signatureMode={appliedMode}
        />
      </PrintableSignatureShell>
    )
  }

  return (
    <>
      <PrintToolbar title={title} autoPrint={auto === "1"} />
      <DocumentPreviewSheet applicant={applicant} docType={rawDoc} mode="print" headerBrand={headerBrand} />
    </>
  )
}
