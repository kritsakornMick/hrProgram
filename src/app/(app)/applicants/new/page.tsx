import type { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = { title: "ใบสมัครงาน" }

export default function NewApplicantPage() {
  redirect("/applicants")
}
