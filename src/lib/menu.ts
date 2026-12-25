import type { LucideIcon } from "lucide-react"
import { type AccessSubject, canUseMenu, HR_ROLES, hasRole, type Role } from "@/lib/permissions"
import {
  BarChart3,
  Building2,
  ClipboardList,
  Database,
  FileBadge,
  FileCheck2,
  FileSignature,
  FileText,
  Files,
  FolderOpen,
  Handshake,
  History,
  IdCard,
  KeyRound,
  Landmark,
  Send,
  Settings,
  ShieldCheck,
  UserRoundSearch,
  Users,
  UsersRound,
} from "lucide-react"

/**
 * แผนผังเมนูของระบบ (sitemap) — แหล่งเดียวที่ใช้สร้าง
 * เมนูซ้าย, กล่องเมนูบนหน้าหลัก และหน้า "กำลังพัฒนา"
 *
 * screen = เลขหน้าจอในเอกสารแผนงาน, owner = ผู้รับผิดชอบ
 * ถ้าจะเพิ่มเมนู ให้ขอ Tech Lead ก่อน
 */

/**
 * href ของทุกเมนู ใช้เป็นรหัสสิทธิ์ของฝ่าย/แผนกด้วย (ตาราง department_permission.menu)
 * - เพิ่มเมนูใหม่ต้องเพิ่มที่นี่ก่อน ไม่งั้น type ของ MENU ด้านล่างจะ error
 * - ห้ามเปลี่ยน href ของเมนูเดิม เพราะสิทธิ์ที่ admin ตั้งไว้ผูกกับค่านี้
 */
export const MENU_HREFS = [
  "/companies",
  "/customers",
  "/staff",
  "/applicants",
  "/document-checks",
  "/interviews",
  "/employment-contracts",
  "/background-checks",
  "/interview-referrals",
  "/assignment-letters",
  "/guarantee-contracts",
  "/documents",
  "/reports/applicants",
  "/reports/insured",
  "/settings/users",
  "/settings/departments",
  "/settings/audit-log",
] as const

export type MenuHref = (typeof MENU_HREFS)[number]

/** เมนูที่ใช้สิทธิ์ของเมนูอื่น ไม่มีสิทธิ์ของตัวเอง จึงไม่ขึ้นในหน้าตั้งค่าฝ่าย */
export type SharedMenuHref = "/customers/tor"

export type MenuItem = {
  title: string
  icon: LucideIcon
  screen: string
  owner: "Tech Lead" | "น้อง A" | "น้อง B"
  /** หน้านี้ทำเสร็จแล้วหรือยัง (false = แสดงหน้า "กำลังพัฒนา") */
  ready: boolean
  /**
   * true = ไม่แสดงในเมนูซ้ายและหน้าหลัก (เปิดทาง URL ได้ตามสิทธิ์)
   * แต่ยังอยู่ในหน้าตั้งค่าฝ่าย เพื่อให้ admin กำหนดสิทธิ์รายฝ่ายได้
   */
  hidden?: boolean
  /** แสดงเฉพาะ role เหล่านี้ (ไม่ระบุ = ทุก role) ให้ตรงกับ requirePageRole ของหน้านั้น */
  roles?: readonly Role[]
} & ({ href: MenuHref; accessOf?: undefined } | { href: SharedMenuHref; accessOf: MenuHref })

export type MenuGroup = {
  key: "master" | "records" | "documents" | "reports" | "settings"
  title: string
  subtitle: string
  icon: LucideIcon
  /** สีหัวกล่องบนหน้าหลัก */
  tone: "orange" | "green"
  items: MenuItem[]
}

