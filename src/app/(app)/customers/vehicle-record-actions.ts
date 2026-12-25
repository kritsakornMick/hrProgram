"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult } from "@/lib/action-result"
import { audit } from "@/lib/audit"
import { parseDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { requireRole } from "@/lib/session"
import { deleteUpload, saveAttachment } from "@/lib/storage"
import { checkSubmissionFileSize } from "@/lib/upload-rules"
import { emptyToNull, isValidInt4Id } from "@/lib/validators"
import { CUSTOMER_EDITORS } from "./permissions"
import {
  MAX_ACCIDENT_PHOTOS,
  MAX_REGISTRATION_FILES,
  removedPhotoIdsSchema,
  vehicleAccidentSchema,
  type VehicleAccidentInput,
} from "./vehicle-record-schema"

const ACCIDENT_ENTITY = "customer_vehicle_accident"
const FILE_ENTITY = "customer_vehicle_file"

type SavedFile = { filePath: string; originalName: string; mimeType: string; sizeBytes: number }

/** ตัดชื่อไฟล์เดิมให้สั้นและไม่มีอักขระแปลก (เก็บไว้แสดงเท่านั้น ไม่ได้ใช้เป็นชื่อไฟล์บน disk) */
function cleanOriginalName(name: string) {
  return name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200) || "file"
}

function getFiles(formData: FormData): File[] {
  return formData.getAll("files").filter((value): value is File => value instanceof File)
}

async function deleteFiles(paths: string[]) {
  await Promise.all(paths.map((path) => deleteUpload(path)))
}

/** บันทึกทุกไฟล์ลง disk ถ้ามีไฟล์ใดไม่ผ่าน ลบไฟล์ที่บันทึกไปแล้วในรอบนี้ทั้งหมด */
async function saveFiles(
  files: File[],
  vehicleId: number,
  allowPdf: boolean,
): Promise<{ ok: true; saved: SavedFile[] } | { ok: false; error: string }> {
  const saved: SavedFile[] = []
  try {
    for (const file of files) {
      const result = await saveAttachment(file, `customer-vehicles/${vehicleId}`, allowPdf, { allowDocx: false })
      if (!result.ok) {
        await deleteFiles(saved.map((item) => item.filePath))
        return { ok: false, error: `${cleanOriginalName(file.name)}: ${result.error}` }
      }
      saved.push({
        filePath: result.path,
        originalName: cleanOriginalName(file.name),
        mimeType: result.mimeType,
        sizeBytes: result.sizeBytes,
      })
    }
  } catch (error) {
    await deleteFiles(saved.map((item) => item.filePath))
    throw error
  }
  return { ok: true, saved }
}

/** แนบสำเนาทะเบียนรถ (เพิ่มต่อจากไฟล์เดิม) FormData: "files" ส่งได้หลายไฟล์ */
export async function addVehicleRegistrationFiles(vehicleId: number, formData: FormData): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(vehicleId)) return { ok: false, error: "รหัสรถไม่ถูกต้อง" }

  const files = getFiles(formData)
  if (files.length === 0) return { ok: false, error: "กรุณาเลือกไฟล์สำเนาทะเบียน" }
  const sizeError = checkSubmissionFileSize(formData)
  if (sizeError) return { ok: false, error: sizeError }

  const vehicle = await db.customerVehicle.findUnique({
    where: { id: vehicleId },
    select: { customerId: true, _count: { select: { files: { where: { accidentId: null } } } } },
  })
  if (!vehicle) return { ok: false, error: "ไม่พบรถคันนี้ อาจถูกลบไปแล้ว" }
  if (vehicle._count.files + files.length > MAX_REGISTRATION_FILES) {
    return { ok: false, error: `แนบสำเนาทะเบียนได้ไม่เกิน ${MAX_REGISTRATION_FILES} ไฟล์ต่อรถ 1 คัน` }
  }

  const result = await saveFiles(files, vehicleId, true)
  if (!result.ok) return result

  try {
    await db.$transaction(async (tx) => {
      for (const file of result.saved) {
        const created = await tx.customerVehicleFile.create({ data: { ...file, vehicleId }, select: { id: true } })
        await audit(user, "create", FILE_ENTITY, created.id, { kind: "registration", vehicleId }, tx)
      }
    })
  } catch (error) {
    await deleteFiles(result.saved.map((file) => file.filePath))
    throw error
  }

  revalidatePath(`/customers/${vehicle.customerId}/edit`)
  return { ok: true, message: "แนบสำเนาทะเบียนเรียบร้อย" }
}

/** ลบสำเนาทะเบียน 1 ไฟล์ (รูปอุบัติเหตุลบผ่าน saveVehicleAccident) */
export async function deleteVehicleRegistrationFile(fileId: number): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(fileId)) return { ok: false, error: "รหัสไฟล์ไม่ถูกต้อง" }

  const file = await db.customerVehicleFile.findFirst({
    where: { id: fileId, accidentId: null },
    select: { filePath: true, vehicleId: true, vehicle: { select: { customerId: true } } },
  })
  if (!file) return { ok: false, error: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" }

  await db.$transaction(async (tx) => {
    await tx.customerVehicleFile.deleteMany({ where: { id: fileId } })
    await audit(user, "delete", FILE_ENTITY, fileId, { kind: "registration", vehicleId: file.vehicleId }, tx)
  })
  await deleteUpload(file.filePath)

  revalidatePath(`/customers/${file.vehicle.customerId}/edit`)
  return { ok: true, message: "ลบสำเนาทะเบียนเรียบร้อย" }
}

