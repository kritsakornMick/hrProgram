"use client"

import Image from "next/image"
import { Upload, X } from "lucide-react"
import { useEffect, useState } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { IMAGE_ACCEPT, checkImageFile, formatBytes } from "@/lib/upload-rules"
import { cn } from "@/lib/utils"

export function ApplicantPhotoUpload({
  file,
  existingUrl,
  removed,
  disabled,
  onSelect,
  onClearNew,
  onRemoveSaved,
  onUndoRemove,
}: {
  file: File | null
  existingUrl: string | null
  removed: boolean
  disabled: boolean
  onSelect: (file: File) => void
  onClearNew: () => void
  onRemoveSaved: () => void
  onUndoRemove: () => void
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [file, previewUrl])

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.currentTarget.files?.[0]
    event.currentTarget.value = ""
    if (!selected) return

    const validationError = checkImageFile(selected)
    if (validationError) {
      setError(validationError)
      return
    }

    setError(null)
    setPreviewUrl(URL.createObjectURL(selected))
    onSelect(selected)
  }

  function handleClearNew() {
    setPreviewUrl(null)
    onClearNew()
  }

  const imageUrl = file ? previewUrl : removed ? null : existingUrl

  return (
    <div className="flex min-w-0 items-start gap-3 rounded-md border p-3 @4xl:col-span-24">
      <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed bg-muted/30 text-center text-xs text-muted-foreground">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt="รูปถ่ายผู้สมัคร"
            width={112}
            height={112}
            unoptimized
            className="size-full object-contain"
          />
        ) : (
          <span>ขนาด 1 นิ้ว / 2 นิ้ว</span>
        )}
      </div>

      <div className="min-w-0 space-y-2">
        <p className="text-sm font-semibold">รูปถ่ายผู้สมัคร</p>
        <p className="text-xs text-muted-foreground">รองรับ JPG, PNG, WEBP, GIF หรือ BMP ไม่เกิน 5 MB</p>
        {file && <p className="break-all text-xs text-muted-foreground">{file.name} · {formatBytes(file.size)}</p>}
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <label className={cn(buttonVariants({ variant: "outline", size: "sm" }), disabled && "pointer-events-none opacity-50")}>
            <Upload />
            เลือกรูปภาพ
            <input
              type="file"
              accept={IMAGE_ACCEPT}
              className="sr-only"
              disabled={disabled}
              onChange={handleFileChange}
              aria-label="เลือกรูปถ่ายผู้สมัคร"
            />
          </label>
          {file && (
            <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={handleClearNew}>
              <X />
              ยกเลิกรูปที่เลือก
            </Button>
          )}
          {!file && existingUrl && !removed && (
            <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onRemoveSaved}>
              <X />
              ลบรูป
            </Button>
          )}
          {removed && (
            <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onUndoRemove}>
              ยกเลิกลบรูป
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
