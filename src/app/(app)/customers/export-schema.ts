import { z } from "zod"
import { requiredDate } from "@/lib/validators"

/** เลือกช่วงวันที่จากวันไหนของสัญญา */
export const CUSTOMER_EXPORT_DATE_FIELDS = [
  { value: "startDate", label: "วันเริ่มงาน" },
  { value: "endDate", label: "วันสิ้นสุดงาน" },
] as const

/** เงื่อนไขส่งออกหน่วยงานลูกค้าเป็น Excel (วันที่เป็น YYYY-MM-DD จึงเทียบก่อน/หลังเป็นข้อความได้) */
export const customerExportSchema = z
  .object({
    dateField: z.enum(["startDate", "endDate"], "กรุณาเลือกว่าจะนับจากวันไหน"),
    from: requiredDate("วันที่เริ่มต้น"),
    to: requiredDate("วันที่สิ้นสุด"),
  })
  .refine((value) => value.from <= value.to, {
    path: ["to"],
    message: "วันที่สิ้นสุดต้องไม่มาก่อนวันที่เริ่มต้น",
  })

export type CustomerExportInput = z.infer<typeof customerExportSchema>
