"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

const STEPS = [
  { id: "documents", title: "อัปโหลดเอกสาร", description: "และเริ่มกรอกข้อมูล" },
  { id: "basic", title: "กรอกข้อมูล", description: "ประวัติผู้สมัคร" },
  { id: "declaration", title: "ตรวจสอบและบันทึก", description: "ทบทวนข้อมูลก่อนส่ง" },
] as const

export function PublicApplicationSteps() {
  const [activeStep, setActiveStep] = useState<(typeof STEPS)[number]["id"]>("documents")

  useEffect(() => {
    const visible = new Map<string, boolean>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting)
        const currentStep = STEPS.find((step) => visible.get(step.id))
        if (currentStep) setActiveStep(currentStep.id)
      },
      { rootMargin: "-15% 0px -65% 0px" },
    )

    for (const step of STEPS) {
      const section = document.getElementById(step.id)
      if (section) observer.observe(section)
    }

    return () => observer.disconnect()
  }, [])

  return (
    <nav
      aria-label="ขั้นตอนการสมัคร"
      className="rounded-xl border border-brand-navy bg-brand-navy p-3 text-primary-foreground shadow-xs"
    >
      <h2 className="mb-3 px-1 text-sm font-bold">ขั้นตอนการสมัคร</h2>
      <ol className="grid grid-cols-3 gap-1.5 lg:grid-cols-1 lg:gap-2">
        {STEPS.map((step, index) => {
          const isActive = activeStep === step.id
          return (
            <li key={step.id} className="min-w-0">
              <a
                href={`#${step.id}`}
                onClick={() => setActiveStep(step.id)}
                aria-current={isActive ? "step" : undefined}
                className={cn(
                  "flex h-full min-w-0 items-center gap-2 rounded-lg border p-2 transition-colors sm:gap-3 sm:p-3",
                  isActive
                    ? "border-brand-orange bg-brand-orange text-primary-foreground"
                    : "border-transparent text-primary-foreground/80 hover:bg-primary-foreground/10 hover:text-primary-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold sm:size-8",
                    isActive
                      ? "bg-primary-foreground text-brand-orange"
                      : "bg-primary-foreground/10 text-primary-foreground",
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-[0.7rem] leading-tight font-semibold sm:text-sm">{step.title}</span>
                  <span className="mt-1 hidden text-xs leading-tight sm:block">{step.description}</span>
                </span>
              </a>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 hidden border-t border-primary-foreground/20 pt-3 text-xs leading-relaxed text-primary-foreground/75 lg:block">
        กรอกข้อมูลต่อเนื่องในหน้านี้ แล้วกดปุ่มบันทึกที่ด้านล่าง
      </p>
    </nav>
  )
}
