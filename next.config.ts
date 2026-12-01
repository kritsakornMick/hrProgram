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
  async headers() {
    // HSTS ใส่เฉพาะเมื่อ deploy ผ่าน HTTPS แล้ว (ตั้ง FORCE_HTTPS=true ตอน build)
    // ถ้าเปิดทั้งที่ยังไม่มี HTTPS เบราว์เซอร์จะเข้าเว็บไม่ได้
    const isHttps =
      process.env.NODE_ENV === "production" &&
      process.env.FORCE_HTTPS === "true"

    // กัน clickjacking (ห้ามเว็บอื่นฝังระบบนี้ใน iframe) และตั้งค่าความปลอดภัยระดับทั้งเว็บ
    const securityHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      ...(isHttps
        ? [
            {
              key: "Strict-Transport-Security",
              value: "max-age=31536000; includeSubDomains",
            },
          ]
        : []),
    ]

    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ]
  },
}

export default nextConfig