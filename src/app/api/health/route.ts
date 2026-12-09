import { db } from "@/lib/db"

const headers = { "Cache-Control": "no-store" }

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`
    return new Response("ok", { status: 200, headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
