import "server-only"
import { getInternalToken } from "./internal-api"
import { contentTypeForPath } from "./storage"

/** ไฟล์ TOR ใหญ่สุด 20 MB รับในเครื่องเดียวกัน 20 วินาทีจึงเหลือเฟือ */
const TIMEOUT_MS = 20_000

/**
 * อ่านไฟล์ของหน่วยงานลูกค้าจากระบบการตลาด (ไฟล์จริงอยู่ที่นั่นที่เดียว HR เก็บแค่ชื่อและ path)
 * null = ไม่มีไฟล์แล้ว, "unavailable" = ระบบการตลาดไม่ตอบหรือยังไม่ได้ตั้งค่า
 */
export async function readMarketingFile(relativePath: string) {
  const contentType = contentTypeForPath(relativePath)
  if (!contentType) return null
  const baseUrl = process.env.MARKETING_INTERNAL_URL?.trim()
  const token = getInternalToken()
  if (!baseUrl || !token) return "unavailable"
  try {
    const response = await fetch(new URL(`/api/internal/files/${relativePath}`, baseUrl), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`status ${response.status}`)
    return { data: Buffer.from(await response.arrayBuffer()), contentType }
  } catch (error) {
    console.error("อ่านไฟล์จากระบบการตลาดไม่ได้:", error instanceof Error ? error.message : error)
    return "unavailable"
  }
}
