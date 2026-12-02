import type { Metadata } from "next"
import Image from "next/image"
import { SITE } from "@/lib/site"
import { ApplyForm } from "./apply-form"

export const metadata: Metadata = {
  title: "สมัครงาน",
  // หน้าสาธารณะแต่ไม่ต้องการให้ search engine เก็บไว้ (แจกผ่าน QR/ลิงก์เท่านั้น)
  robots: { index: false, follow: false },
}

/**
 * หน้าสมัครงานออนไลน์ (ไม่ต้องล็อกอิน) ผู้สมัครกรอกเองผ่าน QR/ลิงก์
 * ใบสมัครที่ส่งเข้ามาเป็นร่างรอ HR ตรวจ (ดู actions.ts)
 */
export default function ApplyPage() {
  return (
    <div className="min-h-svh bg-background px-3 py-4 sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-4xl rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <header className="mb-5 flex flex-col items-center gap-2 text-center">
          <Image src="/logo-speedy.png" alt={SITE.companyName} width={160} height={48} priority className="h-10 w-auto" />
          <h1 className="font-heading text-2xl font-semibold">ใบสมัครงาน</h1>
          <p className="text-sm text-muted-foreground">JOB APPLICATION FORM · {SITE.companyName}</p>
          <p className="text-sm text-muted-foreground">กรอกข้อมูลเท่าที่มี เพื่อใช้ในการพิจารณาของฝ่ายทรัพยากรบุคคล</p>
        </header>
        <ApplyForm />
      </div>
    </div>
  )
}
