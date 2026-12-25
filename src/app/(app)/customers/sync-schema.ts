import { z } from "zod"

/*
 * ข้อมูลหน่วยงานลูกค้าที่ระบบการตลาดส่งมา (ค่าตรงกับช่องในฐานข้อมูล ไม่ใช่ค่าจากฟอร์ม)
 * คู่กับ src/lib/hr-sync.ts ของระบบการตลาด: เพิ่มช่องใหม่ให้เพิ่มที่นี่และขึ้นระบบ HR ก่อน
 * การตลาดตรวจกติกาของฟอร์มไปแล้ว ที่นี่ตรวจแค่ชนิดและขนาด ไม่ให้ข้อมูลที่บันทึกได้แล้วส่งมาไม่ผ่าน
 */
const MAX_INT4 = 2_147_483_647
const text = (max = 1000) => z.string().max(max).nullable()
const requiredText = (max = 1000) => z.string().min(1).max(max)
const int = z.number().int().min(0).max(MAX_INT4).nullable()
const date = z.iso.date().transform((value) => new Date(`${value}T00:00:00.000Z`))
const money = (digits: number, decimals: number) =>
  z.string().regex(new RegExp(`^\\d{1,${digits}}(\\.\\d{1,${decimals}})?$`)).nullable()

const EXTENSION = "(jpg|png|webp|gif|bmp|pdf|docx)"
const file = (folder: string) =>
  z.object({
    filePath: z.string().regex(new RegExp(`^${folder}/\\d{1,10}/[0-9a-f-]{36}\\.${EXTENSION}$`)),
    originalName: requiredText(255),
    mimeType: requiredText(150),
    sizeBytes: z.number().int().min(0).max(MAX_INT4),
    uploadedAt: z.iso.datetime().transform((value) => new Date(value)),
  })
const vehicleFiles = z.array(file("customer-vehicles")).max(50)

const accident = z.object({
  occurredAt: date,
  location: text(),
  driverName: text(),
  description: requiredText(5000),
  files: vehicleFiles,
})

const vehicle = z.object({
  plateNo: requiredText(),
  plateProvince: text(),
  vehicleType: text(),
  brand: text(),
  model: text(),
  color: text(),
  modelYear: int,
  chassisNo: text(),
  engineNo: text(),
  withDriver: z.boolean().nullable(),
  driverName: text(),
  monthlyRent: money(10, 2),
  vatType: text(),
  taxExpiresAt: date.nullable(),
  compulsoryInsuranceExpiresAt: date.nullable(),
  insuranceCompany: text(),
  insurancePolicyNo: text(),
  insuranceExpiresAt: date.nullable(),
  note: text(5000),
  /** สำเนาทะเบียนรถ */
  files: vehicleFiles,
  accidents: z.array(accident).max(500),
})

const customer = z.object({
  company: z.object({ code: requiredText(100), nameTh: requiredText() }).nullable(),
  status: text(),
  name: requiredText(),
  jobName: text(),
  jobType: text(),
  customerType: text(),
  workingHours: text(),
  awardedYear: int,
  awardedMonth: int,
  address: text(),
  phone: text(),
  email: text(),
  startDate: date.nullable(),
  endDate: date.nullable(),
  contractValue: money(12, 2),
  dailyPenalty: money(10, 2),
  dailyPenaltyPercent: money(3, 3),
  headcount: int,
  reserveHeadcount: int,
  note: text(5000),
  contacts: z
    .array(z.object({ name: requiredText(), department: text(), phone: text(), email: text(), note: text() }))
    .max(200),
  vehicles: z.array(vehicle).max(500),
  torFiles: z.array(file("customer-tor")).max(1000),
})

export const customerSyncSchema = z.object({
  marketingId: z.number().int().min(1).max(MAX_INT4),
  /** เพิ่มขึ้นทุกครั้งที่การตลาดบันทึก (อิงเวลา) ข้อมูลที่มาช้ากว่ารุ่นที่มีอยู่จะไม่ถูกใช้ */
  revision: z.number().int().positive(),
  /** null = ถูกลบในระบบการตลาดแล้ว */
  customer: customer.nullable(),
})

export type CustomerSync = z.infer<typeof customerSyncSchema>
export type SyncedCustomer = z.infer<typeof customer>
