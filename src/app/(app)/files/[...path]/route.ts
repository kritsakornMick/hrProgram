import { auditView } from "@/lib/audit"
import { db } from "@/lib/db"
import type { MenuHref } from "@/lib/menu"
import { canUseMenu, hasRole, type Role } from "@/lib/permissions"
import { readMarketingFile } from "@/lib/marketing-files"
import { requireUser } from "@/lib/session"
import { readUpload } from "@/lib/storage"
import { areValidUploadPathSegments } from "@/lib/upload-path"

/**
 * เปิดไฟล์อัปโหลด เช่น /files/staff/12/3f9a….jpg (ต้องล็อกอินก่อนเสมอ ไฟล์ไม่ได้อยู่ใน public/)
 * เปิดได้เฉพาะโฟลเดอร์ใน FOLDER_RULES
 * - staff: รูปพนักงาน ทุกคนที่ล็อกอินดูได้ ส่วนลายเซ็นเฉพาะ admin/hr (เอาไปปลอมลายมือชื่อในเอกสารได้)
 * - document-checks: ไฟล์แนบของผู้สมัคร (ข้อมูลส่วนบุคคล) เฉพาะ admin/hr, ต้องเป็นไฟล์ที่มีในตาราง
 *   document_attachment และบันทึก audit "view" ทุกครั้ง (PDPA)
 * - applicants: รูปถ่าย สำเนาบัตรประชาชน และเรซูเม่ เฉพาะ admin/hr และบันทึก audit "view" ทุกครั้ง (PDPA)
 * - customer-vehicles: สำเนาทะเบียนรถและรูปอุบัติเหตุ เฉพาะ admin/hr, ต้องเป็นไฟล์ที่มีในตาราง customer_vehicle_file
 *   และบันทึก audit "view"
 * - customer-tor: ไฟล์ TOR เฉพาะ admin/hr, ต้องเป็นไฟล์ที่มีในตาราง customer_tor_file และบันทึก audit "view"
 *   ทั้งสองโฟลเดอร์นี้ ถ้าเป็นหน่วยงานที่มาจากระบบการตลาด ไฟล์จริงอยู่ที่ระบบการตลาด จะไปขอมาตอนเปิด
 * - menus: ผู้ใช้ที่สังกัดฝ่ายต้องเห็นเมนูใดเมนูหนึ่งในรายการ (ไฟล์ผู้สมัครแสดงทั้งหน้าใบสมัครและหน้าตรวจเอกสาร)
 *   ว่าง = ไม่จำกัดตามฝ่าย (รูปพนักงานใช้ในเอกสารหลายหน้า)
 */
const APPLICANT_FILE_MENUS: readonly MenuHref[] = ["/applicants", "/document-checks", "/documents"]

const FOLDER_RULES: Record<
  string,
  {
    roles: readonly Role[]
    menus: readonly MenuHref[]
    auditEntity?: "applicant" | "document_attachment" | "customer_vehicle_file" | "customer_tor_file"
  }
> = {
  staff: { roles: ["admin", "hr", "viewer"], menus: [] },
  "document-checks": { roles: ["admin", "hr"], menus: APPLICANT_FILE_MENUS, auditEntity: "document_attachment" },
  applicants: { roles: ["admin", "hr"], menus: APPLICANT_FILE_MENUS, auditEntity: "applicant" },
  "public-applications": { roles: ["admin", "hr"], menus: APPLICANT_FILE_MENUS, auditEntity: "document_attachment" },
  "customer-vehicles": { roles: ["admin", "hr"], menus: ["/customers"], auditEntity: "customer_vehicle_file" },
  "customer-tor": { roles: ["admin", "hr"], menus: ["/customers"], auditEntity: "customer_tor_file" },
}

const SIGNATURE_ROLES: readonly Role[] = ["admin", "hr"]

/** ชื่อไฟล์ภาษาไทยใน header ต้องเข้ารหัสแบบ RFC 5987 */
function encodeFileName(name: string) {
  return encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
}

