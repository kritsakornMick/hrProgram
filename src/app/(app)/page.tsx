import {
  CalendarClock,
  FileClock,
  FilePlus2,
  Hourglass,
  Search,
  UserPlus,
  UsersRound,
} from "lucide-react"
import Link from "next/link"
import { MenuGroupCard } from "@/components/dashboard/menu-group-card"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { StatCard } from "@/components/dashboard/stat-card"
import { TaskList } from "@/components/dashboard/task-list"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { CONTRACT_EXPIRY_WINDOW_DAYS } from "@/lib/contract-expiry"
import { getDashboardStats } from "@/lib/dashboard"
import { formatThaiDate } from "@/lib/dates"
import { filterMenuGroups, MENU, type MenuHref, visibleMenuHrefs } from "@/lib/menu"
import { requireUser } from "@/lib/session"
import { SITE } from "@/lib/site"
import { cn } from "@/lib/utils"

export default async function DashboardPage() {
  const user = await requireUser()
  const stats = await getDashboardStats()
  const visible = visibleMenuHrefs(user)
  const groups = filterMenuGroups(
    MENU.filter((g) => g.key !== "settings"),
    visible,
  )
  const canSee = (href: MenuHref) => visible.includes(href)

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_290px]">
      <div className="min-w-0 space-y-6">
        <div className="flex items-center gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-tint-green text-primary sm:size-16">
            <UsersRound className="size-8 sm:size-10" strokeWidth={2.25} />
          </span>
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-semibold text-brand-green-dark sm:text-3xl">
              ระบบบริหารงานบุคคล (HR)
            </h1>
            <p className="font-heading text-foreground/80">
              สวัสดีคุณ{user.name} ยินดีต้อนรับสู่{SITE.systemName} {SITE.companyName}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {canSee("/applicants") && (
            <StatCard icon={UserPlus} label="ผู้สมัครใหม่ (เดือนนี้)" value={stats.newApplicants} unit="คน" tone="green" />
          )}
          {canSee("/document-checks") && (
            <StatCard icon={FileClock} label="เอกสารรอตรวจ" value={stats.pendingDocumentChecks} unit="รายการ" tone="orange" />
          )}
          {canSee("/interviews") && (
            <>
              <StatCard icon={CalendarClock} label="นัดสัมภาษณ์วันนี้" value={stats.interviewsToday} unit="คน" tone="blue" />
              <StatCard icon={Hourglass} label="ใกล้ครบทดลองงาน" value={stats.probationEndingSoon} unit="คน" tone="purple" />
            </>
          )}
          {canSee("/customers") && (
            <StatCard
              icon={FileClock}
              label={`สัญญาใกล้หมด (${CONTRACT_EXPIRY_WINDOW_DAYS} วัน)`}
              value={stats.contractsEndingSoon}
              unit="สัญญา"
              tone="pink"
            />
          )}
        </div>

        {canSee("/customers") && stats.expiringContracts.length > 0 && (
          <Card className="border-destructive/30">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">
                หน่วยงานลูกค้าที่สัญญาใกล้หมด / เลยกำหนด
              </CardTitle>
              <Link
                href={`/customers?expiring=${CONTRACT_EXPIRY_WINDOW_DAYS}`}
                className="text-sm font-medium text-primary hover:underline"
              >
                ดูทั้งหมด
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {stats.expiringContracts.map((item) => {
                const isOverdue = item.alert.kind === "overdue"
                return (
                  <Link
                    key={item.id}
                    href={`/customers?expiring=${CONTRACT_EXPIRY_WINDOW_DAYS}`}
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-l-4 px-3 py-2.5 text-sm transition-colors",
                      isOverdue
                        ? "border-l-destructive bg-destructive/5 hover:bg-destructive/10"
                        : "border-l-amber-500 bg-amber-500/5 hover:bg-amber-500/10",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">{item.name}</div>
                      <div className="text-xs text-muted-foreground">
                        หมดสัญญา {formatThaiDate(item.endDate)}
                      </div>
                    </div>
                    <Badge
                      variant={isOverdue ? "destructive" : "secondary"}
                      className={cn(
                        "shrink-0 font-medium",
                        isOverdue
                          ? "bg-destructive text-destructive-foreground"
                          : "bg-amber-500/15 text-amber-900 dark:text-amber-200",
                      )}
                    >
                      {item.alert.label}
                    </Badge>
                  </Link>
                )
              })}
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,12.5rem),1fr))] gap-4">
          {groups.map((g) => (
            <MenuGroupCard key={g.key} group={g} />
          ))}
        </div>
      </div>

      <aside className="space-y-6">
        <TaskList
          tasks={(
            [
              { label: "เอกสารสมัครงานรอตรวจสอบ", count: stats.pendingDocumentChecks, href: "/document-checks", menuHref: "/document-checks" },
              { label: "นัดสัมภาษณ์งานวันนี้", count: stats.interviewsToday, href: "/interviews", menuHref: "/interviews" },
              { label: "ทดลองงานใกล้ครบกำหนด", count: stats.probationEndingSoon, href: "/interviews", menuHref: "/interviews" },
              {
                label: `สัญญาลูกค้าใกล้หมดอายุ (${CONTRACT_EXPIRY_WINDOW_DAYS} วัน)`,
                count: stats.contractsEndingSoon,
                href: `/customers?expiring=${CONTRACT_EXPIRY_WINDOW_DAYS}`,
                menuHref: "/customers",
              },
            ] satisfies { label: string; count: number; href: string; menuHref: MenuHref }[]
          )
            .filter((task) => canSee(task.menuHref))
            .map(({ label, count, href }) => ({ label, count, href }))}
        />
        {canSee("/applicants") && (
          <QuickActions
            actions={[
              { label: "เพิ่มผู้สมัครใหม่", href: "/applicants", icon: UserPlus },
              { label: "สร้างใบสมัครงาน", href: "/applicants", icon: FilePlus2 },
              { label: "ค้นหาผู้สมัคร", href: "/applicants", icon: Search },
            ]}
          />
        )}
      </aside>
    </div>
  )
}