/**
 * ตัวจำกัดงานหนัก (เช่น OCR) ให้ทำพร้อมกันได้ไม่เกิน maxActive งาน
 * - งานที่เกินจะรอคิวได้ไม่เกิน maxWaiting งาน ถ้าคิวเต็มจะปฏิเสธทันที (ไม่ให้คำขอค้างกิน RAM ไปเรื่อยๆ)
 * - กำหนด maxWaitingPublic เพื่อจำกัดจำนวนงานสาธารณะที่รอในคิวร่วม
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
  maxActivePublic?: number
  maxWaiting: number
  maxWaitingPublic?: number
  maxWaitMs: number
}

export type JobSource = "staff" | "public"

export type JobLimiter = {
  run<T>(task: () => Promise<T>, source?: JobSource): Promise<T>
  stats(): { active: number; waiting: number }
}

export function createJobLimiter(options: JobLimiterOptions): JobLimiter {
  const maxActive = Math.max(1, Math.floor(options.maxActive))
  const maxWaiting = Math.max(0, Math.floor(options.maxWaiting))
  const maxActivePublic = options.maxActivePublic ?? maxActive
  const maxWaitingPublic = Math.max(0, Math.floor(options.maxWaitingPublic ?? maxWaiting))
  let active = 0
  let activePublic = 0
  let waitingPublic = 0
  const waiting: Array<{ source: JobSource; start: () => void }> = []

  function canStart(source: JobSource) {
    return active < maxActive && (source === "staff" || activePublic < maxActivePublic)
  }

  function start(source: JobSource) {
    active += 1
    if (source === "public") activePublic += 1
  }

  function removeWaiting(index: number) {
    const [entry] = waiting.splice(index, 1)
    if (entry.source === "public") waitingPublic -= 1
    return entry
  }

  function acquire(source: JobSource): Promise<void> {
    if (canStart(source)) {
      start(source)
      return Promise.resolve()
    }
    if (waiting.length >= maxWaiting || (source === "public" && waitingPublic >= maxWaitingPublic)) {
      return Promise.reject(new JobLimiterBusyError("queue-full"))
    }

    return new Promise<void>((resolve, reject) => {
      const entry = {
        source,
        start: () => {
          clearTimeout(timer)
          start(source)
          resolve()
        },
      }
      const timer = setTimeout(() => {
        const index = waiting.indexOf(entry)
        if (index >= 0) removeWaiting(index)
        reject(new JobLimiterBusyError("wait-timeout"))
      }, options.maxWaitMs)
      waiting.push(entry)
      if (source === "public") waitingPublic += 1
    })
  }

  function release(source: JobSource) {
    active -= 1
    if (source === "public") activePublic -= 1
    // ให้ HR ใช้ช่องที่ว่างได้แม้งานสาธารณะที่อยู่ต้นคิวยังเริ่มไม่ได้
    const next = waiting.findIndex((entry) => canStart(entry.source))
    if (next !== -1) removeWaiting(next).start()
  }

  return {
    async run(task, source = "staff") {
      await acquire(source)
      try {
        return await task()
      } finally {
        release(source)
      }
    },
    stats: () => ({ active, waiting: waiting.length }),
  }
}
