import { applyCustomerSync } from "@/app/(app)/customers/sync"
import { customerSyncSchema } from "@/app/(app)/customers/sync-schema"
import { isInternalRequest } from "@/lib/internal-api"

const headers = { "Cache-Control": "no-store" }

/**
 * ระบบการตลาดส่งข้อมูลหน่วยงานลูกค้ามาที่นี่ทุกครั้งที่บันทึกหรือลบ
 * ไม่มีผู้ใช้ล็อกอิน ตรวจด้วย INTERNAL_API_TOKEN แทน และ Caddy ไม่ให้เรียกจากอินเทอร์เน็ต
 */
export async function POST(request: Request) {
  if (!isInternalRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401, headers })

  const parsed = customerSyncSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    // บอกแค่ชื่อช่อง ไม่ส่งค่ากลับ (อาจเป็นข้อมูลส่วนบุคคล และฝั่งการตลาดเก็บข้อความนี้ไว้)
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))].slice(0, 5)
    return Response.json({ error: `ข้อมูลไม่ถูกต้อง: ${fields.join(", ")}` }, { status: 422, headers })
  }
  return Response.json({ result: await applyCustomerSync(parsed.data) }, { headers })
}
