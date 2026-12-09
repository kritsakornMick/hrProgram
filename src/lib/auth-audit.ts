import "server-only"
import type { AuditAction } from "@/lib/audit"
import { db } from "@/lib/db"

type AuthEvent =
  | { action: Extract<AuditAction, "login" | "logout">; userId: string }
  | { action: Extract<AuditAction, "login_failed">; email: unknown }

export async function recordAuthAudit(event: AuthEvent) {
  try {
    let userId: string | null
    if (event.action === "login_failed") {
      const user = typeof event.email === "string" && event.email.length > 0
        ? await db.user.findUnique({ where: { email: event.email.toLowerCase() }, select: { id: true } })
        : null
      userId = user?.id ?? null
    } else {
      userId = event.userId
    }
    await db.auditLog.create({ data: { action: event.action, entity: "user", userId } })
  } catch {
    // ข้อผิดพลาดของฐานข้อมูลอาจมีข้อมูลจากคำขอ จึงบันทึกเฉพาะประเภทเหตุการณ์
    console.error("บันทึกประวัติการยืนยันตัวตนไม่สำเร็จ", event.action)
  }
}
