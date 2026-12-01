export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getUploadRoot } = await import("./lib/storage")
    getUploadRoot() // throw ทันทีตอนเริ่มระบบ ถ้าตั้ง UPLOAD_DIR ผิดใน production
  }
}