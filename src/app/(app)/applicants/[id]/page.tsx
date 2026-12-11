import { Pencil, Printer } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { A4Frame } from "@/components/document/a4-sheet"
import { buttonVariants } from "@/components/ui/button"
import { auditView } from "@/lib/audit"
import { db } from "@/lib/db"
import { canEditMenu, canUseMenu } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { cn } from "@/lib/utils"
import { isValidInt4Id } from "@/lib/validators"
import {
  ApplicantApplicationDocument,
  parseApplicationHeaderBrand,
} from "../../documents/applicant-application-document"
import { toApplicantApplicationPreview } from "../applicant-preview-data"
import { ApplicantFormHeader } from "../form-header"
import { toApplicantInput } from "../mapping"
import { APPLICANT_EDITORS } from "../permissions"

export const metadata: Metadata = { title: "ใบสมัครงาน" }

const HEADER_BRAND_OPTIONS = [
  { value: "speedy", label: "Speedy" },
  { value: "pinnacle", label: "Pinnacle" },
] as const

/**
 * หน้าดูใบสมัครงาน 1 ใบ ในรูปแบบใบสมัคร A4 ที่ผู้สมัครกรอกมา
 * - จำกัดเฉพาะ admin/hr เหมือนหน้าแก้ไข เพราะแสดงเลขบัตรเต็มและประวัติคดี (PDPA) และบันทึก audit การเปิดดู
 * - HR เลือกหัวเอกสารของใบสมัครได้ระหว่าง Speedy / Pinnacle (?brand=)
 * - ปุ่ม "แก้ไข" ไปหน้าฟอร์ม ปุ่ม "พิมพ์ / PDF" ไปหน้าพิมพ์ของเมนูพิมพ์เอกสาร
 *   (หน้าพิมพ์รับเฉพาะใบที่ส่งแล้ว ใบร่างจึงไม่มีปุ่มพิมพ์)
 */
export default async function ApplicantViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const user = await requirePageRole(APPLICANT_EDITORS, "/applicants")
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams])
  const applicantId = Number(id)
  if (!isValidInt4Id(applicantId)) notFound()

  const rawBrand = typeof resolvedSearch.brand === "string" ? resolvedSearch.brand : undefined
  const headerBrand = parseApplicationHeaderBrand(rawBrand)

  const applicant = await db.applicant.findUnique({ where: { id: applicantId } })
  if (!applicant) notFound()

  await auditView(user, "applicant", applicant.id)

  // ใช้ตัวแปลงเดียวกับตัวอย่างใบสมัครในหน้า /apply ข้อมูลที่แสดงจึงตรงกับตอนผู้สมัครกรอก
  const preview = toApplicantApplicationPreview(
    toApplicantInput(applicant),
    uploadUrl(applicant.applicantPhotoFilePath),
  )
  // ฝ่ายที่ได้แค่ "ดูอย่างเดียว" ไม่เห็นปุ่มแก้ไข · ปุ่มพิมพ์ใช้หน้าของเมนูพิมพ์เอกสาร
  const canEdit = canEditMenu(user, APPLICANT_EDITORS, "/applicants")
  const canPrint = canUseMenu(user, "/documents")
  const printHref = `/documents/print?applicantId=${applicant.id}&doc=${encodeURIComponent("ใบสมัครงาน")}&brand=${headerBrand}&auto=1`

  return (
    <>
      <ApplicantFormHeader
        crumb={`เลขที่ ${applicant.id}`}
        title={`ใบสมัครงาน เลขที่ ${applicant.id}`}
        description={applicant.isDraft ? `${applicant.fullNameTh} (ร่าง)` : applicant.fullNameTh}
        actions={
          <>
            <div
              role="group"
              aria-label="เลือกหัวโลโก้บริษัท"
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1"
            >
              <span className="px-2 text-xs font-medium text-muted-foreground">หัวเอกสาร:</span>
              {HEADER_BRAND_OPTIONS.map((option) => {
                const active = headerBrand === option.value
                return (
                  <Link
                    key={option.value}
                    href={`/applicants/${applicant.id}?brand=${option.value}`}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      buttonVariants({ variant: active ? "default" : "ghost", size: "sm" }),
                      "h-7 px-2.5 text-xs",
                    )}
                  >
                    {option.label}
                  </Link>
                )
              })}
            </div>
            {canEdit && (
              <Link href={`/applicants/${applicant.id}/edit`} className={buttonVariants()}>
                <Pencil />
                แก้ไข
              </Link>
            )}
            {canPrint && !applicant.isDraft && (
              <Link
                href={printHref}
                prefetch={false}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "outline" })}
              >
                <Printer />
                พิมพ์ / PDF
              </Link>
            )}
          </>
        }
      />
      <div className="rounded-xl bg-muted p-3 sm:p-4">
        <A4Frame className="mx-auto w-full max-w-[210mm]">
          <ApplicantApplicationDocument applicant={preview} size="fit" headerBrand={headerBrand} />
        </A4Frame>
      </div>
    </>
  )
}