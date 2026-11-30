import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // ระบบนี้ทุกหน้าต้องล็อกอิน (ข้อมูลเปลี่ยนตามผู้ใช้) จึงไม่เปิด cacheComponents
  // หน้าที่อ่าน cookie/session จะ render ตอนมี request ทุกครั้ง ซึ่งเข้าใจง่ายกว่าสำหรับทีม
  cacheComponents: false,
  output: "standalone",
  experimental: {
    serverActions: {
      // ค่าเริ่มต้น 1 MB ไม่พอสำหรับรูปจากมือถือ: รูปพนักงาน + ลายเซ็น รูปละไม่เกิน 5 MB (ดู src/lib/upload-rules.ts)
      bodySizeLimit: "11mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

export default nextConfig
