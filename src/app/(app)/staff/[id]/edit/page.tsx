import { UsersRound } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { auditView } from "@/lib/audit"
import { toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"
import { StaffForm } from "../../staff-form"

export const metadata: Metadata = { title: "แก้ไขพนักงานบริษัท" }

export default async function EditStaffPage({ params }: PageProps<"/staff/[id]/edit">) {
  const user = await requirePageRole(HR_ROLES, "/staff", "edit")
  const { id } = await params
  const staffId = Number(id)
  if (!isValidInt4Id(staffId)) notFound()
  const staff = await db.staff.findUnique({ where: { id: staffId } })
  if (!staff) notFound()
  // หน้านี้แสดงเลขบัตรและเลขบัญชีเต็ม (PDPA)
  await auditView(user, "staff", staff.id)

  return (
    <>
      <PageHeader icon={UsersRound} title="แก้ไขพนักงานบริษัท" description={staff.name} />
      <StaffForm
        staffId={staff.id}
        photoUrl={uploadUrl(staff.photoPath)}
        signatureUrl={uploadUrl(staff.signaturePath)}
        defaultValues={{
          code: staff.code ?? "",
          name: staff.name,
          position: staff.position ?? "",
          department: staff.department ?? "",
          nationalId: staff.nationalId ?? "",
          address: staff.address ?? "",
          phone: staff.phone ?? "",
          email: staff.email ?? "",
          status: staff.status ?? "ปฏิบัติงาน",
          startDate: toDateInput(staff.startDate),
          endDate: toDateInput(staff.endDate),
          bankName: staff.bankName ?? "",
          bankAccountType: staff.bankAccountType ?? "ออมทรัพย์",
          bankAccountNo: staff.bankAccountNo ?? "",
          emergencyContact: staff.emergencyContact ?? "",
          workplace: staff.workplace ?? "",
          contactPhone: staff.contactPhone ?? "",
          note: staff.note ?? "",
        }}
      />
    </>
  )
}