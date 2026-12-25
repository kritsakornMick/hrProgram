import { A4Sheet, DocTitle } from "@/components/document/a4-sheet"
import type { Prisma } from "@/generated/prisma/client"
import { formatThaiDate, toDateInput } from "@/lib/dates"
import { isImageType } from "@/lib/upload-rules"
import { formatContractDuration } from "./contract-duration"
import { customerCode } from "./customer-code"
import { displayWorkingHours } from "./working-hours"

/** ข้อมูลทั้งหมดที่ใช้ในรายงานหน่วยงานลูกค้า 1 แห่ง */
export const customerReportInclude = {
  company: { select: { nameTh: true } },
  contacts: { orderBy: { id: "asc" } },
  vehicles: {
    orderBy: { id: "asc" },
    include: {
      files: { where: { accidentId: null }, select: { id: true } },
      accidents: {
        orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
        include: { files: { orderBy: { id: "asc" }, select: { id: true, filePath: true, mimeType: true } } },
      },
    },
  },
} satisfies Prisma.CustomerInclude

export type CustomerReportData = Prisma.CustomerGetPayload<{ include: typeof customerReportInclude }>

const THAI_MONTH = new Intl.DateTimeFormat("th-TH", { month: "long", timeZone: "UTC" })

export function formatMoney(value: { toString(): string } | null) {
  if (value === null) return null
  return Number(value.toString()).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function withUnit(value: string | null, unit: string) {
  return value === null ? null : `${value} ${unit}`
}

export function formatAwarded(year: number | null, month: number | null) {
  const monthName = month ? THAI_MONTH.format(new Date(Date.UTC(2000, month - 1, 1))) : null
  return [monthName, year ? `พ.ศ. ${year + 543}` : null].filter(Boolean).join(" ") || null
}

export function formatPenalty(customer: Pick<CustomerReportData, "dailyPenalty" | "dailyPenaltyPercent">) {
  if (customer.dailyPenalty !== null) return `${formatMoney(customer.dailyPenalty)} บาท`
  if (customer.dailyPenaltyPercent !== null) return `${Number(customer.dailyPenaltyPercent)}%`
  return null
}

type Item = { label: string; value: string | null | undefined; wide?: boolean }

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-[1.2em]">
      <h3 className="mb-[0.4em] break-after-avoid border-b border-current pb-[0.1em] text-[1.1em] font-bold">{title}</h3>
      {children}
    </section>
  )
}