/**
 * เพิ่ม (accidentId = null) หรือแก้ไขอุบัติเหตุของรถ พร้อมรูปความเสียหายในครั้งเดียว
 * FormData: "files" = รูปใหม่ (หลายรูป), removedPhotoIds = รูปเดิมที่ลบออก
 */
export async function saveVehicleAccident(
  vehicleId: number,
  accidentId: number | null,
  input: VehicleAccidentInput,
  removedPhotoIds: number[],
  formData: FormData,
): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(vehicleId)) return { ok: false, error: "รหัสรถไม่ถูกต้อง" }
  if (accidentId !== null && !isValidInt4Id(accidentId)) return { ok: false, error: "รหัสอุบัติเหตุไม่ถูกต้อง" }

  const parsed = vehicleAccidentSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: "กรุณาตรวจสอบข้อมูล", fieldErrors: z.flattenError(parsed.error).fieldErrors }
  }
  const removed = removedPhotoIdsSchema.safeParse(removedPhotoIds)
  if (!removed.success) return { ok: false, error: "รายการรูปที่ลบไม่ถูกต้อง" }
  const files = getFiles(formData)
  const sizeError = checkSubmissionFileSize(formData)
  if (sizeError) return { ok: false, error: sizeError }

  const vehicle = await db.customerVehicle.findUnique({ where: { id: vehicleId }, select: { customerId: true } })
  if (!vehicle) return { ok: false, error: "ไม่พบรถคันนี้ อาจถูกลบไปแล้ว" }

  const existing =
    accidentId === null
      ? null
      : await db.customerVehicleAccident.findFirst({
          where: { id: accidentId, vehicleId },
          select: { files: { select: { id: true, filePath: true } } },
        })
  if (accidentId !== null && !existing) return { ok: false, error: "ไม่พบอุบัติเหตุรายการนี้ อาจถูกลบไปแล้ว" }

  // ลบได้เฉพาะรูปของอุบัติเหตุรายการนี้
  const photosToDelete = (existing?.files ?? []).filter((file) => removed.data.includes(file.id))
  const photoCount = (existing?.files.length ?? 0) - photosToDelete.length + files.length
  if (photoCount > MAX_ACCIDENT_PHOTOS) {
    return { ok: false, error: `แนบรูปได้ไม่เกิน ${MAX_ACCIDENT_PHOTOS} รูปต่ออุบัติเหตุ 1 ครั้ง` }
  }

  const result = await saveFiles(files, vehicleId, false)
  if (!result.ok) return result

  const data = {
    ...emptyToNull({ location: parsed.data.location, driverName: parsed.data.driverName }),
    occurredAt: parseDateInput(parsed.data.occurredAt)!,
    description: parsed.data.description,
  }
  try {
    await db.$transaction(async (tx) => {
      const accident =
        accidentId === null
          ? await tx.customerVehicleAccident.create({ data: { ...data, vehicleId }, select: { id: true } })
          : await tx.customerVehicleAccident.update({ where: { id: accidentId }, data, select: { id: true } })
      if (photosToDelete.length > 0) {
        await tx.customerVehicleFile.deleteMany({ where: { id: { in: photosToDelete.map((file) => file.id) } } })
      }
      if (result.saved.length > 0) {
        await tx.customerVehicleFile.createMany({
          data: result.saved.map((file) => ({ ...file, vehicleId, accidentId: accident.id })),
        })
      }
      await audit(
        user,
        accidentId === null ? "create" : "update",
        ACCIDENT_ENTITY,
        accident.id,
        { vehicleId, photosAdded: result.saved.length, photosRemoved: photosToDelete.length },
        tx,
      )
    })
  } catch (error) {
    await deleteFiles(result.saved.map((file) => file.filePath))
    throw error
  }
  // ลบรูปเก่าหลังบันทึกฐานข้อมูลสำเร็จแล้วเท่านั้น
  await deleteFiles(photosToDelete.map((file) => file.filePath))

  revalidatePath(`/customers/${vehicle.customerId}/edit`)
  return { ok: true, message: accidentId === null ? "บันทึกอุบัติเหตุเรียบร้อย" : "แก้ไขอุบัติเหตุเรียบร้อย" }
}

export async function deleteVehicleAccident(accidentId: number): Promise<ActionResult> {
  const access = await requireRole(CUSTOMER_EDITORS, "/customers")
  if (!access.ok) return access
  const user = access.user
  if (!isValidInt4Id(accidentId)) return { ok: false, error: "รหัสอุบัติเหตุไม่ถูกต้อง" }

  const accident = await db.customerVehicleAccident.findUnique({
    where: { id: accidentId },
    select: { vehicleId: true, files: { select: { filePath: true } }, vehicle: { select: { customerId: true } } },
  })
  if (!accident) return { ok: false, error: "ไม่พบอุบัติเหตุรายการนี้ อาจถูกลบไปแล้ว" }

  await db.$transaction(async (tx) => {
    await tx.customerVehicleAccident.deleteMany({ where: { id: accidentId } })
    await audit(user, "delete", ACCIDENT_ENTITY, accidentId, { vehicleId: accident.vehicleId }, tx)
  })
  await deleteFiles(accident.files.map((file) => file.filePath))

  revalidatePath(`/customers/${accident.vehicle.customerId}/edit`)
  return { ok: true, message: "ลบอุบัติเหตุเรียบร้อย" }
}
