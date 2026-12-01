import { FileQuestion } from "lucide-react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

/** หน้าเมื่อหาข้อมูลไม่พบ (notFound()) ในหน้าหลังล็อกอิน เช่น เปิดรหัสที่ถูกลบไปแล้ว */
export default function AppNotFound() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <FileQuestion className="size-12 text-brand-orange" />
        <p className="text-lg font-semibold">ไม่พบข้อมูลหรือหน้าที่ต้องการ</p>
        <p className="text-muted-foreground">ข้อมูลอาจถูกลบไปแล้ว หรือลิงก์ไม่ถูกต้อง</p>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          กลับหน้าหลัก
        </Link>
      </CardContent>
    </Card>
  )
}
