/** รหัสที่แสดงบนหน้าจอ หน่วยงานจากระบบการตลาดใช้เลขเดียวกับในระบบการตลาด จะได้คุยกันด้วยรหัสเดียว */
export function customerCode({ id, marketingId }: { id: number; marketingId: number | null }) {
  return `CUST${String(marketingId ?? id).padStart(3, "0")}`
}
