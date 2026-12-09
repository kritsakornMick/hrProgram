import { History, Search } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { PageHeader } from "@/components/page-header"
import { Pagination, parsePage } from "@/components/pagination"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Prisma } from "@/generated/prisma/client"
import type { AuditAction } from "@/lib/audit"
import { db } from "@/lib/db"
import { ADMIN_ROLES } from "@/lib/permissions"
import { requirePageRole } from "@/lib/session"
import { ACTION_LABELS, ENTITY_LABELS, entityHref, formatDetail } from "./labels"

export const metadata: Metadata = { title: "ประวัติการใช้งาน" }

const AUDIT_PAGE_SIZE = 50
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** เวลาไทย เช่น 2 ธ.ค. 2569 14:05:09 (ไม่ขึ้นกับ timezone ของ server) */
const timeFormatter = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
})

function param(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim() : ""
}

/** ขอบวันตามเวลาไทย (UTC+7) สำหรับกรองช่อง createdAt ที่เป็นเวลา */
function bangkokDayStart(date: string) {
  return new Date(`${date}T00:00:00.000+07:00`)
}

/**
 * ประวัติการใช้งาน (audit log) เฉพาะผู้ดูแลระบบ: ใครเพิ่ม/แก้/ลบ/เปิดดู/พิมพ์ข้อมูลอะไร เมื่อไหร่ (PDPA)
 * กรองตามผู้ใช้ การกระทำ ประเภทข้อมูล เลขที่ และช่วงวันที่ (?user= &action= &entity= &id= &from= &to=)
 * หน้านี้อ่านอย่างเดียว ไม่มีปุ่มแก้หรือลบประวัติ
 */
