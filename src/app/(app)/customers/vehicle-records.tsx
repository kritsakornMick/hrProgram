"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { CarFront, FileText, ImagePlus, Loader2, Paperclip, Pencil, Plus, Save, Undo2, X } from "lucide-react"
import Image from "next/image"
import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { DeleteButton } from "@/components/delete-button"
import { DateField, RequiredFieldsProvider, TextareaField, TextField } from "@/components/form/fields"
import { UnsavedChangesGuard } from "@/components/form/unsaved-changes-guard"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { compressImage } from "@/lib/compress-image"
import { formatThaiDate, todayInputValue } from "@/lib/dates"
import { runAction } from "@/lib/run-action"
import {
  checkAttachmentFile,
  checkSubmissionFileSize,
  formatBytes,
  IMAGE_ACCEPT,
  isImageType,
  MAX_ATTACHMENT_BYTES,
  PUBLIC_ATTACHMENT_ACCEPT,
  UPLOAD_REQUEST_ERROR,
} from "@/lib/upload-rules"
import { useObjectUrl } from "@/lib/use-object-url"
import { cn } from "@/lib/utils"
import {
  addVehicleRegistrationFiles,
  deleteVehicleAccident,
  deleteVehicleRegistrationFile,
  saveVehicleAccident,
} from "./vehicle-record-actions"
import {
  ACCIDENT_IMAGE_MAX_SIDE,
  checkRegistrationFile,
  MAX_ACCIDENT_PHOTOS,
  MAX_REGISTRATION_FILES,
  REGISTRATION_IMAGE_MAX_SIDE,
  vehicleAccidentSchema,
  type VehicleAccidentInput,
  type VehicleAccidentItem,
  type VehicleFileItem,
  type VehicleRecordItem,
} from "./vehicle-record-schema"

/** ตรวจและย่อไฟล์ที่เลือก ไฟล์ที่ใช้ไม่ได้แจ้งเตือนแล้วข้ามไป */
async function prepareFiles(files: File[], maxSide: number, check: (file: File) => string | null): Promise<File[]> {
  const ready: File[] = []
  for (const picked of files) {
    const message = check(picked)
    if (message) {
      toast.error(`${picked.name}: ${message}`)
      continue
    }
    // เบราว์เซอร์เปิดรูปนี้ไม่ได้ (ไฟล์เสีย) ส่งไฟล์เดิมให้ server ตรวจ
    const file = isImageType(picked.type) ? await compressImage(picked, maxSide).catch(() => picked) : picked
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error(`${picked.name}: ไฟล์ใหญ่เกิน ${formatBytes(MAX_ATTACHMENT_BYTES)}`)
      continue
    }
    ready.push(file)
  }
  return ready
}

function toFormData(files: File[]) {
  const formData = new FormData()
  for (const file of files) formData.append("files", file)
  return formData
}

/** สำเนาทะเบียนและอุบัติเหตุของรถที่บันทึกแล้ว แยกจากฟอร์มหลัก: แต่ละรายการบันทึกทันที */
export function VehicleRecords({ vehicles }: { vehicles: VehicleRecordItem[] }) {
  return (
    <Card className="overflow-hidden pt-0 shadow-sm">
      <CardHeader className="bg-primary py-3.5 text-primary-foreground">
        <CardTitle className="flex items-center gap-2 text-base">
          <CarFront className="size-4" />
          สำเนาทะเบียนและอุบัติเหตุของรถ
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-6">
        <p className="text-sm text-muted-foreground">
          ส่วนนี้บันทึกทันที ไม่ต้องกดปุ่มบันทึกด้านบน รถที่เพิ่งเพิ่มต้องบันทึกหน่วยงานก่อนจึงจะขึ้นที่นี่
        </p>
        {vehicles.map((vehicle) => (
          <VehicleRecord key={vehicle.id} vehicle={vehicle} />
        ))}
      </CardContent>
    </Card>
  )
}

