import type { Metadata } from "next"
import { connection } from "next/server"
import Link from "next/link"
import { FileText, UserRound } from "lucide-react"
import { ApplicantForm } from "@/app/(app)/applicants/applicant-form"
import { BrandLogo } from "@/components/layout/brand-logo"
import { todayInputValue } from "@/lib/dates"
import { SITE } from "@/lib/site"
import { emptyApplicant } from "@/app/(app)/applicants/schema"

export const metadata: Metadata = {
  title: "สมัครงาน",
  description: `กรอกใบสมัครงานออนไลน์กับ${SITE.companyName}`,
  robots: { index: false, follow: false },
}

export default async function ApplyPage() {
  await connection()
  const defaultValues = { ...emptyApplicant, appliedAt: todayInputValue() }

  return (
    <main className="public-application-page min-h-screen bg-background">
      <div className="mx-auto w-full max-w-[1800px] px-4 py-4 sm:px-6 sm:py-6 lg:[--public-header-height:6rem]">
        <header className="sticky top-0 z-50 rounded-2xl bg-linear-to-r from-brand-green-dark to-sidebar p-4 text-sidebar-foreground shadow-sm sm:px-7 sm:py-5">
          <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sidebar-accent">
                <FileText className="size-6 text-brand-orange" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 className="font-heading text-lg leading-tight font-bold sm:text-2xl">กรอกข้อมูลใบสมัครงาน</h1>
                <p className="mt-1 text-xs text-sidebar-foreground/80 sm:text-sm">
                  {SITE.companyName} · กรุณากรอกข้อมูลให้ครบถ้วนเพื่อประกอบการพิจารณา
                </p>
              </div>
            </div>
            <div className="hidden sm:block sm:justify-self-center">
              <BrandLogo className="h-12 sm:h-14" />
            </div>
            <div className="flex justify-end sm:justify-self-end">
              <Link
                href="/login"
                className="inline-flex w-fit items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-3 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
              >
                <UserRound className="size-4" aria-hidden="true" />
                สำหรับเจ้าหน้าที่
              </Link>
            </div>
          </div>
        </header>

        <div className="mt-4 rounded-xl border border-brand-orange/30 bg-tint-orange p-3 text-center text-sm text-foreground sm:px-4">
          ข้อมูลที่ส่งจะเข้าสู่ระบบตรวจสอบเอกสารของฝ่ายทรัพยากรบุคคล โปรดตรวจทานข้อมูลก่อนบันทึก
        </div>

        <ApplicantForm publicMode canSaveDraft={false} defaultValues={defaultValues} />

        <footer className="mt-8 border-t pt-4 text-center text-xs text-muted-foreground">
          {SITE.companyName} · หากมีข้อสงสัย โปรดติดต่อเจ้าหน้าที่ฝ่ายทรัพยากรบุคคล
        </footer>
      </div>
    </main>
  )
}