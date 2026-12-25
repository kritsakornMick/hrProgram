import { Building } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { db } from "@/lib/db"
import { HR_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { isValidInt4Id } from "@/lib/validators"
import { CustomerForm } from "../../customer-form"
import { findCustomerInterviewOptions } from "../../options"

type WorkingDay = "จันทร์" | "อังคาร" | "พุธ" | "พฤหัสบดี" | "ศุกร์" | "เสาร์" | "อาทิตย์"

export const metadata: Metadata = { title: "แก้ไขหน่วยงานลูกค้า" }

function toDateInputValue(date: Date | null): string {
  if (!date) return ""
  return date.toISOString().slice(0, 10)
}

function parseWorkingHours(value: string | null) {
  if (!value) return { days: [] as WorkingDay[], start: "", end: "" }
  const match = /^(.+?)\s(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(value)
  if (!match) {
    // ถ้า format ไม่ตรง pattern มาตรฐาน (เช่น มีแต่วันทำงาน หรือข้อความดิบ) ให้ลองแยกวันหรือเก็บเป็น raw fallback เพื่อไม่ให้ข้อมูลเดิมหาย
    const weekdaySet: WorkingDay[] = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์"]
    let days: WorkingDay[] = []
    if (value.includes("จ.-ศ.")) days = weekdaySet
    else if (value.includes("จ.-ส.")) days = [...weekdaySet, "เสาร์"]
    else if (value.includes("ส.-อา.")) days = ["เสาร์", "อาทิตย์"]
    else {
      const abbreviations: Record<string, WorkingDay> = {
        "จ.": "จันทร์",
        "อ.": "อังคาร",
        "พ.": "พุธ",
        "พฤ.": "พฤหัสบดี",
        "ศ.": "ศุกร์",
        "ส.": "เสาร์",
        "อา.": "อาทิตย์",
      }
      days = value.split(/[,/\s]+/).map((part) => abbreviations[part]).filter((day): day is WorkingDay => Boolean(day))
    }
    return { days, start: "", end: "" }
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
  return { days, start, end }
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
        workers: { orderBy: { id: "asc" } },
      },
    }),
    db.company.findMany({
      select: { id: true, nameTh: true },
      orderBy: { code: "asc" },
    }),
  ])

  if (!customer) notFound()
  const workingHours = parseWorkingHours(customer.workingHours)

  const linkedInterviewIds = customer.workers
    .map((w) => w.interviewId)
    .filter((interviewId): interviewId is number => interviewId !== null)

  const interviewOptionsLists = await Promise.all([
    findCustomerInterviewOptions({ customerId }),
    ...linkedInterviewIds.map((interviewId) =>
      findCustomerInterviewOptions({ customerId, includeInterviewId: interviewId }),
    ),
  ])

  const optionMap = new Map<string, { value: string; label: string }>()
  for (const list of interviewOptionsLists) {
    for (const opt of list) optionMap.set(opt.value, opt)
  }

  return (
    <>
      <PageHeader icon={Building} title="แก้ไขหน่วยงานลูกค้า" description={customer.name} />
      <CustomerForm
        customerId={customer.id}
        companies={companies}
        interviewOptions={[...optionMap.values()]}
        defaultValues={{
          status: customer.status ?? "อยู่ในสัญญา",
          name: customer.name,
          jobName: customer.jobName ?? "",
          jobType: customer.jobType?.startsWith("อื่นๆ - ") ? "อื่นๆ" : (customer.jobType ?? ""),
          jobTypeOther: customer.jobType?.startsWith("อื่นๆ - ") ? customer.jobType.slice("อื่นๆ - ".length) : "",
          customerType: customer.customerType ?? "",
          workingDays: workingHours.days,
          workingStartTime: workingHours.start,
          workingEndTime: workingHours.end,
          workingHoursRaw: customer.workingHours ?? "",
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
          workers: customer.workers.map((w) => ({
            id: w.id,
            interviewId: w.interviewId ? String(w.interviewId) : "",
            name: w.name,
            position: w.position ?? "",
            startDate: toDateInputValue(w.startDate),
            endDate: toDateInputValue(w.endDate),
            equipment: w.equipment ?? "",
            note: w.note ?? "",
          })),
        }}
      />
    </>
  )
}