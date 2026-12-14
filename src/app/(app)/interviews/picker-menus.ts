import type { MenuHref } from "@/lib/menu"

/** เมนูของฟอร์มที่มีช่องเลือกการสัมภาษณ์ (ส่งให้ searchInterviewOptions เพื่อเช็คสิทธิ์ตามฟอร์มนั้น) */
export type InterviewPickerMenu = Extract<
  MenuHref,
  "/employment-contracts" | "/background-checks" | "/interview-referrals" | "/assignment-letters" | "/guarantee-contracts"
>
