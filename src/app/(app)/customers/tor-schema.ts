import type { Prisma } from "@/generated/prisma/client"

/** ใหม่สุดอยู่บน */
export const torFileOrder = [{ uploadedAt: "desc" }, { id: "desc" }] satisfies Prisma.CustomerTorFileOrderByWithRelationInput[]

export type TorFileItem = {
  id: number
  url: string
  name: string
  mimeType: string
  sizeBytes: number
  uploadedAt: Date
}

export function toTorFileItem(file: {
  id: number
  filePath: string
  originalName: string
  mimeType: string
  sizeBytes: number
  uploadedAt: Date
}): TorFileItem {
  return {
    id: file.id,
    url: `/files/${file.filePath}`,
    name: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    uploadedAt: file.uploadedAt,
  }
}

/** ตัดชื่อไฟล์เดิมให้สั้นและไม่มีอักขระแปลก (ตัดตามตัวอักษร ไม่ให้ emoji ขาดครึ่ง) */
export function cleanTorFileName(name: string) {
  return [...name.toWellFormed().replace(/[\\/\u0000-\u001f]/g, "_")].slice(0, 200).join("") || "file"
}
