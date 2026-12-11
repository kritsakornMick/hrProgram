import type { Metadata } from "next"
import { Sarabun } from "next/font/google"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SITE } from "@/lib/site"
import "./globals.css"

/**
 * ฟอนต์ทั้งระบบ (หน้าจอและเอกสาร A4) ใช้ Sarabun ตามที่ผู้ใช้ขอ "TH Sarabun PSK"
 * - Sarabun บน Google Fonts คือแบบตัวอักษรตระกูลเดียวกับ TH Sarabun PSK / TH Sarabun New (ฟอนต์มาตรฐานหนังสือราชการ)
 *   ปรับขนาดให้เท่าฟอนต์ทั่วไปแล้ว จึงไม่ต้องขยายขนาดตัวอักษรทั้งระบบเหมือนไฟล์ PSK ตัวเดิม
 * - โหลดผ่าน next/font/google แบบเดียวกับฟอนต์เดิม (ฝังไฟล์ตอน build ไม่ต้องติดตั้ง library เพิ่ม)
 * - หัวข้อ (class font-heading) ใช้ฟอนต์เดียวกัน ต่างกันที่ความหนา
 */
const fontSans = Sarabun({
  variable: "--font-sans",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
})

export const metadata: Metadata = {
  title: { default: SITE.systemName, template: `%s | ${SITE.systemName}` },
  description: `${SITE.systemNameEn} — ${SITE.companyName}`,
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${fontSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster richColors position="top-right" />
      </body>
    </html>
  )
}
