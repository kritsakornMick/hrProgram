import { ADMIN_ROLES, HR_ROLES } from "@/lib/permissions"

/** เฉพาะผู้ดูแลระบบที่จัดการหนังสือมอบอำนาจและตรวจประวัติได้ */
export const BACKGROUND_CHECK_EDITORS = ADMIN_ROLES

/** ผู้ดูแลระบบและ HR ที่มีสิทธิ์เมนูเดิมยังพิมพ์เอกสารเก่าได้ */
export const BACKGROUND_CHECK_PRINTERS = HR_ROLES
