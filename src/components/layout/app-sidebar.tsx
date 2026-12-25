"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronRight, Home } from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import { filterMenuGroups, MENU, type MenuItem } from "@/lib/menu"

/** เมนูที่เลือกอยู่: พื้นส้มไล่สี + เงา */
const ACTIVE = "data-active:bg-linear-to-r data-active:from-brand-orange data-active:to-brand-orange-dark data-active:text-sidebar-primary-foreground data-active:shadow-md"

/**
 * เมนูซ้าย สร้างจาก MENU ใน src/lib/menu.ts (ไม่ต้องแก้ไฟล์นี้เวลาเพิ่มหน้า)
 * visibleHrefs = เมนูที่ผู้ใช้เห็นตามฝ่าย/สิทธิ์ (คำนวณฝั่ง server ใน layout)
 */
export function AppSidebar({ visibleHrefs }: { visibleHrefs: MenuItem["href"][] }) {
  const pathname = usePathname()
  // เมนูที่ตรงที่สุดเมนูเดียว: /customers/tor/3 เลือก "ไฟล์ TOR" ไม่ใช่ "หน่วยงานลูกค้า" ด้วย
  const activeHref = visibleHrefs
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0]
  const isActive = (href: string) => href === activeHref
  const groups = filterMenuGroups(MENU, visibleHrefs)

  return (
    <Sidebar
      variant="sidebar"
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]! p-0 pr-0 *:data-[slot=sidebar-inner]:h-full *:data-[slot=sidebar-inner]:overflow-hidden *:data-[slot=sidebar-inner]:rounded-none *:data-[slot=sidebar-inner]:bg-linear-to-b *:data-[slot=sidebar-inner]:from-brand-green-dark *:data-[slot=sidebar-inner]:to-sidebar *:data-[slot=sidebar-inner]:shadow-none *:data-[slot=sidebar-inner]:ring-0"
    >
      <SidebarContent className="relative py-4">
        <SidebarGroup className="relative z-10 px-3">
          <SidebarMenu className="gap-1.5">
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                isActive={pathname === "/"}
                render={<Link href="/" />}
                className={`rounded-xl px-3 [&_svg]:size-6 ${ACTIVE}`}
              >
                <Home />
                <span className="font-heading text-base">หน้าหลัก</span>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {groups.map((group) => {
              const groupActive = group.items.some((i) => isActive(i.href))
              return (
                <SidebarMenuItem key={group.key}>
                  <details className="group/collapsible" open={groupActive || undefined}>
                    <summary className="list-none [&::-webkit-details-marker]:hidden">
                      <SidebarMenuButton
                        size="lg"
                        render={<div role="button" />}
                        className="h-auto min-h-12 rounded-xl px-3 py-2 [&_svg]:size-6 [&>span:last-child]:whitespace-normal"
                      >
                        <group.icon />
                        <span className="flex-1 font-heading text-base leading-snug">{group.title}</span>
                        <ChevronRight className="size-4! opacity-80 transition-transform group-open/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </summary>
                    <SidebarMenuSub className="my-1 border-sidebar-border">
                      {group.items.map((item) => (
                        <SidebarMenuSubItem key={item.href}>
                          <SidebarMenuSubButton
                            isActive={isActive(item.href)}
                            render={<Link href={item.href} />}
                            className={`h-auto min-h-8 rounded-lg py-1.5 text-sidebar-foreground/90 ${ACTIVE}`}
                          >
                            <span className="whitespace-normal">{item.title}</span>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </details>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}