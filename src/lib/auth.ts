import "server-only"
import { betterAuth } from "better-auth"
import { createAuthMiddleware, isAPIError } from "better-auth/api"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { nextCookies } from "better-auth/next-js"
import { admin } from "better-auth/plugins/admin"
import { createAccessControl } from "better-auth/plugins/access"
import { defaultStatements } from "better-auth/plugins/admin/access"
import type { Prisma } from "@/generated/prisma/client"
import { recordAuthAudit } from "@/lib/auth-audit"
import { db } from "@/lib/db"

/*
 * สิทธิ์ของ Better Auth admin plugin (ใช้กับ /api/auth/admin/* และหน้า /settings/users)
 * - admin: จัดการผู้ใช้ได้ทุกอย่าง ยกเว้นสวมรอย (impersonate) เป็นผู้ใช้อื่น ซึ่งระบบนี้ไม่ต้องใช้
 *   และทำให้ประวัติ audit สับสนว่าใครทำจริง
 * - hr / viewer: ไม่มีสิทธิ์จัดการผู้ใช้ (สิทธิ์ในระบบ HR ดูที่ src/lib/permissions.ts)
 */
const ac = createAccessControl({ ...defaultStatements } as const)

const adminRole = ac.newRole({
  user: ["create", "list", "set-role", "ban", "delete", "set-password", "set-email", "set-phone", "get", "update"],
  session: ["list", "revoke", "delete"],
})

const noAdminRole = ac.newRole({ user: [], session: [] })

/**
 * จำกัดการกดเข้าสู่ระบบด้วยอีเมลต่อ IP (นับทุกครั้ง รวมครั้งที่รหัสผ่านถูก)
 * HR หลายคนในออฟฟิศเดียวกันมักออกเน็ตผ่าน IP เดียว จึงตั้งให้รองรับการล็อกอินช่วงเช้าพร้อมกันได้
 * ยังจำกัดการเดารหัสผ่านไว้ที่ราว 5,760 ครั้งต่อวันต่อ IP (ค่าเริ่มต้นของ Better Auth ราว 25,000)
 */
export const SIGN_IN_RATE_LIMIT = { window: 5 * 60, max: 20 }

/**
 * ตั้งค่าระบบล็อกอิน (Better Auth)
 * - ล็อกอินด้วยอีเมล + รหัสผ่านเท่านั้น
 * - ปิดการสมัครเอง: ผู้ดูแลระบบเป็นคนสร้างบัญชีให้ (หน้า /settings/users หรือ scripts/create-admin.ts)
 */
export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  // Production เปิดให้เข้าผ่าน Caddy ซึ่งตั้ง X-Forwarded-For จาก IP ของผู้เชื่อมต่อ
  advanced: { ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } },
  rateLimit: {
    enabled: true,
    // ตัวนับอยู่ในหน่วยความจำของแต่ละโปรเซส และเริ่มใหม่เมื่อรีสตาร์ต
    storage: "memory",
    customRules: { "/sign-in/email": SIGN_IN_RATE_LIMIT },
  },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return
      if (isAPIError(ctx.context.returned)) {
        await recordAuthAudit({ action: "login_failed", email: ctx.body?.email })
      } else if (ctx.context.newSession) {
        await recordAuthAudit({ action: "login", userId: ctx.context.newSession.user.id })
      }
    }),
  },
  databaseHooks: {
    session: {
      delete: {
        after: async (session, ctx) => {
          if (ctx?.path === "/sign-out") {
            await recordAuthAudit({ action: "logout", userId: session.userId })
          }
        },
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 12, // 12 ชั่วโมง
  },
  plugins: [
    admin({
      ac,
      roles: { admin: adminRole, hr: noAdminRole, viewer: noAdminRole },
      defaultRole: "viewer",
      adminRoles: ["admin"],
    }),
    nextCookies(),
  ],
})

/** ให้คำสั่งของ admin plugin และ audit ใช้ transaction เดียวกัน */
export function authForUserTransaction(tx: Prisma.TransactionClient) {
  return betterAuth({ ...auth.options, database: prismaAdapter(tx, { provider: "postgresql" }) })
}
