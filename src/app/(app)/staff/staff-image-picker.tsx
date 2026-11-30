"use client"

import { ImagePlus, Trash2, type LucideIcon } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { checkImageFile, IMAGE_ACCEPT } from "@/lib/upload-rules"

/**
 * การเปลี่ยนรูปที่ยังไม่บันทึก (บันทึกจริงตอนกดบันทึกฟอร์ม)
 * file = รูปใหม่, previewUrl = URL ชั่วคราวของรูปใหม่, removed = ลบรูปเดิม
 */
export type ImageChange = { file: File | null; previewUrl: string | null; removed: boolean }

export const NO_IMAGE_CHANGE: ImageChange = { file: null, previewUrl: null, removed: false }

export function hasImageChange(change: ImageChange) {
  return change.file !== null || change.removed
}


/**
 * กรอบเลือกรูป (รูปพนักงาน / ลายเซ็น): แสดงรูปเดิม ตัวอย่างรูปใหม่ ปุ่มเลือก/เปลี่ยน/ลบ
 * ตรวจชนิดและขนาดก่อน (server ตรวจซ้ำจากเนื้อไฟล์จริง)
 */
export function StaffImagePicker({
  label,
  icon: Icon,
  currentUrl,
  value,
  onChange,
  variant,
}: {
  label: string
  icon: LucideIcon
  /** รูปที่บันทึกไว้แล้ว (ไม่มี = null) */
  currentUrl: string | null
  value: ImageChange
  onChange: (value: ImageChange) => void
  /** photo = กรอบสี่เหลี่ยมจัตุรัส ครอปเต็มกรอบ, signature = กรอบแนวนอน แสดงทั้งภาพ */
  variant: "photo" | "signature"
}) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const shownUrl = value.previewUrl ?? (value.removed ? null : currentUrl)

  // คืนหน่วยความจำของ URL ตัวอย่างเมื่อเปลี่ยนรูปหรือออกจากหน้า
  useEffect(() => {
    const url = value.previewUrl
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [value.previewUrl])

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = "" // ให้เลือกไฟล์เดิมซ้ำได้
    if (!file) return
    const message = checkImageFile(file)
    setError(message)
    if (!message) onChange({ file, previewUrl: URL.createObjectURL(file), removed: false })
  }

  function onRemove() {
    setError(null)
    // ยกเลิกรูปที่เพิ่งเลือก และถ้ามีรูปเดิมในระบบให้ลบตอนบันทึก
    onChange({ file: null, previewUrl: null, removed: currentUrl !== null })
  }

  const status = value.file
    ? "ยังไม่บันทึก กดปุ่มบันทึกด้านล่าง"
    : value.removed
      ? "จะลบรูปเมื่อกดบันทึก"
      : null

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {shownUrl ? (
        <div
          role="img"
          aria-label={label}
          className={cn(
            "rounded-xl border bg-card bg-center bg-no-repeat",
            variant === "photo" ? "size-24 bg-cover" : "h-16 w-full bg-contain",
          )}
          style={{ backgroundImage: `url("${shownUrl}")` }}
        />
      ) : (
        <div
          className={cn(
            "flex items-center justify-center rounded-xl bg-muted text-muted-foreground",
            variant === "photo" ? "size-24" : "h-16 w-full",
          )}
        >
          <Icon className={variant === "photo" ? "size-10" : "size-7"} />
        </div>
      )}
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        aria-label={`เลือก${label}`}
        onChange={onFileChange}
      />
      <div className="flex flex-wrap justify-center gap-1.5">
        <Button type="button" size="sm" onClick={() => inputRef.current?.click()}>
          <ImagePlus />
          {shownUrl ? "เปลี่ยน" : "เลือกรูป"}
        </Button>
        {shownUrl && (
          <Button type="button" size="sm" variant="outline" onClick={onRemove} aria-label={`ลบ${label}`}>
            <Trash2 />
            ลบ
          </Button>
        )}
      </div>
      {status && <p className="text-[11px] text-brand-orange">{status}</p>}
      {error && (
        <p role="alert" className="text-[11px] text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
