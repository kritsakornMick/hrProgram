import type { ActionResult } from "@/lib/action-result"

export const UNEXPECTED_ERROR_MESSAGE =
  "ทำรายการไม่สำเร็จ ระบบขัดข้องหรือการเชื่อมต่อมีปัญหา ข้อมูลที่กรอกยังอยู่ กรุณาลองใหม่อีกครั้ง"

/**
 * เรียก Server Action จากฝั่ง browser ผ่านตัวนี้ทุกครั้ง
 * error ที่ไม่คาดคิด (เน็ตหลุด, server รีสตาร์ท, ฐานข้อมูลล่ม) จะกลายเป็น { ok: false, error }
 * ฟอร์มจึงแสดงข้อความแจ้งผู้ใช้ ไม่พังทั้งหน้า และข้อมูลที่กรอกไว้ไม่หาย
 *
 * ตัวอย่าง:
 *   const result = await runAction(() => (id ? updateCompany(id, values) : createCompany(values)))
 */
export async function runAction<T>(
  call: () => Promise<ActionResult<T>>,
  unexpectedErrorMessage = UNEXPECTED_ERROR_MESSAGE,
): Promise<ActionResult<T>> {
  try {
    return await call()
  } catch (error) {
    // รายละเอียดอยู่ใน log ของ server (ฝั่ง browser ได้แค่ข้อความทั่วไป) แสดงใน console ไว้ช่วยตอนพัฒนา
    console.error(error)
    return { ok: false, error: unexpectedErrorMessage }
  }
}
