import { getSessionCookie } from "better-auth/cookies"
import { NextResponse, type NextRequest } from "next/server"

/**
 * ด่านแรก: ถ้าไม่มี cookie ล็อกอิน ส่งไปหน้า /login
 * (เช็คแค่ว่ามี cookie การตรวจสิทธิ์จริงทำใน requireUser / requireRole ฝั่ง server)
 */
export function proxy(request: NextRequest) {
  // Server Action (POST ที่มี header next-action) ปล่อยผ่านเสมอ ให้ requireRole ใน action ตอบ error เป็นข้อความ
  // ถ้า redirect ไป /login ฟอร์มจะพังเป็น "An unexpected response was received from the server" และข้อมูลที่กรอกหาย
  // ปลอดภัยเพราะ Server Action ทุกตัวต้องเรียก requireRole เป็นขั้นแรกอยู่แล้ว (ดู AGENTS.md)
  if (request.method === "POST" && request.headers.has("next-action")) return NextResponse.next()

  if (!getSessionCookie(request)) {
    const url = new URL("/login", request.url)
    if (request.nextUrl.pathname !== "/") url.searchParams.set("next", request.nextUrl.pathname)
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!api/auth|login|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
}
