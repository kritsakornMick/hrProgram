import { z } from "zod"
import { optionalDateInput, optionalIdString, optionalText, requiredText } from "@/lib/validators"

/** จำนวนพนักงานสูงสุดต่อหน่วยงาน (รวมคนที่สิ้นสุดแล้ว) */
export const MAX_CUSTOMER_WORKERS = 300

/** พนักงานประจำหน่วยงาน 1 คน พร้อมอุปกรณ์ที่แจก (interviewId ว่าง = พิมพ์ชื่อเอง) */
const customerWorkerSchema = z.object({
  id: z.number().optional(),
  interviewId: optionalIdString("รายการสัมภาษณ์ไม่ถูกต้อง"),
  name: requiredText("ชื่อพนักงาน", 150),
  position: optionalText(150),
  startDate: optionalDateInput,
  endDate: optionalDateInput,
  equipment: optionalText(500),
  note: optionalText(300),
})

/** ข้อมูลหน่วยงานที่ HR กรอกเองมีแค่รายชื่อพนักงาน ที่เหลือมาจากระบบการตลาด (ดู sync-schema.ts) */
export const customerWorkersSchema = z
  .object({
    workers: z.array(customerWorkerSchema).max(MAX_CUSTOMER_WORKERS, `พนักงานได้ไม่เกิน ${MAX_CUSTOMER_WORKERS} คน`),
  })
  .superRefine((data, ctx) => {
    const seenInterviewIds = new Set<string>()
    const seenNames = new Set<string>()
    data.workers.forEach((worker, index) => {
      if (worker.startDate && worker.endDate && worker.endDate < worker.startDate) {
        ctx.addIssue({
          code: "custom",
          path: ["workers", index, "endDate"],
          message: "วันสิ้นสุดต้องไม่ก่อนวันเริ่มงาน",
        })
      }
      const name = worker.name.toLowerCase()
      const isDuplicate =
        (worker.interviewId !== "" && seenInterviewIds.has(worker.interviewId)) || (name !== "" && seenNames.has(name))
      if (isDuplicate) {
        ctx.addIssue({
          code: "custom",
          path: ["workers", index, "name"],
          message: "มีพนักงานคนนี้ในหน่วยงานแล้ว",
        })
      }
      if (worker.interviewId) seenInterviewIds.add(worker.interviewId)
      if (name) seenNames.add(name)
    })
  })

/**
 * เวอร์ชันของรายชื่อทั้งชุด เปลี่ยนเมื่อมีคนเพิ่ม แก้ หรือลบ ใช้กันบันทึกทับกัน
 * ต้องเทียบทั้งชุด เพราะเทียบทีละคนจะไม่เห็นคนที่อีกแท็บเพิ่มหรือลบไป
 */
export function workersVersion(workers: { id: number; updatedAt: Date }[]) {
  return workers
    .map((worker) => `${worker.id}-${worker.updatedAt.getTime()}`)
    .sort()
    .join()
}

export type CustomerWorkerInput = z.infer<typeof customerWorkerSchema>
export type CustomerWorkersInput = z.infer<typeof customerWorkersSchema>

export const emptyCustomerWorker: CustomerWorkerInput = {
  interviewId: "",
  name: "",
  position: "",
  startDate: "",
  endDate: "",
  equipment: "",
  note: "",
}