export default async function AuditLogPage({ searchParams }: PageProps<"/settings/audit-log">) {
  await requirePageRole(ADMIN_ROLES, "/settings/audit-log")
  const sp = await searchParams
  const userId = param(sp.user)
  const action = param(sp.action)
  const entity = param(sp.entity)
  const entityId = param(sp.id).slice(0, 64)
  const from = DATE_PATTERN.test(param(sp.from)) ? param(sp.from) : ""
  const to = DATE_PATTERN.test(param(sp.to)) ? param(sp.to) : ""

  const where: Prisma.AuditLogWhereInput = {
    ...(userId ? { userId } : {}),
    ...(action && action in ACTION_LABELS ? { action } : {}),
    ...(entity ? { entity } : {}),
    ...(entityId ? { entityId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: bangkokDayStart(from) } : {}),
            // ถึงวันที่ = ก่อนเที่ยงคืนของวันถัดไป
            ...(to ? { lt: new Date(bangkokDayStart(to).getTime() + 86_400_000) } : {}),
          },
        }
      : {}),
  }

  const [total, users] = await Promise.all([
    db.auditLog.count({ where }),
    db.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, email: true } }),
  ])
  const totalPages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE))
  const page = Math.min(parsePage(sp.page), totalPages)

  const logs = await db.auditLog.findMany({
    where,
    orderBy: { id: "desc" },
    skip: (page - 1) * AUDIT_PAGE_SIZE,
    take: AUDIT_PAGE_SIZE,
    select: {
      id: true,
      action: true,
      entity: true,
      entityId: true,
      detail: true,
      createdAt: true,
      user: { select: { name: true, email: true } },
    },
  })

  const start = total === 0 ? 0 : (page - 1) * AUDIT_PAGE_SIZE + 1
  const end = Math.min(page * AUDIT_PAGE_SIZE, total)
  const filterParams = { user: userId, action, entity, id: entityId, from, to }

  return (
    <>
      <PageHeader
        icon={History}
        title="ประวัติการใช้งาน"
        description="ใครเพิ่ม แก้ไข ลบ เปิดดู หรือพิมพ์ข้อมูลอะไร เมื่อไหร่ (บันทึกตาม PDPA แก้ไขหรือลบไม่ได้)"
      />

      <Card>
        <CardContent>
          <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Field>
              <FieldLabel htmlFor="audit-user">ผู้ใช้</FieldLabel>
              <NativeSelect id="audit-user" name="user" defaultValue={userId} className="w-full">
                <NativeSelectOption value="">ทุกคน</NativeSelectOption>
                {users.map((u) => (
                  <NativeSelectOption key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="audit-action">การกระทำ</FieldLabel>
              <NativeSelect id="audit-action" name="action" defaultValue={action} className="w-full">
                <NativeSelectOption value="">ทั้งหมด</NativeSelectOption>
                {Object.entries(ACTION_LABELS).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="audit-entity">ข้อมูล</FieldLabel>
              <NativeSelect id="audit-entity" name="entity" defaultValue={entity} className="w-full">
                <NativeSelectOption value="">ทั้งหมด</NativeSelectOption>
                {Object.entries(ENTITY_LABELS).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="audit-id">เลขที่ข้อมูล</FieldLabel>
              <Input id="audit-id" name="id" defaultValue={entityId} placeholder="เช่น 12" maxLength={64} />
            </Field>
            <Field>
              <FieldLabel htmlFor="audit-from">ตั้งแต่วันที่</FieldLabel>
              <Input id="audit-from" name="from" type="date" defaultValue={from} />
            </Field>
            <Field>
              <FieldLabel htmlFor="audit-to">ถึงวันที่</FieldLabel>
              <Input id="audit-to" name="to" type="date" defaultValue={to} />
            </Field>
            <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-3 xl:col-span-6">
              <button type="submit" className={buttonVariants()}>
                <Search />
                แสดงรายการ
              </button>
              <Link href="/settings/audit-log" className={buttonVariants({ variant: "outline" })}>
                ล้างตัวกรอง
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">เวลา</TableHead>
                <TableHead>ผู้ใช้</TableHead>
                <TableHead>การกระทำ</TableHead>
                <TableHead>ข้อมูล</TableHead>
                <TableHead className="hidden lg:table-cell">รายละเอียด</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    ไม่พบประวัติตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              )}
              {logs.map((log) => {
                const href = entityHref(log.entity, log.entityId)
                const entityLabel = ENTITY_LABELS[log.entity] ?? log.entity
                const detail = formatDetail(log.detail)
                return (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                      {timeFormatter.format(log.createdAt)}
                    </TableCell>
                    <TableCell className="max-w-48 whitespace-normal">
                      {log.user ? (
                        <>
                          <p className="truncate font-medium">{log.user.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{log.user.email}</p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">(ไม่ทราบผู้ใช้)</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {ACTION_LABELS[log.action as AuditAction] ?? log.action}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {entityLabel}
                      {log.entityId &&
                        (href ? (
                          <>
                            {" "}
                            <Link href={href} prefetch={false} className="text-primary hover:underline">
                              #{log.entityId}
                            </Link>
                          </>
                        ) : (
                          <span className="text-muted-foreground"> #{log.entityId}</span>
                        ))}
                      {/* จอเล็กซ่อนคอลัมน์รายละเอียด จึงแสดงใต้ชื่อข้อมูลแทน */}
                      {detail && <p className="text-xs break-all text-muted-foreground lg:hidden">{detail}</p>}
                    </TableCell>
                    <TableCell className="hidden max-w-80 text-xs break-all whitespace-normal text-muted-foreground lg:table-cell">
                      {detail || "-"}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {total > 0
                ? `แสดง ${start.toLocaleString("th-TH")}–${end.toLocaleString("th-TH")} จากทั้งหมด ${total.toLocaleString("th-TH")} รายการ`
                : "ทั้งหมด 0 รายการ"}
            </p>
            <Pagination page={page} totalPages={totalPages} basePath="/settings/audit-log" searchParams={filterParams} />
          </div>
        </CardContent>
      </Card>
    </>
  )
}
