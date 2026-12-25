import type { AuditAction } from "@/lib/audit"

/** ชื่อการกระทำที่แสดงบนหน้าจอ (ค่าในตาราง audit_log.action) */
export const ACTION_LABELS: Record<AuditAction, string> = {
  login: "เข้าสู่ระบบ",
  login_failed: "เข้าสู่ระบบไม่สำเร็จ",
  logout: "ออกจากระบบ",
  create: "เพิ่ม",
  update: "แก้ไข",
  delete: "ลบ",
  view: "เปิดดู",
  export: "พิมพ์ / ส่งออก",
  limit_reached: "ถึงเพดานรายวัน",
}

/**
 * ชื่อข้อมูลที่แสดงบนหน้าจอ (ค่าในตาราง audit_log.entity ที่ส่งให้ audit() / auditView())
 * เพิ่มโมดูลใหม่ที่บันทึก audit ให้เพิ่มชื่อที่นี่ด้วย ไม่อย่างนั้นจะแสดงเป็นชื่อภาษาอังกฤษ
 */
export const ENTITY_LABELS: Record<string, string> = {
  applicant: "ใบสมัครงาน / ข้อมูลผู้สมัคร",
  document_check: "ตรวจเอกสารสมัครงาน",
  document_attachment: "ไฟล์แนบของผู้สมัคร",
  interview: "สัมภาษณ์งาน",
  employment_contract: "สัญญาจ้างงาน",
  background_check: "มอบอำนาจและตรวจประวัติ",
  interview_referral: "หนังสือส่งตัวเข้าสัมภาษณ์",
  assignment_letter: "หนังสือส่งตัวเข้าปฏิบัติงาน",
  guarantee_contract: "สัญญาค้ำประกัน",
  company: "บริษัท/องค์กร",
  customer: "หน่วยงานลูกค้า",
  customer_vehicle_accident: "อุบัติเหตุของรถเช่า",
  customer_vehicle_file: "ไฟล์ของรถเช่า (สำเนาทะเบียน/รูปอุบัติเหตุ)",
  customer_tor_file: "ไฟล์ TOR ของหน่วยงานลูกค้า",
  staff: "พนักงานบริษัท",
  user: "ผู้ใช้งานระบบ",
  department: "ฝ่ายและสิทธิ์การใช้งาน",
  applicant_report: "รายงานผู้สมัคร",
  insured_report: "ทะเบียนประวัติคนรับงาน",
  public_application: "หน้าสมัครงานออนไลน์ (/apply)",
}

/** ลิงก์ไปดูข้อมูลที่ถูกกระทำ (ข้อมูลที่ถูกลบไปแล้วจะเปิดได้เป็นหน้า "ไม่พบข้อมูล") */
const ENTITY_PATHS: Record<string, (id: string) => string> = {
  applicant: (id) => `/applicants/${id}/edit`,
  document_check: (id) => `/document-checks/${id}/edit`,
  interview: (id) => `/interviews/${id}/edit`,
  employment_contract: (id) => `/employment-contracts/${id}/edit`,
  background_check: (id) => `/background-checks/${id}/edit`,
  interview_referral: (id) => `/interview-referrals/${id}/edit`,
  assignment_letter: (id) => `/assignment-letters/${id}/edit`,
  guarantee_contract: (id) => `/guarantee-contracts/${id}/edit`,
  company: (id) => `/companies/${id}/edit`,
  customer: (id) => `/customers/${id}/edit`,
  staff: (id) => `/staff/${id}/edit`,
  user: (id) => `/settings/users/${id}/edit`,
  department: (id) => `/settings/departments/${id}/edit`,
}

export function entityHref(entity: string, entityId: string | null): string | null {
  if (!entityId || !/^[\w-]{1,64}$/.test(entityId)) return null
  return ENTITY_PATHS[entity]?.(entityId) ?? null
}

/** รายละเอียดเพิ่มเติม (JSON) เป็นข้อความสั้น เช่น "role: viewer · previousRole: hr" */
export function formatDetail(detail: unknown): string {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return ""
  return Object.entries(detail as Record<string, unknown>)
    .map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : String(value)}`)
    .join(" · ")
}
