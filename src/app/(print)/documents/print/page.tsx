import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { parseApplicationHeaderBrand } from "@/app/(app)/documents/applicant-application-document"
import { getApplicantDocumentData, isValidDocType } from "@/app/(app)/documents/data"
import { DocumentPreviewSheet, getDocumentSignerStaff } from "@/app/(app)/documents/document-templates"
import { PrintToolbar } from "@/components/document/print-toolbar"
import { PrintableSignatureShell } from "@/components/document/printable-signature-shell"
import { audit } from "@/lib/audit"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { parseId } from "@/lib/validators"

export const metadata: Metadata = { title: "พิมพ์เอกสารแนบท้ายใบสมัคร" }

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
  const rawSig = typeof resolvedSearch.sig === "string" ? resolvedSearch.sig : undefined
  const auto = typeof resolvedSearch.auto === "string" ? resolvedSearch.auto : undefined

  const applicantId = parseId(rawApplicantId)
  if (!applicantId || !isValidDocType(rawDoc)) notFound()

  const applicant = await getApplicantDocumentData(applicantId)
  if (!applicant) notFound()

  const headerBrand = parseApplicationHeaderBrand(rawBrand)

  await audit(user, "export", "applicant", applicant.id, { document: rawDoc, brand: headerBrand })

  const appCode = `APP-${String(applicant.id).padStart(4, "0")}`
  const title = `${rawDoc} — ${appCode} ${applicant.fullNameTh}`
  const signer = getDocumentSignerStaff(applicant, rawDoc)

  if (signer.supported) {
    return (
      <PrintableSignatureShell
        title={title}
        autoPrint={auto === "1"}
        initialMode={rawSig}
        staffId={signer.staffId}
        staffName={signer.staffName}
        hasSignature={Boolean(signer.signatureUrl)}
        wetNode={
          <DocumentPreviewSheet
            applicant={applicant}
            docType={rawDoc}
            mode="print"
            headerBrand={headerBrand}
            signatureMode="wet"
          />
        }
        electronicNode={
          <DocumentPreviewSheet
            applicant={applicant}
            docType={rawDoc}
            mode="print"
            headerBrand={headerBrand}
            signatureMode="electronic"
          />
        }
      />
    )
  }

  return (
    <>
      <PrintToolbar title={title} autoPrint={auto === "1"} />
      <DocumentPreviewSheet applicant={applicant} docType={rawDoc} mode="print" headerBrand={headerBrand} />
    </>
  )
}