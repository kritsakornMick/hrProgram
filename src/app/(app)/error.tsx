"use client"

import { TriangleAlert } from "lucide-react"
import Link from "next/link"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

/**
 * หน้าที่แสดงเมื่อหน้าใดหน้าหนึ่งหลังล็อกอิน error (header และเมนูซ้ายยังอยู่)
 * รายละเอียด error ไม่แสดงให้ผู้ใช้เห็น (อาจมีข้อมูลส่วนบุคคล) ให้ดูใน log ของ server ด้วยรหัสอ้างอิง (digest)
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <TriangleAlert className="size-12 text-destructive" />
        <p className="text-lg font-semibold">เกิดข้อผิดพลาด ไม่สามารถแสดงหน้านี้ได้</p>
        <p className="max-w-md text-muted-foreground">
          ลองใหม่อีกครั้ง ถ้ายังไม่ได้ กรุณาแจ้งผู้ดูแลระบบ
          {digest && <span className="block pt-1 font-mono text-xs">รหัสอ้างอิง: {digest}</span>}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => retry()}>ลองใหม่</Button>
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            กลับหน้าหลัก
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
