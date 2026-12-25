import { Building, FileText } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { buttonVariants } from "@/components/ui/button"
import { toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { uploadUrl } from "@/lib/storage"
import { isValidInt4Id } from "@/lib/validators"
import { CustomerForm } from "../../customer-form"
import { findCustomerInterviewOptions } from "../../options"
import { vehicleTypeOptions, type CustomerInput } from "../../schema"
import { TorFiles } from "../../tor-files"
import { torFileOrder, toTorFileItem } from "../../tor-schema"
import type { VehicleFileItem, VehicleRecordItem } from "../../vehicle-record-schema"
import { VehicleRecords } from "../../vehicle-records"
import { parseWorkingHours } from "../../working-hours"

export const metadata: Metadata = { title: "แก้ไขหน่วยงานลูกค้า" }

function toFileItem(file: {
  id: number
  filePath: string
  originalName: string
  mimeType: string
  sizeBytes: number
}): VehicleFileItem {
  return {
    id: file.id,
    url: uploadUrl(file.filePath) ?? "",
    name: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
  }
}

function toDateInputValue(date: Date | null): string {
  if (!date) return ""
  return date.toISOString().slice(0, 10)
}

export default async function EditCustomerPage({ params }: PageProps<"/customers/[id]/edit">) {
  await requirePageRole(HR_ROLES, "/customers", "edit")
  const { id } = await params
  const customerId = Number(id)
  if (!isValidInt4Id(customerId)) notFound()

  const [customer, companies, interviewOptions] = await Promise.all([
    db.customer.findUnique({
      where: { id: customerId },
      include: {
        contacts: { orderBy: { id: "asc" } },
        workers: { orderBy: { id: "asc" } },
        torFiles: { orderBy: torFileOrder },
        vehicles: {
          orderBy: { id: "asc" },
          include: {
            files: { where: { accidentId: null }, orderBy: { id: "asc" } },
            accidents: {
              orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
              include: { files: { orderBy: { id: "asc" } } },
            },
          },
        },
      },
    }),
    db.company.findMany({
      select: { id: true, nameTh: true },
      orderBy: { code: "asc" },
    }),
    findCustomerInterviewOptions({ customerId }),
  ])

  if (!customer) notFound()
  const workingHours = parseWorkingHours(customer.workingHours)
  const vehicleRecords: VehicleRecordItem[] = customer.vehicles.map((vehicle) => ({
    id: vehicle.id,
    plate: [vehicle.plateNo, vehicle.plateProvince].filter(Boolean).join(" "),
    detail: [vehicle.brand, vehicle.model, vehicle.color].filter(Boolean).join(" "),
    registrationFiles: vehicle.files.map(toFileItem),
    accidents: vehicle.accidents.map((accident) => ({
      id: accident.id,
      occurredAt: toDateInput(accident.occurredAt),
      location: accident.location ?? "",
      driverName: accident.driverName ?? "",
      description: accident.description,
      photos: accident.files.map(toFileItem),
    })),
  }))

  return (
    <>
      <PageHeader icon={Building} title="แก้ไขหน่วยงานลูกค้า" description={customer.name}
        actions={
          <a href="#tor" className={buttonVariants({ variant: "outline" })}>
            <FileText />
            ไฟล์ TOR ({customer.torFiles.length})
          </a>
        }
      />
      <CustomerForm
        customerId={customer.id}
        vehicleRecords={vehicleRecords}
        companies={companies}
        interviewOptions={interviewOptions}
        defaultValues={{
          status: customer.status ?? "อยู่ในสัญญา",
          name: customer.name,
          jobName: customer.jobName ?? "",
          jobType: customer.jobType?.startsWith("อื่นๆ - ") ? "อื่นๆ" : (customer.jobType ?? ""),
          jobTypeOther: customer.jobType?.startsWith("อื่นๆ - ") ? customer.jobType.slice("อื่นๆ - ".length) : "",
          customerType: customer.customerType ?? "",
          workingDays: workingHours.days,
          workingDaysOther: workingHours.daysOther,
          workingStartTime: workingHours.start,
          workingEndTime: workingHours.end,
          address: customer.address ?? "",
          phone: customer.phone ?? "",
          email: customer.email ?? "",
          companyId: customer.companyId ? String(customer.companyId) : "",
          startDate: toDateInputValue(customer.startDate),
          endDate: toDateInputValue(customer.endDate),
          awardedYear: customer.awardedYear ? String(customer.awardedYear + 543) : "",
          awardedMonth: customer.awardedMonth ? String(customer.awardedMonth) : "",
          contractValue: customer.contractValue ? String(customer.contractValue) : "",
          dailyPenalty: customer.dailyPenalty ? String(customer.dailyPenalty) : "",
          dailyPenaltyPercent: customer.dailyPenaltyPercent ? String(customer.dailyPenaltyPercent) : "",
          penaltyUnit: customer.dailyPenaltyPercent !== null ? "%" : "บาท",
          headcount: customer.headcount !== null ? String(customer.headcount) : "",
          reserveHeadcount: customer.reserveHeadcount !== null ? String(customer.reserveHeadcount) : "",
          note: customer.note ?? "",
          contacts: customer.contacts.map((c) => ({
            id: c.id,
            name: c.name,
            department: c.department ?? "",
            phone: c.phone ?? "",
            email: c.email ?? "",
            note: c.note ?? "",
          })),
          vehicles: customer.vehicles.map((vehicle) => ({
            id: vehicle.id,
            plateNo: vehicle.plateNo,
            plateProvince: vehicle.plateProvince ?? "",
            vehicleType: (() => {
              const value = vehicle.vehicleType ?? ""
              if (value.startsWith("อื่น ๆ - ")) return "อื่น ๆ"
              return vehicleTypeOptions.some((option) => option === value) ? value : value ? "อื่น ๆ" : ""
            })() as CustomerInput["vehicles"][number]["vehicleType"],
            vehicleTypeOther: vehicle.vehicleType?.startsWith("อื่น ๆ - ")
              ? vehicle.vehicleType.slice("อื่น ๆ - ".length)
              : vehicle.vehicleType && !vehicleTypeOptions.some((option) => option === vehicle.vehicleType)
                ? vehicle.vehicleType
                : "",
            brand: vehicle.brand ?? "",
            model: vehicle.model ?? "",
            color: vehicle.color ?? "",
            modelYear: vehicle.modelYear !== null ? String(vehicle.modelYear + 543) : "",
            chassisNo: vehicle.chassisNo ?? "",
            engineNo: vehicle.engineNo ?? "",
            withDriver:
              vehicle.withDriver === null ? "" : vehicle.withDriver ? "พร้อม" : "ไม่พร้อม",
            driverName: vehicle.driverName ?? "",
            monthlyRent: vehicle.monthlyRent ? String(vehicle.monthlyRent) : "",
            vatType:
              vehicle.vatType === "รวม" || vehicle.vatType === "ไม่รวม" || vehicle.vatType === "ไม่มี"
                ? vehicle.vatType
                : "",
            taxExpiresAt: toDateInputValue(vehicle.taxExpiresAt),
            compulsoryInsuranceExpiresAt: toDateInputValue(vehicle.compulsoryInsuranceExpiresAt),
            insuranceCompany: vehicle.insuranceCompany ?? "",
            insurancePolicyNo: vehicle.insurancePolicyNo ?? "",
            insuranceExpiresAt: toDateInputValue(vehicle.insuranceExpiresAt),
            note: vehicle.note ?? "",
          })),
          workers: customer.workers.map((worker) => ({
            id: worker.id,
            interviewId: worker.interviewId ? String(worker.interviewId) : "",
            name: worker.name,
            position: worker.position ?? "",
            startDate: toDateInputValue(worker.startDate),
            endDate: toDateInputValue(worker.endDate),
            equipment: worker.equipment ?? "",
            note: worker.note ?? "",
          })),
        }}
      />
      {vehicleRecords.length > 0 && <VehicleRecords vehicles={vehicleRecords} />}
      <TorFiles customerId={customer.id} jobName={customer.jobName} files={customer.torFiles.map(toTorFileItem)} canEdit />
    </>
  )
}
