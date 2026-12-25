"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Search } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { useForm } from "react-hook-form"
import { DateField, SelectField, TextField } from "@/components/form/fields"
import { Button } from "@/components/ui/button"
import {
  CUSTOMER_CONTRACT_FILTERS,
  CUSTOMER_DATE_FIELDS,
  customerFilterParams,
  customerFilterSchema,
  type CustomerFilterInput,
  type CustomerFilters,
} from "./filter-schema"

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
].map((label, index) => ({ value: String(index + 1), label }))

/** แถบตัวกรองของหน้ารายการ กด "กรอง" แล้วเก็บเงื่อนไขไว้ใน URL */
export function CustomerFilterForm({ filters, yearOptions }: { filters: CustomerFilters; yearOptions: string[] }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const { expiring, ...defaultValues } = filters
  const form = useForm<CustomerFilterInput>({ resolver: zodResolver(customerFilterSchema), defaultValues })

  const onSubmit = form.handleSubmit((values) => {
    const query = new URLSearchParams(customerFilterParams({ ...values, expiring })).toString()
    startTransition(() => router.push(query ? `/customers?${query}` : "/customers"))
  })

  return (
    <form onSubmit={onSubmit} noValidate className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <TextField
        control={form.control}
        name="q"
        label="ค้นหา"
        placeholder="ชื่อหน่วยงาน ชื่องาน หรือบริษัท"
      />
      <SelectField
        control={form.control}
        name="contract"
        label="สถานะสัญญา"
        options={CUSTOMER_CONTRACT_FILTERS}
        placeholder="ทุกสถานะ"
      />
      <SelectField control={form.control} name="year" label="ปีที่ได้งาน" options={yearOptions} placeholder="ทุกปี" />
      <SelectField control={form.control} name="month" label="เดือนที่ได้งาน" options={THAI_MONTHS} placeholder="ทุกเดือน" />
      <SelectField control={form.control} name="dateField" label="กรองตามวันที่" options={CUSTOMER_DATE_FIELDS} />
      <DateField control={form.control} name="from" label="ตั้งแต่วันที่" />
      <DateField control={form.control} name="to" label="ถึงวันที่" />
      <Button type="submit" disabled={pending} className="w-full sm:self-end">
        {pending ? <Loader2 className="animate-spin" /> : <Search />}
        กรอง
      </Button>
    </form>
  )
}
