"use client"

import { Eye, FileText, Loader2, Paperclip, Trash2, Undo2, X } from "lucide-react"
import Image from "next/image"
import { useEffect, useState } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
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
import type { AttachmentSlot, ExistingAttachment } from "./attachments"

/**
 * การเปลี่ยนไฟล์แนบที่ยังไม่บันทึก (บันทึกจริงตอนกดบันทึกฟอร์ม ผ่าน saveDocumentCheckAttachment)
 * file = ไฟล์ใหม่ (ย่อแล้วถ้าเป็นรูป), previewUrl = URL ชั่วคราว, removed = ลบไฟล์เดิม, originalBytes = ขนาดก่อนย่อ
 */
export type AttachmentChange = { file: File | null; previewUrl: string | null; removed: boolean; originalBytes: number }

export const NO_CHANGE: AttachmentChange = { file: null, previewUrl: null, removed: false, originalBytes: 0 }

export function hasChange(change: AttachmentChange | undefined) {
  return Boolean(change && (change.file !== null || change.removed))
}

/**
 * ช่องแนบไฟล์ 1 ช่องในแบบตรวจเอกสาร: แนบ/เปลี่ยน/ยกเลิก/ลบ, รูปย่อ, ดูรูปขยาย, เปิด PDF
 * รูปถูกย่อในเบราว์เซอร์ก่อนส่ง (ประหยัดพื้นที่ server และเน็ต) server ตรวจซ้ำจากเนื้อไฟล์จริง
 */
export function AttachmentField({
  slot,
  existing,
  value,
  onChange,
  disabled,
}: {
  slot: AttachmentSlot
  /** ไฟล์ที่บันทึกไว้แล้ว (เปิดผ่าน /files เฉพาะ admin/hr) */
  existing: ExistingAttachment | null
  value: AttachmentChange
  onChange: (value: AttachmentChange) => void
  disabled?: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)

  const showNew = value.file !== null
  const shownUrl = showNew ? value.previewUrl : value.removed ? null : (existing?.url ?? null)
  const shownType = showNew ? (value.file?.type ?? "") : (existing?.mimeType ?? "")
  const shownName = showNew ? (value.file?.name ?? "") : (existing?.name ?? "")
  const isImage = isImageType(shownType)
  const isPdf = shownType === "application/pdf"

  // คืนหน่วยความจำของ URL ตัวอย่างเมื่อเปลี่ยนไฟล์หรือออกจากหน้า
  useEffect(() => {
    const url = value.previewUrl
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [value.previewUrl])

  async function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.currentTarget.files?.[0]
    event.currentTarget.value = "" // ให้เลือกไฟล์เดิมซ้ำได้
    if (!picked) return
    const message = checkAttachmentFile(picked, slot.allowPdf)
    setError(message)
    if (message) return

    let file = picked
    if (isImageType(picked.type)) {
      setBusy(true)
      try {
        file = await compressImage(picked, slot.imageMaxSide)
      } catch {
        // เบราว์เซอร์เปิดรูปนี้ไม่ได้ (ไฟล์เสีย) ส่งไฟล์เดิมให้ server ตรวจ
      } finally {
        setBusy(false)
      }
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError(`ไฟล์ใหญ่เกิน ${formatBytes(MAX_ATTACHMENT_BYTES)} หลังย่อแล้ว`)
      return
    }
    onChange({ file, previewUrl: URL.createObjectURL(file), removed: false, originalBytes: picked.size })
  }

  const status = value.file
    ? `${value.originalBytes > value.file.size ? `ย่อจาก ${formatBytes(value.originalBytes)} เหลือ ` : ""}${formatBytes(value.file.size)} · ไฟล์ใหม่ จะบันทึกเมื่อกดปุ่มบันทึก`
    : value.removed
      ? "จะลบไฟล์เดิมเมื่อกดปุ่มบันทึก"
      : existing
        ? `ไฟล์ในระบบ · ${formatBytes(existing.sizeBytes)}`
        : null

  return (
    <div className="flex w-full flex-col items-start gap-2 pl-9 sm:w-auto sm:items-end sm:pl-0">
      <div className="flex flex-wrap items-center gap-2">
        {shownUrl &&
          (isImage ? (
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setPreviewOpen(true)}>
              <Eye className="size-3.5" />
              ดูไฟล์
            </Button>
          ) : (
            <a href={shownUrl} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <FileText className="size-3.5" />
              {isPdf ? "เปิด PDF" : "เปิดเอกสาร"}
            </a>
          ))}

        <label
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "cursor-pointer",
            (disabled || busy) && "pointer-events-none opacity-50",
          )}
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Paperclip className="size-3.5" />}
          <span>{busy ? "กำลังย่อรูป…" : shownUrl ? "เปลี่ยนไฟล์" : slot.attachmentLabel}</span>
          <input
            type="file"
            accept={slot.allowPdf ? ATTACHMENT_ACCEPT : IMAGE_ACCEPT}
            className="sr-only"
            disabled={disabled || busy}
            onChange={onFileChange}
          />
        </label>

        {value.file && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(NO_CHANGE)}>
            <X className="size-3.5" />
            ยกเลิกไฟล์ที่เลือก
          </Button>
        )}
        {!value.file && existing && !value.removed && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange({ ...NO_CHANGE, removed: true })}>
            <Trash2 className="size-3.5 text-destructive" />
            ลบไฟล์
          </Button>
        )}
        {value.removed && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(NO_CHANGE)}>
            <Undo2 className="size-3.5" />
            ไม่ลบ
          </Button>
        )}
      </div>

      {shownUrl && (
        <div className="flex max-w-full items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2">
          {isImage ? (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="shrink-0 cursor-pointer rounded border border-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label={`เปิดดู${slot.label}ขนาดใหญ่`}
            >
              <Image src={shownUrl} alt={slot.label} width={56} height={56} unoptimized className="size-14 rounded object-cover" />
            </button>
          ) : (
            <FileText className="size-10 shrink-0 text-muted-foreground" aria-hidden />
          )}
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

      {/* หน้าต่างดูรูปขยาย (กด Esc / คลิกพื้นหลังเพื่อปิด) */}
      <Dialog open={previewOpen && Boolean(shownUrl) && isImage} onOpenChange={setPreviewOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{slot.label}</DialogTitle>
            <DialogDescription className="truncate">{shownName}</DialogDescription>
          </DialogHeader>
          {shownUrl && (
            <div className="flex max-h-[70vh] items-center justify-center overflow-auto rounded-lg border border-border bg-muted/40 p-2">
              <Image
                src={shownUrl}
                alt={`${slot.label}ขนาดใหญ่`}
                width={1200}
                height={1200}
                unoptimized
                className="max-h-[65vh] w-auto rounded object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
