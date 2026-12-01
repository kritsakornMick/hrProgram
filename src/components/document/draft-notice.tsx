import { AlertTriangle } from "lucide-react"

/**
 * แถบเตือน "ร่าง" สำหรับเอกสารที่ข้อความยังไม่ได้รับการยืนยันจาก HR (ดู TODO(HR) ในไฟล์เอกสาร)
 * - วางไว้นอก <A4Sheet> เพราะตัวหนังสือในกระดาษย่อตามความกว้างจอ (บนมือถือเหลือไม่ถึง 5px)
 *   และไม่ให้ดูเหมือนเป็นเนื้อหาของเอกสาร
 * - ไม่แสดงในหน้าพิมพ์ (ส่ง isPrint) และซ่อนเสมอตอนสั่งพิมพ์ (print:hidden)
 * - เมื่อ HR ยืนยันข้อความของเอกสารใดแล้ว ให้ลบ <DraftNotice> ของเอกสารนั้นออก
 */
export function DraftNotice({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-lg border border-brand-orange/40 bg-tint-orange p-3 text-sm print:hidden"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-brand-orange-dark" aria-hidden />
      <p>
        <strong className="text-brand-orange-dark">ร่าง (รอยืนยันจาก HR):</strong> {children}
      </p>
    </div>
  )
}
