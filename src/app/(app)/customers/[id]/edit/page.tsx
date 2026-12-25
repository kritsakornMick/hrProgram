import { Building } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { db } from "@/lib/db"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { CustomerForm } from "../../customer-form"
import { vehicleTypeOptions, type CustomerInput } from "../../schema"

type WorkingDay = "จันทร์" | "อังคาร" | "พุธ" | "พฤหัสบดี" | "ศุกร์" | "เสาร์" | "อาทิตย์"

export const metadata: Metadata = { title: "แก้ไขหน่วยงานลูกค้า" }

function toDateInputValue(date: Date | null): string {
  if (!date) return ""
  return date.toISOString().slice(0, 10)
}

function parseWorkingHours(value: string | null) {
  if (!value) return { days: [] as WorkingDay[], daysOther: "", start: "", end: "" }
  const match = /^(.+?)\s(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(value)
  if (!match) {
    const abbreviations: Record<string, WorkingDay> = {
      "จ.": "จันทร์", "อ.": "อังคาร", "พ.": "พุธ", "พฤ.": "พฤหัสบดี",
      "ศ.": "ศุกร์", "ส.": "เสาร์", "อา.": "อาทิตย์",
    }
    const parts = value.split(",")
    const days = parts.map((part) => abbreviations[part]).filter((day): day is WorkingDay => Boolean(day))
    return { days, daysOther: days.length === 0 ? value : "", start: "", end: "" }
  }
  const [, dayPart, start, end] = match
  const weekdaySet: WorkingDay[] = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์"]
  let days: WorkingDay[] = []
  if (dayPart === "จ.-ศ.") days = weekdaySet
  if (dayPart === "จ.-ส.") days = [...weekdaySet, "เสาร์"]
  if (dayPart === "ส.-อา.") days = ["เสาร์", "อาทิตย์"]
  if (days.length === 0) {
    const abbreviations: Record<string, WorkingDay> = {
      "จ.": "จันทร์",
      "อ.": "อังคาร",
      "พ.": "พุธ",
      "พฤ.": "พฤหัสบดี",
      "ศ.": "ศุกร์",
      "ส.": "เสาร์",
      "อา.": "อาทิตย์",
    }
    days = dayPart.split(",").map((part) => abbreviations[part]).filter((day): day is WorkingDay => Boolean(day))
  }
  const knownParts = ["จ.-ศ.", "จ.-ส.", "ส.-อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."]
  const daysOther =
    days.length === 0 && knownParts.every((part) => dayPart !== part && !dayPart.split(",").every((item) => knownParts.includes(item)))
      ? dayPart
      : ""
  return { days, daysOther, start, end }
}

export default async function EditCustomerPage({ params }: PageProps<"/customers/[id]/edit">) {
  await requirePageRole(HR_ROLES, "/customers", "edit")
  const { id } = await params
  const customerId = Number(id)
  if (!isValidInt4Id(customerId)) notFound()

  const [customer, companies] = await Promise.all([
    db.customer.findUnique({
      where: { id: customerId },
      include: {
        contacts: { orderBy: { id: "asc" } },
        vehicles: { orderBy: { id: "asc" } },
      },
    }),
    db.company.findMany({
      select: { id: true, nameTh: true },
      orderBy: { code: "asc" },
    }),
  ])

  if (!customer) notFound()
  const workingHours = parseWorkingHours(customer.workingHours)

  return (
    <>
      <PageHeader icon={Building} title="แก้ไขหน่วยงานลูกค้า" description={customer.name} />
      <CustomerForm
        customerId={customer.id}
        companies={companies}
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
            modelYear: vehicle.modelYear !== null ? String(vehicle.modelYear) : "",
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
        }}
      />
    </>
  )
}