function VehicleRecord({ vehicle }: { vehicle: VehicleRecordItem }) {
  /** undefined = ปิด, null = เพิ่มใหม่ */
  const [editing, setEditing] = useState<VehicleAccidentItem | null | undefined>(undefined)

  return (
    <section aria-label={`รถทะเบียน ${vehicle.plate}`} className="space-y-5 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
      <div className="border-b pb-3">
        <h3 className="font-semibold">{vehicle.plate}</h3>
        {vehicle.detail && <p className="text-sm text-muted-foreground">{vehicle.detail}</p>}
      </div>

      <RegistrationFiles vehicle={vehicle} />

      <div className="space-y-3 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">อุบัติเหตุ ({vehicle.accidents.length} ครั้ง)</h4>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
            <Plus />
            บันทึกอุบัติเหตุ
          </Button>
        </div>
        {vehicle.accidents.length === 0 && <p className="text-sm text-muted-foreground">ยังไม่มีบันทึกอุบัติเหตุ</p>}
        {vehicle.accidents.map((accident) => (
          <div key={accident.id} className="space-y-3 rounded-lg border p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-sm">
                <p className="font-medium">{formatThaiDate(accident.occurredAt)}</p>
                <p className="break-words text-muted-foreground">
                  {[accident.location, accident.driverName && `ผู้ขับขี่ ${accident.driverName}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setEditing(accident)}
                  aria-label={`แก้ไขอุบัติเหตุวันที่ ${formatThaiDate(accident.occurredAt)}`}
                >
                  <Pencil />
                </Button>
                <DeleteButton
                  action={deleteVehicleAccident.bind(null, accident.id)}
                  title="ลบบันทึกอุบัติเหตุ"
                  subject={`อุบัติเหตุวันที่ ${formatThaiDate(accident.occurredAt)} และรูปทั้งหมด`}
                  ariaLabel={`ลบอุบัติเหตุวันที่ ${formatThaiDate(accident.occurredAt)}`}
                />
              </div>
            </div>
            <p className="text-sm break-words whitespace-pre-line">{accident.description}</p>
            {accident.photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {accident.photos.map((photo, index) => (
                  <PhotoLink key={photo.id} photo={photo} label={`รูปความเสียหายที่ ${index + 1}`} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <Dialog
        open={editing !== undefined}
        disablePointerDismissal
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
      >
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "แก้ไขอุบัติเหตุ" : "บันทึกอุบัติเหตุ"}</DialogTitle>
            <DialogDescription>รถทะเบียน {vehicle.plate}</DialogDescription>
          </DialogHeader>
          {editing !== undefined && (
            <AccidentForm vehicleId={vehicle.id} accident={editing} onClose={() => setEditing(undefined)} />
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function PhotoLink({ photo, label, className }: { photo: VehicleFileItem; label: string; className?: string }) {
  return (
    <a
      href={photo.url}
      target="_blank"
      rel="noopener"
      aria-label={`เปิด${label}`}
      className={cn("rounded-md border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", className)}
    >
      <Image src={photo.url} alt={label} width={80} height={80} unoptimized className="size-20 rounded-md object-cover" />
    </a>
  )
}

function RegistrationFiles({ vehicle }: { vehicle: VehicleRecordItem }) {
  const [pending, startTransition] = useTransition()
  const files = vehicle.registrationFiles

  function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ""
    if (picked.length === 0) return
    if (files.length + picked.length > MAX_REGISTRATION_FILES) {
      toast.error(`แนบสำเนาทะเบียนได้ไม่เกิน ${MAX_REGISTRATION_FILES} ไฟล์ต่อรถ 1 คัน`)
      return
    }
    startTransition(async () => {
      const ready = await prepareFiles(picked, REGISTRATION_IMAGE_MAX_SIDE, checkRegistrationFile)
      if (ready.length === 0) return
      const result = await runAction(() => addVehicleRegistrationFiles(vehicle.id, toFormData(ready)), UPLOAD_REQUEST_ERROR)
      if (result.ok) toast.success(result.message)
      else toast.error(result.error)
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">
          สำเนาทะเบียนรถ ({files.length} ไฟล์)
        </h4>
        <label
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "cursor-pointer focus-within:ring-3 focus-within:ring-ring/50",
            (pending || files.length >= MAX_REGISTRATION_FILES) && "pointer-events-none opacity-50",
          )}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Paperclip />}
          {pending ? "กำลังแนบไฟล์..." : "แนบสำเนาทะเบียน"}
          <input
            type="file"
            multiple
            accept={PUBLIC_ATTACHMENT_ACCEPT}
            className="sr-only"
            disabled={pending || files.length >= MAX_REGISTRATION_FILES}
            onChange={onPick}
          />
        </label>
      </div>
      {files.length === 0 && (
        <p className="text-sm text-muted-foreground">ยังไม่ได้แนบ (รับรูปหรือ PDF ไม่เกิน {MAX_REGISTRATION_FILES} ไฟล์)</p>
      )}
      {files.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {files.map((file) => (
            <li key={file.id} className="flex min-w-0 items-center gap-3 rounded-lg border p-2">
              {isImageType(file.mimeType) ? (
                <Image src={file.url} alt="" width={48} height={48} unoptimized className="size-12 shrink-0 rounded object-cover" />
              ) : (
                <FileText className="size-12 shrink-0 p-2 text-muted-foreground" aria-hidden />
              )}
              <div className="min-w-0 flex-1 text-sm">
                <a href={file.url} target="_blank" rel="noopener" className="block truncate font-medium text-primary hover:underline">
                  {file.name}
                </a>
                <p className="text-xs text-muted-foreground">{formatBytes(file.sizeBytes)}</p>
              </div>
              <DeleteButton
                action={deleteVehicleRegistrationFile.bind(null, file.id)}
                title="ลบสำเนาทะเบียน"
                subject={`ไฟล์ “${file.name}”`}
                ariaLabel={`ลบไฟล์ ${file.name}`}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AccidentForm({
  vehicleId,
  accident,
  onClose,
}: {
  vehicleId: number
  accident: VehicleAccidentItem | null
  onClose: () => void
}) {
  const [pending, startTransition] = useTransition()
  const [preparing, setPreparing] = useState(false)
  const [newPhotos, setNewPhotos] = useState<File[]>([])
  const [removedIds, setRemovedIds] = useState<number[]>([])
  const form = useForm<VehicleAccidentInput>({
    resolver: zodResolver(vehicleAccidentSchema),
    defaultValues: {
      occurredAt: accident?.occurredAt ?? todayInputValue(),
      location: accident?.location ?? "",
      driverName: accident?.driverName ?? "",
      description: accident?.description ?? "",
    },
  })
  const savedPhotos = accident?.photos ?? []
  const photoCount = savedPhotos.length - removedIds.length + newPhotos.length
  const busy = pending || preparing
  const isDirty = form.formState.isDirty || newPhotos.length > 0 || removedIds.length > 0

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ""
    if (picked.length === 0) return
    if (photoCount + picked.length > MAX_ACCIDENT_PHOTOS) {
      toast.error(`แนบรูปได้ไม่เกิน ${MAX_ACCIDENT_PHOTOS} รูปต่ออุบัติเหตุ 1 ครั้ง`)
      return
    }
    setPreparing(true)
    const ready = await prepareFiles(picked, ACCIDENT_IMAGE_MAX_SIDE, (file) => checkAttachmentFile(file, false))
    setNewPhotos((current) => [...current, ...ready])
    setPreparing(false)
  }

  function onSubmit(values: VehicleAccidentInput) {
    const formData = toFormData(newPhotos)
    const sizeError = checkSubmissionFileSize(formData)
    if (sizeError) {
      toast.error(sizeError)
      return
    }
    startTransition(async () => {
      const result = await runAction(
        () => saveVehicleAccident(vehicleId, accident?.id ?? null, values, removedIds, formData),
        UPLOAD_REQUEST_ERROR,
      )
      if (!result.ok) {
        toast.error(result.error)
        for (const [name, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) form.setError(name as keyof VehicleAccidentInput, { message: messages[0] })
        }
        return
      }
      toast.success(result.message)
      onClose()
    })
  }

  return (
    <form method="post" onSubmit={form.handleSubmit(onSubmit)} noValidate className="min-w-0 space-y-4">
      <UnsavedChangesGuard when={isDirty} />
      <RequiredFieldsProvider isRequired={(name) => name === "occurredAt" || name === "description"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField control={form.control} name="occurredAt" label="วันที่เกิดเหตุ" />
          <TextField control={form.control} name="driverName" label="ผู้ขับขี่ขณะเกิดเหตุ" />
          <TextField control={form.control} name="location" label="สถานที่เกิดเหตุ" className="sm:col-span-2" />
          <TextareaField
            control={form.control}
            name="description"
            label="เหตุการณ์และความเสียหาย"
            rows={4}
            className="sm:col-span-2"
          />
        </div>
      </RequiredFieldsProvider>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.8rem] font-semibold">
            รูปความเสียหาย ({photoCount}/{MAX_ACCIDENT_PHOTOS})
          </p>
          <label
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "cursor-pointer focus-within:ring-3 focus-within:ring-ring/50",
              (busy || photoCount >= MAX_ACCIDENT_PHOTOS) && "pointer-events-none opacity-50",
            )}
          >
            {preparing ? <Loader2 className="animate-spin" /> : <ImagePlus />}
            {preparing ? "กำลังย่อรูป..." : "เลือกรูป"}
            <input
              type="file"
              multiple
              accept={IMAGE_ACCEPT}
              className="sr-only"
              disabled={busy || photoCount >= MAX_ACCIDENT_PHOTOS}
              onChange={onPick}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          {savedPhotos.map((photo, index) => {
            const removed = removedIds.includes(photo.id)
            const label = `รูปความเสียหายที่ ${index + 1}`
            return (
              <div key={photo.id} className="relative">
                <PhotoLink photo={photo} label={label} className={cn("block", removed && "opacity-30")} />
                <PhotoButton
                  label={removed ? `ไม่ลบ${label}` : `ลบ${label}`}
                  icon={removed ? Undo2 : X}
                  disabled={busy}
                  onClick={() =>
                    setRemovedIds((ids) => (removed ? ids.filter((id) => id !== photo.id) : [...ids, photo.id]))
                  }
                />
              </div>
            )
          })}
          {newPhotos.map((file, index) => (
            <NewPhoto
              key={`${file.name}-${index}`}
              file={file}
              disabled={busy}
              onRemove={() => setNewPhotos((photos) => photos.filter((photo) => photo !== file))}
            />
          ))}
        </div>
        {removedIds.length > 0 && (
          <p className="text-xs text-brand-orange-dark">รูปที่จางไว้ {removedIds.length} รูปจะถูกลบเมื่อกดบันทึก</p>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          ยกเลิก
        </Button>
        <Button type="submit" disabled={busy}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          {pending ? "กำลังบันทึก..." : "บันทึกอุบัติเหตุ"}
        </Button>
      </div>
    </form>
  )
}

function NewPhoto({ file, disabled, onRemove }: { file: File; disabled: boolean; onRemove: () => void }) {
  const url = useObjectUrl(file)
  return (
    <div className="relative size-20 rounded-md border border-brand-orange">
      {url && <Image src={url} alt={file.name} width={80} height={80} unoptimized className="size-full rounded-md object-cover" />}
      <PhotoButton label={`เอารูป ${file.name} ออก`} icon={X} disabled={disabled} onClick={onRemove} />
    </div>
  )
}

function PhotoButton({
  label,
  icon: Icon,
  disabled,
  onClick,
}: {
  label: string
  icon: typeof X
  disabled: boolean
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-xs"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="absolute -top-2 -right-2 rounded-full bg-background"
    >
      <Icon />
    </Button>
  )
}
