import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"

/*
 * บัตรผ่านสำหรับอัปโหลดไฟล์แนบของใบสมัครออนไลน์ 1 ใบ
 * submitApplication สร้างให้หลังบันทึกใบสมัคร แล้ว browser ใช้ส่งไฟล์ทีละช่อง (uploadApplicationFile)
 * ผูกกับเลขที่แบบตรวจเอกสารและหมดอายุใน 30 นาที ลงลายเซ็นด้วย BETTER_AUTH_SECRET (ปลอมไม่ได้ถ้าไม่รู้ค่านี้)
 * รูปแบบ: <documentCheckId>.<หมดอายุ ms>.<ลายเซ็น>
 */

const TTL_MS = 30 * 60 * 1000

function secret() {
  const value = process.env.BETTER_AUTH_SECRET
  if (!value) throw new Error("ไม่ได้ตั้ง BETTER_AUTH_SECRET")
  return value
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(`public-apply-upload:${payload}`).digest("base64url")
}

export function createUploadToken(documentCheckId: number, now = Date.now()) {
  const payload = `${documentCheckId}.${now + TTL_MS}`
  return `${payload}.${sign(payload)}`
}

/** เลขที่แบบตรวจเอกสาร หรือ null ถ้าบัตรผ่านไม่ถูกต้อง/หมดอายุ */
export function readUploadToken(token: unknown, now = Date.now()): number | null {
  if (typeof token !== "string" || token.length > 200) return null
  const match = /^(\d{1,10})\.(\d{1,15})\.([\w-]{43})$/.exec(token)
  if (!match) return null
  const [, id, expires, signature] = match
  const expected = Buffer.from(sign(`${id}.${expires}`))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  if (Number(expires) < now) return null
  return Number(id)
}
