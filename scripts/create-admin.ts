/**
 * สร้างบัญชีผู้ดูแลระบบ (admin) คนแรกบน server จริง — seed ห้ามรันบน server (prisma/seed-safety.ts)
 * หลังจากนั้นให้เพิ่มผู้ใช้คนอื่นที่หน้า "ผู้ใช้งานระบบ" (/settings/users)
 *
 * รัน (บน server ดู docs/deploy.md):  npx tsx scripts/create-admin.ts <อีเมล> "<ชื่อ-สกุล>"
 * โปรแกรมจะถามรหัสผ่าน 2 ครั้ง (ไม่แสดงบนจอ และไม่เก็บใน history ของ shell)
 */
import "dotenv/config"
import { randomBytes } from "node:crypto"
import { PrismaPg } from "@prisma/adapter-pg"
import { hashPassword } from "better-auth/crypto"
import { PrismaClient } from "../src/generated/prisma/client"

const MIN_PASSWORD_LENGTH = 8

/** อ่านรหัสผ่านจาก terminal โดยไม่แสดงตัวอักษร */
function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin
    if (!stdin.isTTY) return reject(new Error("ต้องรันใน terminal (ใช้ docker compose run ... ไม่ใช่ส่งรหัสผ่านทาง pipe)"))
    process.stdout.write(prompt)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding("utf8")
    let value = ""
    const onData = (char: string) => {
      if (char === "\r" || char === "\n" || char === "\u0004") {
        stdin.setRawMode(false)
        stdin.pause()
        stdin.off("data", onData)
        process.stdout.write("\n")
        resolve(value)
      } else if (char === "\u0003") {
        process.stdout.write("\n")
        process.exit(130)
      } else if (char === "\u007f" || char === "\b") {
        value = value.slice(0, -1)
      } else {
        value += char
      }
    }
    stdin.on("data", onData)
  })
}

async function main() {
  const [emailArg, ...nameParts] = process.argv.slice(2)
  const email = emailArg?.trim().toLowerCase()
  const name = nameParts.join(" ").trim()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
    console.error('วิธีใช้: npx tsx scripts/create-admin.ts <อีเมล> "<ชื่อ-สกุล>"')
    process.exit(1)
  }

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
  try {
    if (await db.user.findUnique({ where: { email } })) {
      console.error(`มีผู้ใช้อีเมล ${email} อยู่แล้ว (ตั้งรหัสผ่านใหม่ได้ที่หน้า /settings/users)`)
      process.exit(1)
    }

    const password = await readHidden(`รหัสผ่าน (อย่างน้อย ${MIN_PASSWORD_LENGTH} ตัว): `)
    if (password.length < MIN_PASSWORD_LENGTH || password.length > 128) {
      console.error(`รหัสผ่านต้องยาว ${MIN_PASSWORD_LENGTH}-128 ตัวอักษร`)
      process.exit(1)
    }
    if ((await readHidden("พิมพ์รหัสผ่านอีกครั้ง: ")) !== password) {
      console.error("รหัสผ่านสองครั้งไม่ตรงกัน")
      process.exit(1)
    }

    const id = randomBytes(18).toString("base64url")
    await db.user.create({
      data: {
        id,
        email,
        name,
        role: "admin",
        emailVerified: true,
        accounts: {
          create: {
            id: randomBytes(18).toString("base64url"),
            accountId: id,
            providerId: "credential",
            password: await hashPassword(password),
          },
        },
      },
    })
    console.log(`สร้างผู้ดูแลระบบ ${email} เรียบร้อย เข้าสู่ระบบแล้วเพิ่มผู้ใช้คนอื่นที่หน้า "ผู้ใช้งานระบบ"`)
  } finally {
    await db.$disconnect()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