/** รายการหัวข้อกับค่า 2 คอลัมน์ ช่องที่ไม่ได้กรอกแสดง "-" */
function Details({ items }: { items: Item[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-[1.5em] gap-y-[0.1em]">
      {items.map((item) => (
        <div key={item.label} className={item.wide ? "col-span-2 flex gap-[0.5em]" : "flex min-w-0 gap-[0.5em]"}>
          <dt className="shrink-0 font-semibold">{item.label}</dt>
          <dd className="min-w-0 break-words whitespace-pre-line">{item.value || "-"}</dd>
        </div>
      ))}
    </dl>
  )
}

/** รายงานข้อมูลหน่วยงานลูกค้า 1 แห่ง ยาวได้หลายหน้า (แบ่งหน้าอัตโนมัติด้วย .a4-report ใน globals.css) */
export function CustomerReport({ customer, printedAt }: { customer: CustomerReportData; printedAt: Date }) {
  const code = customerCode(customer)
  const vehicleCount = customer.vehicles.length
  const isRentalJob = customer.jobType?.startsWith("เช่ารถ") ?? false
  const hasPeriod = customer.startDate && customer.endDate

  return (
    <A4Sheet className="a4-report print:shadow-none">
      <DocTitle sub={customer.name}>รายงานข้อมูลหน่วยงานลูกค้า</DocTitle>
      <p className="text-right">
        รหัส {code} · ออกรายงานวันที่ {formatThaiDate(printedAt)}
      </p>

      <Section title="ข้อมูลหน่วยงาน">
        <Details
          items={[
            { label: "ชื่อหน่วยงาน", value: customer.name, wide: true },
            { label: "ชื่องาน", value: customer.jobName, wide: true },
            { label: "ภายใต้บริษัท", value: customer.company?.nameTh, wide: true },
            { label: "ประเภทงาน", value: customer.jobType },
            { label: "ประเภทลูกค้า", value: customer.customerType },
            { label: "โทรศัพท์", value: customer.phone },
            { label: "อีเมล", value: customer.email },
            { label: "ที่อยู่", value: customer.address, wide: true },
          ]}
        />
      </Section>

      <Section title="สัญญาและกำลังคน">
        <Details
          items={[
            { label: "สถานะ", value: customer.status },
            { label: "ได้งานเมื่อ", value: formatAwarded(customer.awardedYear, customer.awardedMonth) },
            { label: "วันเริ่มงาน", value: formatThaiDate(customer.startDate) },
            { label: "วันสิ้นสุดงาน", value: formatThaiDate(customer.endDate) },
            {
              label: "ระยะเวลา",
              value: hasPeriod
                ? formatContractDuration(toDateInput(customer.startDate), toDateInput(customer.endDate))
                : null,
            },
            { label: "วันเวลาทำงาน", value: displayWorkingHours(customer.workingHours) },
            { label: "มูลค่าสัญญา", value: withUnit(formatMoney(customer.contractValue), "บาท") },
            { label: "ค่าปรับต่อวัน", value: formatPenalty(customer) },
            { label: "พนักงานหลัก", value: withUnit(customer.headcount?.toLocaleString("th-TH") ?? null, "คน") },
            { label: "พนักงานสำรอง", value: withUnit(customer.reserveHeadcount?.toLocaleString("th-TH") ?? null, "คน") },
            ...(isRentalJob || vehicleCount > 0
              ? [
                  {
                    label: "จำนวนรถที่ทำสัญญา",
                    value: vehicleCount > 0 ? `${vehicleCount.toLocaleString("th-TH")} คัน` : "ยังไม่ได้บันทึกรถ",
                  },
                ]
              : []),
            { label: "หมายเหตุ", value: customer.note, wide: true },
          ]}
        />
      </Section>

      <Section title={`ผู้ติดต่อ (${customer.contacts.length} คน)`}>
        {customer.contacts.length === 0 ? (
          <p>ไม่มีข้อมูล</p>
        ) : (
          <table className="w-full table-fixed border-collapse text-left [&_td]:border [&_td]:border-current [&_td]:px-[0.4em] [&_td]:align-top [&_td]:break-words [&_th]:border [&_th]:border-current [&_th]:px-[0.4em] [&_tr]:break-inside-avoid">
            <thead>
              <tr>
                <th>ชื่อ</th>
                <th>ฝ่าย</th>
                <th>โทรศัพท์</th>
                <th>อีเมล</th>
                <th>หมายเหตุ</th>
              </tr>
            </thead>
            <tbody>
              {customer.contacts.map((contact) => (
                <tr key={contact.id}>
                  <td>{contact.name}</td>
                  <td>{contact.department || "-"}</td>
                  <td>{contact.phone || "-"}</td>
                  <td>{contact.email || "-"}</td>
                  <td>{contact.note || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      {customer.vehicles.length > 0 && (
        <Section title={`รถ (${customer.vehicles.length} คัน)`}>
          <div className="space-y-[1.2em]">
            {customer.vehicles.map((vehicle, index) => (
              <VehicleReport key={vehicle.id} vehicle={vehicle} no={index + 1} />
            ))}
          </div>
        </Section>
      )}
    </A4Sheet>
  )
}

function VehicleReport({ vehicle, no }: { vehicle: CustomerReportData["vehicles"][number]; no: number }) {
  const rent = withUnit(formatMoney(vehicle.monthlyRent), "บาท")
  return (
    <div>
      <div className="break-inside-avoid">
        <h4 className="font-bold">
          คันที่ {no} ทะเบียน {[vehicle.plateNo, vehicle.plateProvince].filter(Boolean).join(" ")}
        </h4>
        <Details
          items={[
            { label: "ประเภทรถ", value: vehicle.vehicleType },
            { label: "ยี่ห้อ/รุ่น", value: [vehicle.brand, vehicle.model].filter(Boolean).join(" ") },
            { label: "สี", value: vehicle.color },
            { label: "ปีรถ", value: vehicle.modelYear ? `พ.ศ. ${vehicle.modelYear + 543}` : null },
            { label: "เลขตัวถัง", value: vehicle.chassisNo },
            { label: "เลขเครื่อง", value: vehicle.engineNo },
            {
              label: "คนขับ",
              value:
                [
                  vehicle.withDriver === null ? null : vehicle.withDriver ? "พร้อมคนขับ" : "ไม่พร้อมคนขับ",
                  vehicle.driverName,
                ]
                  .filter(Boolean)
                  .join(" ") || null,
            },
            { label: "ค่าเช่า/เดือน", value: rent && vehicle.vatType ? `${rent} (${vehicle.vatType} VAT)` : rent },
            { label: "พ.ร.บ. หมดอายุ", value: formatThaiDate(vehicle.compulsoryInsuranceExpiresAt) },
            { label: "ภาษีหมดอายุ", value: formatThaiDate(vehicle.taxExpiresAt) },
            { label: "ประกันหมดอายุ", value: formatThaiDate(vehicle.insuranceExpiresAt) },
            { label: "เลขกรมธรรม์", value: vehicle.insurancePolicyNo },
            { label: "บริษัทประกัน", value: vehicle.insuranceCompany },
            {
              label: "สำเนาทะเบียน",
              value: vehicle.files.length > 0 ? `แนบในระบบแล้ว ${vehicle.files.length} ไฟล์` : "ยังไม่ได้แนบ",
            },
            { label: "หมายเหตุ", value: vehicle.note, wide: true },
          ]}
        />
      </div>

      {vehicle.accidents.length > 0 && (
        <div className="mt-[0.6em] space-y-[0.8em] border-l-2 border-current pl-[1em]">
          <p className="break-after-avoid font-bold">อุบัติเหตุ ({vehicle.accidents.length} ครั้ง)</p>
          {vehicle.accidents.map((accident) => (
            <div key={accident.id}>
              <Details
                items={[
                  { label: "วันที่เกิดเหตุ", value: formatThaiDate(accident.occurredAt) },
                  { label: "ผู้ขับขี่", value: accident.driverName },
                  { label: "สถานที่", value: accident.location, wide: true },
                  { label: "เหตุการณ์และความเสียหาย", value: accident.description, wide: true },
                ]}
              />
              {accident.files.length > 0 && (
                <div className="mt-[0.4em] grid grid-cols-3 gap-[0.5em]">
                  {accident.files
                    .filter((file) => isImageType(file.mimeType))
                    .map((file, index) => (
                      // ใช้ <img> ธรรมดา: ไฟล์อยู่หลัง /files (ต้องล็อกอิน) ถ้าใช้ next/image จะถูกเก็บสำเนาใน cache ของตัวย่อรูป
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={file.id}
                        src={`/files/${file.filePath}`}
                        alt={`รูปความเสียหายที่ ${index + 1}`}
                        className="aspect-4/3 w-full break-inside-avoid border border-current object-contain"
                      />
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
