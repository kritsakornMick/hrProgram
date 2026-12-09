import type { NextConfig } from "next"

// ไฟล์แนบใบสมัครรวมสูงสุด 50 MiB เผื่อ multipart overhead และข้อมูลฟอร์มเพิ่ม 2 MiB
const applicationBodyLimit = "52mb"

const nextConfig: NextConfig = {
  // ระบบนี้ทุกหน้าต้องล็อกอิน (ข้อมูลเปลี่ยนตามผู้ใช้) จึงไม่เปิด cacheComponents
  // หน้าที่อ่าน cookie/session จะ render ตอนมี request ทุกครั้ง ซึ่งเข้าใจง่ายกว่าสำหรับทีม
  cacheComponents: false,
  output: "standalone",
  logging: {
    // ตอน npm run dev Next.js พิมพ์ค่าที่ส่งเข้า Server Action ทุกตัวลง terminal (รหัสผ่าน เลขบัตร ฯลฯ)
    // log ใน terminal มักถูกแคปจอหรือวางให้ AI ช่วยดู จึงปิดไว้
    serverFunctions: false,
  },
  experimental: {
    // Proxy ต้องส่ง body ได้ครบก่อนที่ Server Action จะตรวจขนาด
    proxyClientMaxBodySize: applicationBodyLimit,
    serverActions: {
      bodySizeLimit: applicationBodyLimit,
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
    // HSTS (บังคับให้เบราว์เซอร์เข้าผ่าน HTTPS เสมอ) เปิดเองเมื่อ deploy ผ่าน HTTPS แล้วเท่านั้น
    // - ค่านี้อ่านตอน `npm run build` ไม่ใช่ตอนเปิดเซิร์ฟเวอร์ ต้องตั้ง FORCE_HTTPS=true ในขั้น build
    //   (ทดสอบแล้ว ตั้งตอน `npm start` อย่างเดียวจะไม่มี HSTS)
    // - เบราว์เซอร์ไม่สนใจ HSTS ที่ส่งมาทาง HTTP แต่พอได้รับผ่าน HTTPS แล้วจะจำไว้ 1 ปี รวม subdomain
    //   ช่วงนั้นเข้าแบบ HTTP ไม่ได้เลย จึงเปิดเมื่อ HTTPS พร้อมถาวรแล้วเท่านั้น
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
