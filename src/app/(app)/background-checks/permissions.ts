import { ADMIN_ROLES, HR_ROLES } from "@/lib/permissions"

/** เฉพาะผู้ดูแลระบบจัดการหนังสือมอบอำนาจและตรวจประวัติได้ */
export const BACKGROUND_CHECK_EDITORS = ADMIN_ROLES

/** ผู้ดูแลระบบและ HR พิมพ์หนังสือมอบอำนาจและตรวจประวัติได้ */
export const BACKGROUND_CHECK_PRINTERS = HR_ROLES
