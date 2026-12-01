import "dotenv/config"

const localDatabaseHosts = new Set(["localhost", "127.0.0.1"])
const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error("ยกเลิก seed: ไม่พบ DATABASE_URL")
}

let databaseHost: string
try {
  const parsedUrl = new URL(databaseUrl)
  if (parsedUrl.protocol !== "postgres:" && parsedUrl.protocol !== "postgresql:") {
    throw new Error()
  }
  databaseHost = parsedUrl.hostname.toLowerCase()
} catch {
  throw new Error("ยกเลิก seed: DATABASE_URL ต้องเป็น PostgreSQL URL ที่ถูกต้อง")
}

const unsafeReasons = [
  process.env.NODE_ENV === "production" ? "NODE_ENV เป็น production" : null,
  !localDatabaseHosts.has(databaseHost) ? "ฐานข้อมูลไม่ได้อยู่ที่ localhost หรือ 127.0.0.1" : null,
].filter((reason): reason is string => reason !== null)

if (unsafeReasons.length > 0) {
  if (process.env.ALLOW_SEED !== "yes") {
    throw new Error(
      `ยกเลิก seed: ${unsafeReasons.join(" และ ")}. หากตั้งใจใช้ฐานข้อมูลนี้จริง ให้ยืนยันด้วย ALLOW_SEED=yes`,
    )
  }

  console.warn("คำเตือน: ALLOW_SEED=yes ข้ามการตรวจปลายทาง และ seed จะล้างแล้วสร้างข้อมูลใหม่")
}