function notFoundResponse() {
  return new Response("ไม่พบไฟล์", { status: 404, headers: { "Cache-Control": "no-store" } })
}

export async function GET(_request: Request, { params }: RouteContext<"/files/[...path]">) {
  const user = await requireUser()
  const { path: segments } = await params
  if (!areValidUploadPathSegments(segments)) return notFoundResponse()

  const [folder] = segments
  const rule = Object.hasOwn(FOLDER_RULES, folder) ? FOLDER_RULES[folder] : undefined
  // ไม่มีสิทธิ์ตอบ 404 เหมือนไม่มีไฟล์ จะได้ไม่บอกว่าไฟล์มีอยู่จริง
  if (!rule || !hasRole(user.role, rule.roles)) return notFoundResponse()
  if (rule.menus.length > 0 && !rule.menus.some((menu) => canUseMenu(user, menu))) return notFoundResponse()

  const relativePath = segments.join("/")
  /** ชื่อเดิมของไฟล์ ใช้ตอนผู้ใช้กดบันทึกลงเครื่อง (ชื่อบน disk เป็นตัวอักษรสุ่ม) */
  let downloadName = ""
  let isMarketingFile = false
  if (folder === "staff" && !hasRole(user.role, SIGNATURE_ROLES)) {
    const isSignature = await db.staff.findFirst({ where: { signaturePath: relativePath }, select: { id: true } })
    if (isSignature) return notFoundResponse()
  }
  if (rule.auditEntity === "document_attachment") {
    const attachment = await db.documentAttachment.findFirst({ where: { filePath: relativePath }, select: { id: true } })
    if (!attachment) return notFoundResponse()
    await auditView(user, rule.auditEntity, attachment.id)
  } else if (rule.auditEntity === "applicant") {
    const applicant = await db.applicant.findFirst({
      where: {
        OR: [
          { applicantPhotoFilePath: relativePath },
          { idCardFilePath: relativePath },
          { resumeFilePath: relativePath },
        ],
      },
      select: { id: true },
    })
    if (!applicant) return notFoundResponse()
    await auditView(user, rule.auditEntity, applicant.id)
  } else if (rule.auditEntity === "customer_vehicle_file") {
    const vehicleFile = await db.customerVehicleFile.findUnique({
      where: { filePath: relativePath },
      select: { id: true, vehicle: { select: { customer: { select: { marketingId: true } } } } },
    })
    if (!vehicleFile) return notFoundResponse()
    isMarketingFile = vehicleFile.vehicle.customer.marketingId !== null
    await auditView(user, rule.auditEntity, vehicleFile.id)
  } else if (rule.auditEntity === "customer_tor_file") {
    const torFile = await db.customerTorFile.findFirst({
      where: { filePath: relativePath },
      select: { id: true, originalName: true, customer: { select: { marketingId: true } } },
    })
    if (!torFile) return notFoundResponse()
    downloadName = torFile.originalName
    isMarketingFile = torFile.customer.marketingId !== null
    await auditView(user, rule.auditEntity, torFile.id)
  }

  const file = isMarketingFile ? await readMarketingFile(relativePath) : await readUpload(relativePath, folder)
  if (file === "unavailable") {
    return new Response("เปิดไฟล์ไม่ได้ เพราะระบบการตลาดไม่ตอบ กรุณาลองใหม่อีกครั้ง", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    })
  }
  if (!file) return notFoundResponse()

  const disposition =
    file.contentType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ? "attachment" : "inline"
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      // ห้าม cache: เครื่อง HR อาจใช้ร่วมกัน ถ้า cache ไว้ คนที่ออกจากระบบแล้วยังเปิดรูปจาก cache ได้
      "Cache-Control": "private, no-store",
      "Content-Disposition": downloadName
        ? `${disposition}; filename*=UTF-8''${encodeFileName(downloadName)}`
        : disposition,
      "X-Content-Type-Options": "nosniff",
    },
  })
}
