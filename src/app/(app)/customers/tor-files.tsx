"use client"

import { FileText, FolderOpen, ImageIcon, Loader2, Paperclip } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { DeleteButton } from "@/components/delete-button"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { compressImage } from "@/lib/compress-image"
import { formatThaiDate } from "@/lib/dates"
import { runAction } from "@/lib/run-action"
import { ATTACHMENT_ACCEPT, checkTorFile, formatBytes, isImageType, UPLOAD_REQUEST_ERROR } from "@/lib/upload-rules"
import { cn } from "@/lib/utils"
import { addCustomerTorFile, deleteCustomerTorFile } from "./tor-actions"
import type { TorFileItem } from "./tor-schema"

/** ด้านยาวของรูปหลังย่อ: ถ่ายเอกสารเต็มหน้า A4 ยังอ่านตัวหนังสือเล็กได้ */
const TOR_IMAGE_MAX_SIDE = 2000

/** ไฟล์ TOR ของงาน 1 งาน แยกจากฟอร์มหลัก: แนบและลบมีผลทันที */
export function TorFiles({
  customerId,
  jobName,
  files,
  canEdit,
}: {
  customerId: number
  jobName: string | null
  files: TorFileItem[]
  canEdit: boolean
}) {
  const [progress, setProgress] = useState("")
  const uploading = progress !== ""

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ""
    let saved = 0
    try {
      for (const [index, original] of picked.entries()) {
        setProgress(`กำลังย่อและแนบไฟล์ ${index + 1}/${picked.length}`)
        // เบราว์เซอร์เปิดรูปไม่ได้ (ไฟล์เสีย) ส่งไฟล์เดิมให้ server ตรวจ
        const isImage = isImageType(original.type)
        const file = isImage ? await compressImage(original, TOR_IMAGE_MAX_SIDE).catch(() => original) : original
        const problem = checkTorFile(file)
        if (problem) {
          toast.error(`${original.name}: ${problem}`)
          continue
        }
        const formData = new FormData()
        formData.append("file", file)
        const result = await runAction(() => addCustomerTorFile(customerId, formData), UPLOAD_REQUEST_ERROR)
        if (result.ok) saved += 1
        else toast.error(`${original.name}: ${result.error}`)
      }
    } finally {
      setProgress("")
    }
    if (saved > 0) toast.success(`แนบไฟล์ TOR เรียบร้อย ${saved} ไฟล์`)
  }

  return (
    <Card id="tor" className="mt-6 scroll-mt-24 overflow-hidden pt-0 shadow-sm">
      <CardHeader className="bg-primary py-3.5 text-primary-foreground">
        <CardTitle className="flex items-center gap-2 text-base">
          <FolderOpen className="size-4 shrink-0" />
          <span className="min-w-0 break-words">ไฟล์ TOR{jobName && `: ${jobName}`}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {files.length} ไฟล์
            {canEdit && " · รับ PDF, DOCX หรือรูป ไม่เกิน 20 MB ต่อไฟล์ แนบหรือลบแล้วมีผลทันที"}
          </p>
          {canEdit && (
            <label
              className={cn(
                buttonVariants({ variant: "outline" }),
                "cursor-pointer focus-within:ring-3 focus-within:ring-ring/50",
                uploading && "pointer-events-none opacity-60",
              )}
            >
              {uploading ? <Loader2 className="animate-spin" /> : <Paperclip />}
              <span aria-live="polite">{progress || "แนบไฟล์ TOR"}</span>
              <input
                type="file"
                multiple
                accept={`${ATTACHMENT_ACCEPT},.pdf,.docx`}
                className="sr-only"
                disabled={uploading}
                onChange={onPick}
              />
            </label>
          )}
        </div>
        {files.length === 0 && (
          <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">ยังไม่มีไฟล์ TOR ของงานนี้</p>
        )}
        {files.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {files.map((file) => {
              const Icon = isImageType(file.mimeType) ? ImageIcon : FileText
              return (
                <li key={file.id} className="flex min-w-0 items-center gap-3 p-3">
                  <Icon className="size-6 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1 text-sm">
                    <a
                      href={file.url}
                      target="_blank"
                      rel="noopener"
                      className="font-medium break-words text-primary hover:underline"
                    >
                      {file.name}
                    </a>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(file.sizeBytes)} · อัปโหลด {formatThaiDate(file.uploadedAt)}
                    </p>
                  </div>
                  {canEdit && (
                    <DeleteButton
                      action={deleteCustomerTorFile.bind(null, file.id)}
                      title="ลบไฟล์ TOR"
                      subject={`ไฟล์ “${file.name}”`}
                      ariaLabel={`ลบไฟล์ ${file.name}`}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
