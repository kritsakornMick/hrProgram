"use client"

import { FileText, Loader2, Paperclip, X } from "lucide-react"
import Image from "next/image"
import { useEffect, useState } from "react"
import type { AttachmentSlot } from "@/app/(app)/document-checks/attachments"
import { Button } from "@/components/ui/button"
import { compressImage } from "@/lib/compress-image"
import {
  ATTACHMENT_ACCEPT,
  checkAttachmentFile,
  formatBytes,
  IMAGE_ACCEPT,
  isImageType,
  MAX_ATTACHMENT_BYTES,
} from "@/lib/upload-rules"
import { cn } from "@/lib/utils"

/** ไฟล์ที่ผู้สมัครเลือกไว้ (ยังไม่ส่ง) รูปถูกย่อแล้ว */
export type PickedFile = { file: File; previewUrl: string; originalBytes: number }

/**
 * ช่องแนบไฟล์ 1 ช่องของหน้าสมัครงาน: เลือกไฟล์/ถ่ายรูป (มือถือเปิดกล้องได้), รูปย่อ, เอาออก
 * รูปถูกย่อในเบราว์เซอร์ก่อนส่ง (ประหยัดเน็ตผู้สมัครและพื้นที่ server) server ตรวจซ้ำจากเนื้อไฟล์จริง
 */
export function ApplyAttachment({
  slot,
  value,
  onChange,
  required,
  error,
  disabled,
  variant = "card",
}: {
  slot: AttachmentSlot
  value: PickedFile | null
  onChange: (value: PickedFile | null) => void
  required?: boolean
  error?: string
  disabled?: boolean
  /** photo = กรอบรูปถ่ายมุมขวาบนของใบสมัคร */
  variant?: "card" | "photo"
}) {
  const [pickError, setPickError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // คืนหน่วยความจำของ URL ตัวอย่างเมื่อเปลี่ยนไฟล์หรือออกจากหน้า
  useEffect(() => {
    const url = value?.previewUrl
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [value?.previewUrl])

  async function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.currentTarget.files?.[0]
    event.currentTarget.value = ""
    if (!picked) return
    const message = checkAttachmentFile(picked, slot.allowPdf)
    setPickError(message)
    if (message) return

    let file = picked
    if (isImageType(picked.type)) {
      setBusy(true)
      try {
        file = await compressImage(picked, slot.imageMaxSide)
      } catch {
        // เบราว์เซอร์เปิดรูปนี้ไม่ได้ ส่งไฟล์เดิมให้ server ตรวจ
      } finally {
        setBusy(false)
      }
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setPickError(`ไฟล์ใหญ่เกิน ${formatBytes(MAX_ATTACHMENT_BYTES)} หลังย่อแล้ว`)
      return
    }
    onChange({ file, previewUrl: URL.createObjectURL(file), originalBytes: picked.size })
  }

  const isImage = value ? isImageType(value.file.type) : false
  const shownError = pickError ?? error
  const inputId = `attach-${slot.kind}`

  const picker = (
    <label
      htmlFor={inputId}
      className={cn(
        "inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-input bg-background px-3 text-sm font-medium text-primary hover:bg-muted",
        (disabled || busy) && "pointer-events-none opacity-50",
      )}
    >
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Paperclip className="size-4" aria-hidden />}
      {busy ? "กำลังย่อรูป…" : value ? "เปลี่ยนไฟล์" : variant === "photo" ? "เลือกรูปภาพ" : "แนบไฟล์ / ถ่ายรูป"}
      <input
        id={inputId}
        type="file"
        accept={slot.allowPdf ? ATTACHMENT_ACCEPT : IMAGE_ACCEPT}
        className="sr-only"
        disabled={disabled || busy}
        onChange={onFileChange}
      />
    </label>
  )

  if (variant === "photo") {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-input p-3 text-center">
        <p className="text-sm font-semibold">รูปถ่ายผู้สมัคร</p>
        <div className="flex aspect-[3/4] w-28 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/50 text-xs text-muted-foreground">
          {value ? (
            <Image src={value.previewUrl} alt="รูปถ่ายผู้สมัคร" width={112} height={150} unoptimized className="size-full object-cover" />
          ) : (
            "ขนาด 1 นิ้ว / 2 นิ้ว"
          )}
        </div>
        {picker}
        {value && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(null)}>
            <X className="size-3.5" />
            เอาออก
          </Button>
        )}
        {shownError && (
          <p role="alert" className="text-xs text-destructive">
            {shownError}
          </p>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-lg border p-3",
        value ? "border-primary/50 bg-tint-green/40" : "border-border bg-background",
        shownError && "border-destructive",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {slot.label}
          {required && <span className="text-destructive"> *</span>}
        </p>
        {!required && !value && <span className="text-xs text-muted-foreground">ถ้ามี</span>}
      </div>

      {value && (
        <div className="flex min-w-0 items-center gap-2.5">
          {isImage ? (
            <Image
              src={value.previewUrl}
              alt={slot.label}
              width={48}
              height={48}
              unoptimized
              className="size-12 shrink-0 rounded border border-border object-cover"
            />
          ) : (
            <FileText className="size-10 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <div className="min-w-0 text-xs">
            <p className="truncate font-medium">{value.file.name}</p>
            <p className="text-muted-foreground">
              {value.originalBytes > value.file.size ? `ย่อเหลือ ${formatBytes(value.file.size)}` : formatBytes(value.file.size)}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {picker}
        {value && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(null)}>
            <X className="size-3.5" />
            เอาออก
          </Button>
        )}
      </div>
      {shownError && (
        <p role="alert" className="text-xs text-destructive">
          {shownError}
        </p>
      )}
    </div>
  )
}
