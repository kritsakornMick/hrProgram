import { Loader2 } from "lucide-react"

/** แสดงระหว่างรอข้อมูลจาก server ตอนเปลี่ยนหน้า (header และเมนูซ้ายยังกดได้) */
export default function AppLoading() {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-24 text-muted-foreground">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span>กำลังโหลด…</span>
    </div>
  )
}
