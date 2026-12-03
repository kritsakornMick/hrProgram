import { SidebarTrigger } from "@/components/ui/sidebar"
import { ROLE_LABELS } from "@/lib/permissions"
import type { CurrentUser } from "@/lib/session"
import { SITE } from "@/lib/site"
import { BrandLogo } from "./brand-logo"
import { HeaderClock } from "./header-clock"
import { UserMenu } from "./user-menu"

export function AppHeader({ user }: { user: CurrentUser }) {
  return (
    <header className="sticky top-0 z-50 h-(--header-height) overflow-hidden bg-card shadow-xs">
      <div className="relative z-10 flex h-full items-center gap-3 px-3 sm:gap-5 sm:px-6">
        <SidebarTrigger className="md:hidden" />
        <BrandLogo className="h-9 shrink-0 sm:h-12 lg:h-16" />
        <div className="hidden h-12 w-px bg-border sm:block" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-sm font-semibold text-brand-green-dark sm:text-lg xl:text-2xl">
            {SITE.systemName} <span className="hidden lg:inline">({SITE.systemNameEn})</span>
          </p>
          <p className="truncate font-heading text-xs font-medium text-brand-orange sm:text-base xl:text-xl">
            {SITE.companyName}
          </p>
        </div>
        <div className="hidden lg:block">
          <HeaderClock />
        </div>
        <div className="hidden h-12 w-px bg-border lg:block" />
        <UserMenu name={user.name} roleLabel={ROLE_LABELS[user.role]} />
      </div>
    </header>
  )
}
