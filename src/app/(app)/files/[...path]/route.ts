import { auditView } from "@/lib/audit"
import { db } from "@/lib/db"
import { hasRole, type Role } from "@/lib/permissions"
import { requireUser } from "@/lib/session"
import { readUpload } from "@/lib/storage"

/**
 * เปิดไฟล์อัปโหลด เช่น /files/staff/12/3f9a….jpg (ต้องล็อกอินก่อนเสมอ ไฟล์ไม่ได้อยู่ใน public/)
 * เปิดได้เฉพาะโฟลเดอร์ใน FOLDER_RULES
 * - staff: รูปพนักงาน ทุกคนที่ล็อกอินดูได้ ส่วนลายเซ็นเฉพาะ admin/hr (เอาไปปลอมลายมือชื่อในเอกสารได้)
 * - document-checks: ไฟล์แนบของผู้สมัคร (ข้อมูลส่วนบุคคล) เฉพาะ admin/hr, ต้องเป็นไฟล์ที่มีในตาราง
 *   document_attachment และบันทึก audit "view" ทุกครั้ง (PDPA)
 */
const FOLDER_RULES: Record<string, { roles: readonly Role[]; attachment: boolean }> = {
  staff: { roles: ["admin", "hr", "viewer"], attachment: false },
  "document-checks": { roles: ["admin", "hr"], attachment: true },
}

const SIGNATURE_ROLES: readonly Role[] = ["admin", "hr"]

function notFoundResponse() {
  return new Response("ไม่พบไฟล์", { status: 404, headers: { "Cache-Control": "no-store" } })
}

export async function GET(_request: Request, { params }: RouteContext<"/files/[...path]">) {
  const user = await requireUser()
  const { path: segments } = await params
  const rule = segments?.length ? FOLDER_RULES[segments[0]] : undefined
  // ไม่มีสิทธิ์ตอบ 404 เหมือนไม่มีไฟล์ จะได้ไม่บอกว่าไฟล์มีอยู่จริง
  if (!rule || !hasRole(user.role, rule.roles)) return notFoundResponse()

  const relativePath = segments.join("/")
  if (segments[0] === "staff" && !hasRole(user.role, SIGNATURE_ROLES)) {
    const isSignature = await db.staff.findFirst({ where: { signaturePath: relativePath }, select: { id: true } })
    if (isSignature) return notFoundResponse()
  }
  if (rule.attachment) {
    const attachment = await db.documentAttachment.findFirst({ where: { filePath: relativePath }, select: { id: true } })
    if (!attachment) return notFoundResponse()
    await auditView(user, "document_attachment", attachment.id)
  }

  const file = await readUpload(relativePath)
  if (!file) return notFoundResponse()

  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      // ห้าม cache: เครื่อง HR อาจใช้ร่วมกัน ถ้า cache ไว้ คนที่ออกจากระบบแล้วยังเปิดรูปจาก cache ได้
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
