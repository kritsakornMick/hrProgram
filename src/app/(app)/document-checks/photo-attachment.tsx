"use client"

import { Eye, Paperclip, Trash2, Undo2, X } from "lucide-react"
import Image from "next/image"
import { useEffect, useState } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { checkImageFile, IMAGE_ACCEPT } from "@/lib/upload-rules"
import { cn } from "@/lib/utils"

/**
 * การเปลี่ยนรูปถ่ายที่ยังไม่บันทึก (บันทึกจริงตอนกดบันทึกฟอร์ม ผ่าน saveDocumentCheckPhoto)
 * file = รูปใหม่, previewUrl = URL ชั่วคราวของรูปใหม่, removed = ลบรูปเดิม
 */
export type PhotoChange = { file: File | null; previewUrl: string | null; removed: boolean }

export const NO_PHOTO_CHANGE: PhotoChange = { file: null, previewUrl: null, removed: false }

export function hasPhotoChange(change: PhotoChange) {
  return change.file !== null || change.removed
}

/**
 * หัวข้อที่ 1 "แนบรูปถ่าย" ในแบบตรวจเอกสาร: แนบ/เปลี่ยน/ยกเลิก/ลบ รูป, รูปย่อ และหน้าต่างดูรูปขยาย
 * ตรวจชนิดและขนาดก่อน (server ตรวจซ้ำจากเนื้อไฟล์จริง)
 */
export function DocumentPhotoAttachment({
  label,
  existingUrl,
  existingName,
  value,
  onChange,
  disabled,
}: {
  label: string
  /** รูปที่บันทึกไว้แล้ว (เปิดผ่าน /files เฉพาะ admin/hr) */
  existingUrl: string | null
  existingName: string | null
  value: PhotoChange
  onChange: (value: PhotoChange) => void
  disabled?: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const shownUrl = value.previewUrl ?? (value.removed ? null : existingUrl)
  const shownName = value.file ? value.file.name : (existingName ?? "รูปถ่ายในระบบ")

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

  const status = value.file
    ? `${Math.max(1, Math.round(value.file.size / 1024))} KB · รูปใหม่ จะบันทึกเมื่อกดปุ่มบันทึก`
    : value.removed
      ? "จะลบรูปเดิมเมื่อกดปุ่มบันทึก"
      : shownUrl
        ? "รูปที่บันทึกไว้ในระบบ"
        : null

  return (
    <div className="flex w-full flex-col items-start gap-2 pl-9 sm:w-auto sm:items-end sm:pl-0">
      <div className="flex flex-wrap items-center gap-2">
        {shownUrl && (
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setPreviewOpen(true)}>
            <Eye className="size-3.5" />
            ดูรูปถ่าย
          </Button>
        )}

        <label
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "cursor-pointer",
            disabled && "pointer-events-none opacity-50",
          )}
        >
          <Paperclip className="size-3.5" />
          <span>{shownUrl ? "เปลี่ยนรูป" : label}</span>
          <input type="file" accept={IMAGE_ACCEPT} className="sr-only" disabled={disabled} onChange={onFileChange} />
        </label>

        {value.file && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(NO_PHOTO_CHANGE)}>
            <X className="size-3.5" />
            ยกเลิกรูปที่เลือก
          </Button>
        )}
        {!value.file && existingUrl && !value.removed && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange({ ...NO_PHOTO_CHANGE, removed: true })}
          >
            <Trash2 className="size-3.5 text-destructive" />
            ลบรูป
          </Button>
        )}
        {value.removed && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(NO_PHOTO_CHANGE)}>
            <Undo2 className="size-3.5" />
            ไม่ลบ
          </Button>
        )}
      </div>

      {shownUrl && (
        <div className="flex max-w-full items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="shrink-0 cursor-pointer rounded border border-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label="เปิดดูรูปถ่ายขนาดใหญ่"
          >
            <Image src={shownUrl} alt="รูปถ่ายผู้สมัคร" width={56} height={56} unoptimized className="size-14 rounded object-cover" />
          </button>
          <div className="min-w-0 text-xs">
            <p className="truncate font-medium">{shownName}</p>
            {status && <p className={cn("text-muted-foreground", value.file && "text-brand-orange")}>{status}</p>}
          </div>
        </div>
      )}
      {!shownUrl && status && <p className="text-xs text-brand-orange">{status}</p>}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      {/* หน้าต่างดูรูปขยาย (Dialog ของ shadcn: กด Esc / คลิกพื้นหลังเพื่อปิด, focus อยู่ในหน้าต่าง) */}
      <Dialog open={previewOpen && Boolean(shownUrl)} onOpenChange={setPreviewOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>รูปถ่ายผู้สมัคร</DialogTitle>
            <DialogDescription className="truncate">{shownName}</DialogDescription>
          </DialogHeader>
          {shownUrl && (
            <div className="flex max-h-[65vh] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40 p-2">
              <Image
                src={shownUrl}
                alt="รูปถ่ายผู้สมัครขนาดใหญ่"
                width={480}
                height={480}
                unoptimized
                className="max-h-[60vh] w-auto rounded object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
