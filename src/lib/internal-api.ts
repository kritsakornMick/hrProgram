import "server-only"
import { createHash, timingSafeEqual } from "node:crypto"

/*
 * การคุยกันระหว่างระบบ HR กับระบบการตลาด (server ถึง server ในเครื่องเดียวกัน ไม่ผ่านอินเทอร์เน็ต)
 * ทั้งสองระบบใช้ INTERNAL_API_TOKEN ค่าเดียวกัน ไม่ได้ตั้งหรือสั้นเกินไป = ปิดการเชื่อมต่อ
 */
const MIN_TOKEN_LENGTH = 32

export function getInternalToken(): string | null {
  const token = process.env.INTERNAL_API_TOKEN?.trim() ?? ""
  return token.length >= MIN_TOKEN_LENGTH ? token : null
}

const digest = (value: string) => createHash("sha256").update(value).digest()

/** คำขอมาจากระบบของเราจริงไหม (เทียบแบบใช้เวลาเท่ากันเสมอ เดารหัสจากเวลาที่ตอบไม่ได้) */
export function isInternalRequest(request: Request): boolean {
  const token = getInternalToken()
  if (!token) return false
  const received = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? ""
  return timingSafeEqual(digest(received), digest(token))
}
