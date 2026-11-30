import { requireUser } from "@/lib/session"
import { readUpload } from "@/lib/storage"

/**
 * เปิดไฟล์อัปโหลด เช่น /files/staff/12/3f9a….jpg (ต้องล็อกอินก่อนเสมอ ไฟล์ไม่ได้อยู่ใน public/)
 * เปิดได้เฉพาะโฟลเดอร์ใน ALLOWED_FOLDERS
 *
 * TODO(Tech Lead): ไฟล์แนบของผู้สมัคร (บัตร ปชช ทะเบียนบ้าน ฯลฯ) ต้องจำกัด admin/hr และบันทึก audit "view"
 *   ก่อนเพิ่มโฟลเดอร์นั้นในรายการนี้
 */
const ALLOWED_FOLDERS = new Set(["staff"])

function notFoundResponse() {
  return new Response("ไม่พบไฟล์", { status: 404, headers: { "Cache-Control": "no-store" } })
}

export async function GET(_request: Request, { params }: RouteContext<"/files/[...path]">) {
  await requireUser()
  const { path: segments } = await params
  if (!segments?.length || !ALLOWED_FOLDERS.has(segments[0])) return notFoundResponse()

  const file = await readUpload(segments.join("/"))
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
