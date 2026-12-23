"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

/** ส่วนของ Navigation API ที่ใช้ (TypeScript ยังไม่มี type ให้) browser ที่ไม่รองรับจะเตือนเฉพาะลิงก์และการปิดแท็บ */
type TraverseEvent = Event & { navigationType: string; destination: { key: string } }
type NavigationApi = EventTarget & { traverseTo: (key: string) => void }

function getNavigationApi() {
  return (window as Window & { navigation?: NavigationApi }).navigation
}

/** ลิงก์ที่คลิกแล้วจะพาออกจากหน้านี้ในแท็บเดิม (เปิดแท็บใหม่ ดาวน์โหลด หรือลิงก์ในหน้าเดิม = null) */
function findLeavingLink(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return null
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null
  if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return null
  const { origin, pathname, search } = window.location
  if (!/^https?:$/.test(link.protocol)) return null
  if (link.origin === origin && link.pathname === pathname && link.search === search) return null
  return link
}

/**
 * เตือนก่อนออกจากฟอร์มที่ยังไม่บันทึก วางไว้ในฟอร์ม: <UnsavedChangesGuard when={form.formState.isDirty} />
 * ครอบคลุม: คลิกลิงก์ใดก็ได้ในหน้า (เมนูซ้าย ปุ่มยกเลิก) ปุ่มย้อนกลับ และปิด/รีเฟรชแท็บ
 * ไม่ขวาง router.push หลังบันทึกสำเร็จ
 */
export function UnsavedChangesGuard({ when }: { when: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const leaveRef = useRef<(() => void) | null>(null)
  const leavingRef = useRef(false)

  useEffect(() => {
    if (!when) return
    leavingRef.current = false

    function askBeforeLeaving(event: Event, leave: () => void) {
      event.preventDefault()
      event.stopPropagation()
      leaveRef.current = leave
      setOpen(true)
    }

    function onClick(event: MouseEvent) {
      if (leavingRef.current) return
      const link = findLeavingLink(event)
      if (!link) return
      const { href, origin, pathname, search, hash } = link
      askBeforeLeaving(event, () => {
        if (origin === window.location.origin) router.push(pathname + search + hash)
        else window.location.assign(href)
      })
    }

    const navigation = getNavigationApi()
    function onNavigate(event: Event) {
      const { navigationType, destination, cancelable } = event as TraverseEvent
      if (leavingRef.current || navigationType !== "traverse" || !cancelable) return
      askBeforeLeaving(event, () => navigation?.traverseTo(destination.key))
    }

    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!leavingRef.current) event.preventDefault()
    }

    // capture: ต้องได้คลิกก่อน <Link> ของ Next.js
    document.addEventListener("click", onClick, true)
    navigation?.addEventListener("navigate", onNavigate)
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => {
      document.removeEventListener("click", onClick, true)
      navigation?.removeEventListener("navigate", onNavigate)
      window.removeEventListener("beforeunload", onBeforeUnload)
    }
  }, [router, when])

  function leaveWithoutSaving() {
    setOpen(false)
    leavingRef.current = true
    leaveRef.current?.()
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>ยังไม่ได้บันทึกข้อมูล</AlertDialogTitle>
          <AlertDialogDescription>
            ข้อมูลที่กรอกหรือแก้ไขในหน้านี้จะหายไป ถ้าต้องการเก็บไว้ให้กลับไปกดบันทึกก่อน
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>กลับไปกรอกต่อ</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={leaveWithoutSaving}>
            ออกโดยไม่บันทึก
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
