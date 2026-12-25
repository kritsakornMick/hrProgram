import { NextResponse, type NextRequest } from "next/server"
import { audit } from "@/lib/audit"
import { toCsv } from "@/lib/csv"
import { canUseMenu, hasRole } from "@/lib/permissions"
import { requireUser } from "@/lib/session"
import { CUSTOMER_EXPORT_COLUMNS, queryCustomerExport } from "../export-data"
import { customerExportSchema } from "../export-schema"
import { CUSTOMER_EDITORS } from "../permissions"

/**
 * ส่งออกหน่วยงานลูกค้าเป็น CSV (เปิดใน Excel ได้) ตามช่วงวันที่ที่เลือก
 * มีชื่อและเบอร์ผู้ติดต่อ จึงจำกัด admin/hr และบันทึก audit "export" ทุกครั้ง
 */
export async function GET(request: NextRequest) {
  const user = await requireUser()
  if (!hasRole(user.role, CUSTOMER_EDITORS) || !canUseMenu(user, "/customers")) {
    return NextResponse.json({ error: "คุณไม่มีสิทธิ์ส่งออกรายงานนี้" }, { status: 403 })
  }

  const parsed = customerExportSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 })
  }

  const rows = await queryCustomerExport(parsed.data)
  await audit(user, "export", "customer", undefined, { ...parsed.data, rowCount: rows.length })

  const filename = `หน่วยงานลูกค้า-${parsed.data.from}_${parsed.data.to}.csv`
  return new NextResponse(toCsv(CUSTOMER_EXPORT_COLUMNS, rows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
