import path from "node:path"
import { defineConfig } from "vitest/config"

/*
 * Unit test ของฟังก์ชันล้วนใน src/lib (ไม่ต่อฐานข้อมูล ไม่เปิดเว็บ)
 * รัน: npm test   ไฟล์ test อยู่ข้างไฟล์ที่ทดสอบ ชื่อ *.test.ts
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // server-only ห้าม import นอก React Server Component (throw) ใน test ให้เป็นไฟล์ว่าง
      "server-only": path.resolve(import.meta.dirname, "src/test/server-only-stub.ts"),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
})
