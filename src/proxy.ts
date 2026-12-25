import { getSessionCookie } from "better-auth/cookies"
import { NextResponse, type NextRequest } from "next/server"

/**
 * ด่านแรก: ถ้าไม่มี cookie ล็อกอิน ส่งไปหน้า /login
 * (เช็คแค่ว่ามี cookie การตรวจสิทธิ์จริงทำใน requireUser / requireRole ฝั่ง server)
 */
export function proxy(request: NextRequest) {
  // Server Action ตรวจสิทธิ์หรือควบคุมการส่งแบบสาธารณะใน action ของตัวเอง
  // ปล่อย POST ผ่านเพื่อให้ action ตอบ error เป็นข้อความแทน redirect และทำข้อมูลในฟอร์มหาย
  if (request.method === "POST" && request.headers.has("next-action")) return NextResponse.next()
  if (request.nextUrl.pathname === "/apply" || request.nextUrl.pathname === "/apply/") return NextResponse.next()

  if (!getSessionCookie(request)) {
    const url = new URL("/login", request.url)
    if (request.nextUrl.pathname !== "/") url.searchParams.set("next", request.nextUrl.pathname)
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!api/auth|api/health/?$|api/internal/|login|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
}