export const MENU: MenuGroup[] = [
  {
    key: "master",
    title: "ฐานข้อมูล",
    subtitle: "Master Data",
    icon: Database,
    tone: "orange",
    items: [
      { title: "บริษัท/องค์กร", href: "/companies", icon: Building2, screen: "#1", owner: "Tech Lead", ready: true },
      { title: "หน่วยงานลูกค้า", href: "/customers", icon: Landmark, screen: "#2", owner: "น้อง A", ready: true },
      { title: "ไฟล์ TOR", href: "/customers/tor", accessOf: "/customers", roles: HR_ROLES, icon: Files, screen: "#2", owner: "Tech Lead", ready: true },
      { title: "พนักงานบริษัท", href: "/staff", icon: UsersRound, screen: "#3", owner: "น้อง A", ready: true },
    ],
  },
  {
    key: "records",
    title: "บันทึกข้อมูล",
    subtitle: "HR Transactions",
    icon: ClipboardList,
    tone: "green",
    items: [
      { title: "ใบสมัครงาน", href: "/applicants", icon: FileText, screen: "#4–#5", owner: "น้อง A", ready: true },
      { title: "ตรวจเอกสารสมัครงาน", href: "/document-checks", icon: FileCheck2, screen: "#6", owner: "น้อง A", ready: true },
      { title: "สัมภาษณ์งาน", href: "/interviews", icon: Handshake, screen: "#7", owner: "น้อง A", ready: true },
      { title: "สัญญาจ้างงาน", href: "/employment-contracts", icon: FileBadge, screen: "#8", owner: "Tech Lead", ready: true },
      // ซ่อนจากเมนูตาม feedback (admin จัดการ, HR ดูและพิมพ์ฉบับเดิม) แต่ยังตั้งสิทธิ์รายฝ่ายได้
      { title: "มอบอำนาจและตรวจประวัติ", href: "/background-checks", icon: IdCard, screen: "#11", owner: "น้อง B", ready: true, hidden: true },
      { title: "หนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบ", href: "/interview-referrals", icon: Send, screen: "#9", owner: "น้อง B", ready: true },
      { title: "หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน", href: "/assignment-letters", icon: FileSignature, screen: "#10", owner: "น้อง B", ready: true },
      { title: "สัญญาค้ำประกันบุคคลเข้าทำงาน", href: "/guarantee-contracts", icon: ShieldCheck, screen: "#12", owner: "น้อง B", ready: true },
    ],
  },
  {
    key: "documents",
    title: "เอกสารแนบท้ายใบสมัคร",
    subtitle: "Documents",
    icon: FolderOpen,
    tone: "orange",
    items: [
      { title: "พิมพ์เอกสาร (12 แบบ)", href: "/documents", icon: FolderOpen, screen: "#13", owner: "น้อง B", ready: true },
    ],
  },
  {
    key: "reports",
    title: "รายงาน",
    subtitle: "Reports",
    icon: BarChart3,
    tone: "green",
    items: [
      { title: "รายงานผู้สมัครทั้งหมด", href: "/reports/applicants", icon: Users, screen: "#14", owner: "น้อง B", ready: true },
      { title: "ทะเบียนประวัติคนรับงาน", href: "/reports/insured", icon: UserRoundSearch, screen: "#14", owner: "น้อง B", ready: true },
    ],
  },
  {
    key: "settings",
    title: "ตั้งค่าระบบ",
    subtitle: "Settings",
    icon: Settings,
    tone: "green",
    items: [
      { title: "ผู้ใช้งานระบบ", href: "/settings/users", icon: Users, screen: "#0", owner: "Tech Lead", ready: true },
      { title: "ฝ่ายและสิทธิ์การใช้งาน", href: "/settings/departments", icon: KeyRound, screen: "#0", owner: "Tech Lead", ready: true },
      { title: "ประวัติการใช้งาน", href: "/settings/audit-log", icon: History, screen: "#0", owner: "Tech Lead", ready: true },
    ],
  },
]

