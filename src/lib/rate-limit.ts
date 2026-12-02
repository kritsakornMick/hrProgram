import "server-only"
import { headers } from "next/headers"

/*
 * จำกัดจำนวนครั้งต่อช่วงเวลา (กันบอตส่งฟอร์มสาธารณะรัวๆ เช่น หน้าสมัครงาน /apply)
 * เก็บในหน่วยความจำของ process: พอสำหรับเว็บนี้ที่รัน app กล่องเดียว (docker-compose.prod.yml)
 * รีสตาร์ท app แล้วนับใหม่ ถ้าวันหน้ารันหลายกล่องต้องย้ายไปเก็บที่ฐานข้อมูลหรือ Redis
 */

const hits = new Map<string, number[]>()
const MAX_KEYS = 10_000

/** true = ยังไม่เกิน (นับครั้งนี้แล้ว), false = เกินจำนวนที่กำหนดในช่วง windowMs */
export function takeRateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= limit) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)

  // กันหน่วยความจำโต: ล้าง key เก่าที่หมดช่วงเวลาแล้ว
  if (hits.size > MAX_KEYS) {
    for (const [k, times] of hits) {
      if (times.every((t) => now - t >= windowMs)) hits.delete(k)
    }
  }
  return true
}

/**
 * IP ของผู้ใช้ (หลัง Caddy ซึ่งตั้ง X-Forwarded-For เป็น IP จริงของผู้เข้าชม)
 * ไม่มี header (เปิดตรงบนเครื่อง dev) = "local"
 */
export async function clientIp() {
  const h = await headers()
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim()
  return forwarded || h.get("x-real-ip") || "local"
}
