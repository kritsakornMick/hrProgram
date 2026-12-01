"use client"

/**
 * หน้า error สุดท้ายเมื่อ layout หลักพังเอง (ไม่มี CSS ของเว็บโหลดมาด้วย จึงจัดหน้าแบบ inline style)
 * ข้อความต้องไม่มีรายละเอียด error เพราะอาจมีข้อมูลส่วนบุคคล
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null

  return (
    <html lang="th">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <title>เกิดข้อผิดพลาด</title>
        <div style={{ textAlign: "center", padding: 16 }}>
          <p style={{ fontSize: 18, fontWeight: 600 }}>ระบบเกิดข้อผิดพลาด</p>
          <p style={{ opacity: 0.75 }}>ลองใหม่อีกครั้ง ถ้ายังไม่ได้ กรุณาแจ้งผู้ดูแลระบบ</p>
          {digest && <p style={{ fontFamily: "monospace", fontSize: 12, opacity: 0.75 }}>รหัสอ้างอิง: {digest}</p>}
          <button type="button" onClick={() => retry()} style={{ padding: "8px 16px", cursor: "pointer" }}>
            ลองใหม่
          </button>
        </div>
      </body>
    </html>
  )
}
