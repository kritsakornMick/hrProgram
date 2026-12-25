import "server-only"
import type { Prisma } from "@/generated/prisma/client"
import { auditAnonymous } from "@/lib/audit"
import { CUSTOMER_CANCELLED_STATUS } from "@/lib/contract-expiry"
import { db } from "@/lib/db"
import type { CustomerSync, SyncedCustomer } from "./sync-schema"

type Tx = Prisma.TransactionClient
export type CustomerSyncResult = "created" | "updated" | "deleted" | "cancelled" | "unchanged"

/**
 * รับข้อมูลหน่วยงานลูกค้า 1 แห่งจากระบบการตลาด (ส่งซ้ำได้ ผลเหมือนเดิม)
 * รายชื่อพนักงานประจำหน่วยงาน (workers) และการสัมภาษณ์เป็นของ HR ไม่ถูกแตะ
 */
export function applyCustomerSync(sync: CustomerSync): Promise<CustomerSyncResult> {
  return db.$transaction(
    async (tx) => {
      // หน่วยงานเดียวกันเข้าพร้อมกันได้ทีละคำขอ (ครอบคลุมตอนที่ยังไม่มีแถวให้ล็อก)
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('customer-sync'), ${sync.marketingId}::int)::text`
      // ล็อกแถวไว้ด้วย กัน HR เลือกหน่วยงานนี้ในใบสัมภาษณ์พอดีตอนกำลังจะลบ
      const [current] = await tx.$queryRaw<{ id: number; marketingRevision: bigint | null }[]>`
        SELECT "id", "marketingRevision" FROM "customer" WHERE "marketingId" = ${sync.marketingId}::int FOR UPDATE`
      if (current && current.marketingRevision !== null && current.marketingRevision >= BigInt(sync.revision)) {
        return "unchanged"
      }
      const revision = BigInt(sync.revision)
      const detail = { source: "marketing", marketingId: sync.marketingId }
      const log = (action: "create" | "update" | "delete", id: number, extra?: object) =>
        auditAnonymous(action, "customer", id, { ...detail, ...extra }, tx)

      if (!sync.customer) {
        if (!current) return "unchanged"
        const interviews = await tx.interview.count({ where: { customerId: current.id } })
        const workers = await tx.customerWorker.count({ where: { customerId: current.id } })
        if (interviews + workers === 0) {
          await tx.customer.delete({ where: { id: current.id } })
          await log("delete", current.id)
          return "deleted"
        }
        // HR ใช้หน่วยงานนี้ในเอกสารแล้ว เก็บไว้แต่ขึ้นว่ายกเลิก ส่วนไฟล์ถูกลบจากระบบการตลาดไปแล้วจึงเอารายการออก
        await tx.customerVehicleFile.deleteMany({ where: { vehicle: { customerId: current.id } } })
        await tx.customerTorFile.deleteMany({ where: { customerId: current.id } })
        await tx.customer.update({
          where: { id: current.id },
          data: { status: CUSTOMER_CANCELLED_STATUS, marketingRevision: revision },
        })
        await log("update", current.id, { status: CUSTOMER_CANCELLED_STATUS })
        return "cancelled"
      }

      const { company, contacts, vehicles, torFiles, ...fields } = sync.customer
      const data = { ...fields, companyId: await findOrCreateCompany(tx, company), marketingRevision: revision }
      const { id } = current
        ? await tx.customer.update({ where: { id: current.id }, data, select: { id: true } })
        : await tx.customer.create({ data: { ...data, marketingId: sync.marketingId }, select: { id: true } })
      await replaceDetails(tx, id, { contacts, vehicles, torFiles })
      await log(current ? "update" : "create", id)
      return current ? "updated" : "created"
    },
    { maxWait: 10_000, timeout: 30_000 },
  )
}

/**
 * บริษัทในเครือจับคู่ด้วยรหัส ถ้าไม่พบใช้ชื่อ ไม่พบทั้งคู่จึงเพิ่มให้ (HR เติมที่อยู่และเลขภาษีเองที่หน้าบริษัท)
 * ไม่แก้บริษัทที่มีอยู่แล้ว เพราะข้อมูลบริษัทใน HR ใช้พิมพ์หัวเอกสาร
 */
async function findOrCreateCompany(tx: Tx, company: SyncedCustomer["company"]): Promise<number | null> {
  if (!company) return null
  const found =
    (await tx.company.findUnique({ where: { code: company.code }, select: { id: true } })) ??
    (await tx.company.findFirst({ where: { nameTh: company.nameTh }, orderBy: { id: "asc" }, select: { id: true } }))
  if (found) return found.id
  const created = await tx.company.create({ data: company, select: { id: true } })
  await auditAnonymous("create", "company", created.id, { source: "marketing" }, tx)
  return created.id
}

/** ผู้ติดต่อ รถ อุบัติเหตุ และรายการไฟล์ ไม่มีข้อมูลอื่นของ HR ผูกอยู่ จึงแทนที่ทั้งชุด */
async function replaceDetails(
  tx: Tx,
  customerId: number,
  { contacts, vehicles, torFiles }: Pick<SyncedCustomer, "contacts" | "vehicles" | "torFiles">,
) {
  await tx.customerContact.deleteMany({ where: { customerId } })
  await tx.customerVehicle.deleteMany({ where: { customerId } })
  await tx.customerTorFile.deleteMany({ where: { customerId } })
  await tx.customerContact.createMany({ data: contacts.map((contact) => ({ ...contact, customerId })) })
  await tx.customerTorFile.createMany({ data: torFiles.map((file) => ({ ...file, customerId })) })
  for (const { files, accidents, ...vehicle } of vehicles) {
    const { id: vehicleId } = await tx.customerVehicle.create({
      data: { ...vehicle, customerId, files: { create: files } },
      select: { id: true },
    })
    for (const { files: photos, ...accident } of accidents) {
      await tx.customerVehicleAccident.create({
        data: { ...accident, vehicleId, files: { create: photos.map((photo) => ({ ...photo, vehicleId })) } },
      })
    }
  }
}
