import { FileText, FolderOpen, ImageIcon } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatThaiDate } from "@/lib/dates"
import { formatBytes, isImageType } from "@/lib/upload-rules"
import type { TorFileItem } from "./tor-schema"

/** ไฟล์ TOR ของงาน 1 งาน (แนบและลบที่ระบบการตลาด) */
export function TorFiles({ files }: { files: TorFileItem[] }) {
  return (
    <Card id="tor" className="scroll-mt-24 overflow-hidden pt-0 shadow-sm">
      <CardHeader className="bg-primary py-3.5 text-primary-foreground">
        <CardTitle className="flex items-center gap-2 text-base">
          <FolderOpen className="size-4 shrink-0" />
          ไฟล์ TOR ({files.length} ไฟล์)
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-6">
        {files.length === 0 ? (
          <p className="text-sm text-muted-foreground">ยังไม่มีไฟล์ TOR ของงานนี้</p>
        ) : (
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
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
