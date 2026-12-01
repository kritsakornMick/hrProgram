import "dotenv/config"
import { Client } from "pg"

/*
 * กันรัน seed / db:reset ใส่ฐานข้อมูลจริง (seed ล้างข้อมูลทุกตารางก่อนสร้างข้อมูลปลอม)
 * ปฏิเสธเมื่อเจอข้อใดข้อหนึ่ง:
 *   1. NODE_ENV เป็น production
 *   2. ฐานข้อมูลไม่ได้อยู่ที่ localhost / 127.0.0.1
 *   3. มีบัญชีผู้ใช้ที่ไม่ใช่บัญชีทดสอบ (@example.com) ซึ่งแปลว่าน่าจะเป็นข้อมูลจริง
 *      ข้อนี้สำคัญที่สุด เพราะบน VPS ฐานข้อมูลจริงก็อยู่ที่ localhost และ shell อาจไม่ได้ตั้ง NODE_ENV
 * ถ้าตั้งใจล้างฐานข้อมูลนั้นจริงๆ ให้ยืนยันด้วยการพิมพ์ชื่อฐานข้อมูล เช่น ALLOW_SEED=hr
 * (ใช้ชื่อฐานข้อมูลแทน "yes" จะได้ไม่เผลอตั้งค้างไว้แล้วใช้ได้กับทุกฐานข้อมูล)
 */

const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1"])
const SEED_EMAIL_DOMAIN = "@example.com"

function parseDatabaseUrl(databaseUrl: string | undefined) {
  if (!databaseUrl) throw new Error("ยกเลิก seed: ไม่พบ DATABASE_URL")
  try {
    const url = new URL(databaseUrl)
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") throw new Error()
    return { host: url.hostname.toLowerCase(), databaseName: decodeURIComponent(url.pathname.slice(1)) }
  } catch {
    throw new Error("ยกเลิก seed: DATABASE_URL ต้องเป็น PostgreSQL URL ที่ถูกต้อง")
  }
}

/** จำนวนบัญชีผู้ใช้ที่ไม่ใช่บัญชีทดสอบ (ฐานข้อมูลใหม่ที่ยังไม่มีตาราง = 0) */
async function countNonSeedUsers(connectionString: string) {
  const client = new Client({ connectionString })
  try {
    await client.connect()
    const { rows } = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM "user" WHERE lower(email) NOT LIKE $1`,
      [`%${SEED_EMAIL_DOMAIN}`],
    )
    return Number(rows[0]?.count ?? 0)
  } catch (error) {
    // 42P01 = ยังไม่มีตาราง user, 3D000 = ยังไม่มีฐานข้อมูล (เครื่องใหม่ ก่อน migrate)
    const code = (error as { code?: string }).code
    if (code === "42P01" || code === "3D000") return 0
    throw new Error(`ยกเลิก seed: ตรวจฐานข้อมูลไม่ได้ (${error instanceof Error ? error.message : String(error)})`)
  } finally {
    await client.end().catch(() => {})
  }
}

export async function assertSafeToSeed() {
  const databaseUrl = process.env.DATABASE_URL
  const { host, databaseName } = parseDatabaseUrl(databaseUrl)
  const confirmed = Boolean(databaseName) && process.env.ALLOW_SEED === databaseName

  const reasons: string[] = []
  const refuseUnlessConfirmed = () => {
    if (reasons.length === 0 || confirmed) return
    throw new Error(
      `ยกเลิก seed: ${reasons.join(" และ ")}\n` +
        `seed จะลบข้อมูลทุกตารางในฐานข้อมูล "${databaseName}" ถ้าตั้งใจจริงให้ยืนยันด้วย ALLOW_SEED=${databaseName}`,
    )
  }

  if (process.env.NODE_ENV === "production") reasons.push("NODE_ENV เป็น production")
  if (!LOCAL_DATABASE_HOSTS.has(host)) reasons.push("ฐานข้อมูลไม่ได้อยู่ที่ localhost หรือ 127.0.0.1")
  refuseUnlessConfirmed() // ไม่ต้องเชื่อมต่อฐานข้อมูลภายนอกเลยถ้ายังไม่ได้ยืนยัน

  const nonSeedUsers = await countNonSeedUsers(databaseUrl!)
  if (nonSeedUsers > 0) {
    reasons.push(`มีผู้ใช้ ${nonSeedUsers} บัญชีที่ไม่ใช่บัญชีทดสอบ (${SEED_EMAIL_DOMAIN}) อาจเป็นข้อมูลจริง`)
  }
  refuseUnlessConfirmed()

  if (reasons.length > 0) {
    console.warn(`คำเตือน: ยืนยัน ALLOW_SEED=${databaseName} แล้ว จะล้างข้อมูลทั้งหมดในฐานข้อมูลนี้ (${reasons.join(", ")})`)
  }
}

// db:reset เรียกไฟล์นี้ตรงๆ ก่อน prisma migrate reset (ซึ่งลบทุกตาราง)
if (require.main === module) {
  assertSafeToSeed().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
