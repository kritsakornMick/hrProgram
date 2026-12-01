import "server-only"

/** ลิงก์หน้าพิมพ์สัญญาจ้าง (ใช้แบบ "สัญญาจ้างงาน" ของหน้า /documents ซึ่งดึงสัญญาล่าสุดของการสัมภาษณ์ล่าสุด) */
export function employmentContractPrintHref(applicantId: number) {
  return `/documents/print?applicantId=${applicantId}&doc=${encodeURIComponent("สัญญาจ้างงาน")}`
}
