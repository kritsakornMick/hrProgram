import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { BrandLogo } from "@/components/layout/brand-logo"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getCurrentUser } from "@/lib/session"
import { SITE } from "@/lib/site"
import { LoginForm } from "./login-form"

export const metadata: Metadata = { title: "เข้าสู่ระบบ" }

/**
 * หน้าที่จะไปต่อหลังล็อกอิน (?next=) ต้องเป็นหน้าในเว็บนี้เท่านั้น กันลิงก์หลอกพาไปเว็บอื่น (open redirect)
 * ต้องให้ URL parser ของมาตรฐานเดียวกับเบราว์เซอร์ตรวจ ไม่ใช่เช็คตัวอักษรเอง เพราะเบราว์เซอร์ตัดแท็บ/ขึ้นบรรทัดทิ้ง
 * และแปลง \ เป็น / เช่น "/%09/evil.com" จะกลายเป็น "//evil.com"
 * ต้องเช็คผลลัพธ์ซ้ำด้วย เพราะ "/..//evil.com" ผ่าน origin แต่ได้ path "//evil.com" ซึ่งเบราว์เซอร์ตีความเป็นเว็บอื่น
 */
function safeNextPath(next: string | string[] | undefined) {
  if (typeof next !== "string" || !next.startsWith("/")) return "/"
  const base = "http://localhost"
  const url = new URL(next, base)
  const path = `${url.pathname}${url.search}${url.hash}`
  return url.origin === base && !path.startsWith("//") ? path : "/"
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/")
  const { next } = await searchParams
  const nextPath = safeNextPath(next)

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-tint-green via-background to-tint-orange p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <BrandLogo className="mx-auto h-16" />
          <CardTitle className="mt-2 text-lg">{SITE.systemName}</CardTitle>
          <CardDescription>{SITE.companyName}</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm nextPath={nextPath} />
        </CardContent>
      </Card>
    </main>
  )
}
