import { CarFront, FileText } from "lucide-react"
import Image from "next/image"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatThaiDate } from "@/lib/dates"
import { formatBytes, isImageType } from "@/lib/upload-rules"
import type { CustomerDetailData } from "./customer-detail"
import { DetailList } from "./customer-detail"
import { formatMoney } from "./customer-report"

type Vehicle = CustomerDetailData["vehicles"][number]

const fileUrl = (file: { filePath: string }) => `/files/${file.filePath}`

/** รถ สำเนาทะเบียน และอุบัติเหตุ (กรอกที่ระบบการตลาด) */
export function CustomerVehicles({ vehicles }: { vehicles: Vehicle[] }) {
  return (
    <Card className="overflow-hidden pt-0 shadow-sm">
      <CardHeader className="bg-primary py-3.5 text-primary-foreground">
        <CardTitle className="flex items-center gap-2 text-base">
          <CarFront className="size-4 shrink-0" />
          รถ ({vehicles.length} คัน)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-6">
        {vehicles.map((vehicle) => (
          <VehicleDetail key={vehicle.id} vehicle={vehicle} />
        ))}
      </CardContent>
    </Card>
  )
}

function VehicleDetail({ vehicle }: { vehicle: Vehicle }) {
  const plate = [vehicle.plateNo, vehicle.plateProvince].filter(Boolean).join(" ")
  const rent = formatMoney(vehicle.monthlyRent)
  const vat = vehicle.vatType && `${vehicle.vatType} VAT`
  return (
    <section aria-label={`รถทะเบียน ${plate}`} className="space-y-4 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <h3 className="border-b pb-3 font-semibold">{plate}</h3>
      <DetailList
        items={[
          { label: "ประเภทรถ", value: vehicle.vehicleType },
          { label: "ยี่ห้อ / รุ่น", value: [vehicle.brand, vehicle.model].filter(Boolean).join(" ") },
          { label: "สี", value: vehicle.color },
          { label: "ปีรถ", value: vehicle.modelYear ? `พ.ศ. ${vehicle.modelYear + 543}` : null },
          { label: "เลขตัวถัง", value: vehicle.chassisNo },
          { label: "เลขเครื่อง", value: vehicle.engineNo },
          {
            label: "คนขับ",
            value: [vehicle.withDriver === null ? null : vehicle.withDriver ? "พร้อมคนขับ" : "ไม่พร้อมคนขับ", vehicle.driverName]
              .filter(Boolean)
              .join(" · "),
          },
          { label: "ค่าเช่าต่อเดือน", value: [rent && `${rent} บาท`, vat].filter(Boolean).join(" · ") },
          { label: "ภาษีหมดอายุ", value: formatThaiDate(vehicle.taxExpiresAt) },
          { label: "พ.ร.บ. หมดอายุ", value: formatThaiDate(vehicle.compulsoryInsuranceExpiresAt) },
          {
            label: "ประกัน",
            value: [vehicle.insuranceCompany, vehicle.insurancePolicyNo].filter(Boolean).join(" · "),
          },
          { label: "ประกันหมดอายุ", value: formatThaiDate(vehicle.insuranceExpiresAt) },
          { label: "หมายเหตุ", value: vehicle.note, wide: true },
        ]}
      />

      <div className="space-y-3 border-t pt-4">
        <h4 className="text-sm font-semibold">สำเนาทะเบียนรถ ({vehicle.files.length} ไฟล์)</h4>
        {vehicle.files.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {vehicle.files.map((file) => (
              <li key={file.id} className="flex min-w-0 items-center gap-3 rounded-lg border p-2">
                {isImageType(file.mimeType) ? (
                  <Image
                    src={fileUrl(file)}
                    alt=""
                    width={48}
                    height={48}
                    unoptimized
                    className="size-12 shrink-0 rounded object-cover"
                  />
                ) : (
                  <FileText className="size-12 shrink-0 p-2 text-muted-foreground" aria-hidden />
                )}
                <div className="min-w-0 flex-1 text-sm">
                  <a
                    href={fileUrl(file)}
                    target="_blank"
                    rel="noopener"
                    className="block truncate font-medium text-primary hover:underline"
                  >
                    {file.originalName}
                  </a>
                  <p className="text-xs text-muted-foreground">{formatBytes(file.sizeBytes)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3 border-t pt-4">
        <h4 className="text-sm font-semibold">อุบัติเหตุ ({vehicle.accidents.length} ครั้ง)</h4>
        {vehicle.accidents.map((accident) => (
          <div key={accident.id} className="space-y-3 rounded-lg border p-3 text-sm">
            <div>
              <p className="font-medium">{formatThaiDate(accident.occurredAt)}</p>
              <p className="break-words text-muted-foreground">
                {[accident.location, accident.driverName && `ผู้ขับขี่ ${accident.driverName}`].filter(Boolean).join(" · ")}
              </p>
            </div>
            <p className="break-words whitespace-pre-line">{accident.description}</p>
            {accident.files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {accident.files.map((photo, index) => (
                  <a
                    key={photo.id}
                    href={fileUrl(photo)}
                    target="_blank"
                    rel="noopener"
                    aria-label={`เปิดรูปความเสียหายที่ ${index + 1}`}
                    className="rounded-md border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Image
                      src={fileUrl(photo)}
                      alt={`รูปความเสียหายที่ ${index + 1}`}
                      width={80}
                      height={80}
                      unoptimized
                      className="size-20 rounded-md object-cover"
                    />
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
