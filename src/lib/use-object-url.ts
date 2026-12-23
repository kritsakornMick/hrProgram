import { useMemo, useSyncExternalStore } from "react"

const EMPTY_STORE = { subscribe: () => () => {}, getSnapshot: () => null }

function createObjectUrlStore(file: File) {
  let url: string | null = null
  return {
    subscribe(notify: () => void) {
      url = URL.createObjectURL(file)
      notify()
      return () => {
        if (url) URL.revokeObjectURL(url)
        url = null
      }
    },
    getSnapshot: () => url,
  }
}

/**
 * URL ชั่วคราวสำหรับแสดงตัวอย่างไฟล์ที่เลือก (ยังไม่บันทึก)
 * สร้างใหม่ทุกครั้งที่ component เปิดขึ้นมา และคืนหน่วยความจำเมื่อปิด ปิดแล้วเปิดกล่องใหม่รูปจึงไม่เสีย
 */
export function useObjectUrl(file: File | null): string | null {
  const store = useMemo(() => (file ? createObjectUrlStore(file) : EMPTY_STORE), [file])
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => null)
}
