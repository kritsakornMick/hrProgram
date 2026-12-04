/**
 * ตัวจำกัดงานหนัก (เช่น OCR) ให้ทำพร้อมกันได้ไม่เกิน maxActive งาน
 * - งานที่เกินจะรอคิวได้ไม่เกิน maxWaiting งาน ถ้าคิวเต็มจะปฏิเสธทันที (ไม่ให้คำขอค้างกิน RAM ไปเรื่อยๆ)
 * - งานที่รอนานเกิน maxWaitMs จะถูกถอดออกจากคิวแล้วปฏิเสธ (ผู้ใช้ได้ข้อความแทนการรอไม่รู้จบ)
 */
export class JobLimiterBusyError extends Error {
  constructor(readonly reason: "queue-full" | "wait-timeout") {
    super(reason === "queue-full" ? "Job queue is full" : "Timed out waiting for a job slot")
    this.name = "JobLimiterBusyError"
  }
}

export type JobLimiterOptions = {
  maxActive: number
  maxWaiting: number
  maxWaitMs: number
}

export type JobLimiter = {
  run<T>(task: () => Promise<T>): Promise<T>
  stats(): { active: number; waiting: number }
}

export function createJobLimiter(options: JobLimiterOptions): JobLimiter {
  const maxActive = Math.max(1, Math.floor(options.maxActive))
  const maxWaiting = Math.max(0, Math.floor(options.maxWaiting))
  let active = 0
  const waiting: Array<{ start: () => void }> = []

  function acquire(): Promise<void> {
    if (active < maxActive) {
      active += 1
      return Promise.resolve()
    }
    if (waiting.length >= maxWaiting) return Promise.reject(new JobLimiterBusyError("queue-full"))

    return new Promise<void>((resolve, reject) => {
      const entry = {
        start: () => {
          clearTimeout(timer)
          active += 1
          resolve()
        },
      }
      const timer = setTimeout(() => {
        const index = waiting.indexOf(entry)
        if (index >= 0) waiting.splice(index, 1)
        reject(new JobLimiterBusyError("wait-timeout"))
      }, options.maxWaitMs)
      waiting.push(entry)
    })
  }

  function release() {
    active = Math.max(0, active - 1)
    waiting.shift()?.start()
  }

  return {
    async run(task) {
      await acquire()
      try {
        return await task()
      } finally {
        release()
      }
    },
    stats: () => ({ active, waiting: waiting.length }),
  }
}
