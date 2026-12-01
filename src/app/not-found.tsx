import type { Metadata } from "next"
import Link from "next/link"
import { BrandLogo } from "@/components/layout/brand-logo"
import { buttonVariants } from "@/components/ui/button"

export const metadata: Metadata = { title: "ไม่พบหน้า" }

/** URL ที่ไม่มีอยู่ในระบบ (นอกกรอบหน้าหลังล็อกอิน) */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-4 text-center">
      <BrandLogo className="h-14" />
      <p className="text-lg font-semibold">ไม่พบหน้าที่ต้องการ</p>
      <p className="text-muted-foreground">ลิงก์อาจไม่ถูกต้อง หรือหน้านี้ถูกย้ายไปแล้ว</p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        กลับหน้าหลัก
      </Link>
    </main>
  )
}