/**
 * เอกสารแนบท้ายใบสมัครงาน 7 แบบ: ชื่อและลำดับตามปุ่มในเมนู "เอกสารแนบท้ายใบสมัครงาน" ของ Access
 * (ชื่อใช้เป็นค่า ?doc= ใน URL ด้วย ถ้าเปลี่ยนชื่อ ลิงก์เก่าจะกลับไปเปิดเอกสารแบบแรก)
 */
export const APPLICATION_ATTACHMENT_TYPES = [
  "ใบสมัครงาน",
  "เอกสารแนบใบสมัคร",
  "หนังสือยินยอมในการเก็บรวบรวมใช้ และ เปิดเผยข้อมูลส่วนบุคคลของผู้สมัครงาน",
  "สัญญาจ้างงาน",
  "หนังสือรับเข้าทดลองงาน",
  "บันทึกข้อตกลงว่าด้วยการรักษาข้อมูลเป็นความลับ",
  "หนังสือให้ความยินยอม",
] as const

/** เอกสารอื่นที่พิมพ์จากหน้าเดียวกันได้ (ใน Access อยู่คนละหน้า และมีตารางข้อมูลของตัวเอง ยกเว้นรายชื่อผู้ประกันตน) */
export const OTHER_DOCUMENT_TYPES = [
  "หนังสือส่งตัวเพื่อสัมภาษณ์และทดสอบ",
  "หนังสือส่งตัวเพื่อเข้าปฏิบัติงาน",
  "สัญญาค้ำประกันบุคคลเข้าทำงาน",
  "รายชื่อผู้ประกันตน",
] as const

/** เอกสาร 12 แบบทั้งหมดในหน้า /documents (#13) */
export const DOCUMENT_TYPES = [...APPLICATION_ATTACHMENT_TYPES, ...OTHER_DOCUMENT_TYPES] as const

/** เมนูที่กำหนดสิทธิ์รายฝ่ายได้ (ไม่รวมกลุ่ม "ตั้งค่าระบบ" ซึ่งเป็นของผู้ดูแลระบบเท่านั้น และเมนูที่ใช้สิทธิ์ของเมนูอื่น แต่รวมเมนูที่ซ่อน) */
export const DEPARTMENT_MENU_GROUPS = MENU.filter((group) => group.key !== "settings").map((group) => ({
  ...group,
  items: group.items.filter((item) => item.accessOf === undefined),
}))

/**
 * href ของเมนูที่ผู้ใช้คนนี้เห็น (ใช้กรองเมนูซ้ายและกล่องเมนูบนหน้าหลัก)
 * - กลุ่ม "ตั้งค่าระบบ" เห็นเฉพาะผู้ดูแลระบบ
 * - เมนูอื่นซ่อนถ้าฝ่ายของผู้ใช้ไม่ได้ให้สิทธิ์ (ซ่อนอย่างเดียว ทุกหน้าและ Server Action เช็คสิทธิ์เองอีกชั้น)
 * - เมนูที่ตั้ง hidden ไม่แสดงกับทุกคน
 */
export function visibleMenuHrefs(subject: AccessSubject): MenuItem["href"][] {
  return MENU.flatMap((group) =>
    group.key === "settings" && subject.role !== "admin"
      ? []
      : group.items
          .filter(
            (item) =>
              !item.hidden &&
              (!item.roles || hasRole(subject.role, item.roles)) &&
              canUseMenu(subject, item.accessOf ?? item.href),
          )
          .map((item) => item.href),
  )
}

/** กรองกลุ่มเมนูให้เหลือเฉพาะเมนูที่เห็น (กลุ่มที่ไม่เหลือเมนูถูกตัดออก) */
export function filterMenuGroups(groups: readonly MenuGroup[], visible: readonly MenuItem["href"][]): MenuGroup[] {
  const allowed = new Set<string>(visible)
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => allowed.has(item.href)) }))
    .filter((group) => group.items.length > 0)
}

export function findMenuItem(href: string) {
  for (const group of MENU) {
    const item = group.items.find((i) => i.href === href)
    if (item) return { group, item }
  }
  return null
}