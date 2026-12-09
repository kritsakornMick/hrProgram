import { afterEach, describe, expect, it, vi } from "vitest"
import { createJobLimiter, JobLimiterBusyError } from "./job-limiter"

/** งานปลอมที่ค้างไว้จนกว่าจะสั่ง finish() */
function controllableTask<T>(value: T) {
  let finish!: () => void
  let started = false
  const done = new Promise<void>((resolve) => {
    finish = resolve
  })
  const task = async () => {
    started = true
    await done
    return value
  }
  return { task, finish, isStarted: () => started }
}

/** ให้ promise ที่ค้างอยู่ได้ทำงานต่อ (microtask) */
const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

afterEach(() => {
  vi.useRealTimers()
})

describe("createJobLimiter", () => {
  it("runs at most maxActive jobs at once and starts waiting jobs in order", async () => {
    const limiter = createJobLimiter({ maxActive: 2, maxWaiting: 5, maxWaitMs: 60_000 })
    const jobs = [controllableTask(1), controllableTask(2), controllableTask(3), controllableTask(4)]
    const results = jobs.map((job) => limiter.run(job.task))
    await flush()

    expect(jobs.map((job) => job.isStarted())).toEqual([true, true, false, false])
    expect(limiter.stats()).toEqual({ active: 2, waiting: 2 })

    jobs[0].finish()
    await flush()
    expect(jobs.map((job) => job.isStarted())).toEqual([true, true, true, false])

    jobs[1].finish()
    jobs[2].finish()
    await flush()
    jobs[3].finish()

    await expect(Promise.all(results)).resolves.toEqual([1, 2, 3, 4])
    expect(limiter.stats()).toEqual({ active: 0, waiting: 0 })
  })

  it("reserves a slot for staff and starts the next eligible job when a slot frees up", async () => {
    const limiter = createJobLimiter({ maxActive: 2, maxActivePublic: 1, maxWaiting: 4, maxWaitMs: 60_000 })
    const publicRunning = controllableTask("public first")
    const publicWaiting = controllableTask("public second")
    const staffRunning = controllableTask("staff first")
    const staffWaiting = controllableTask("staff second")

    const first = limiter.run(publicRunning.task, "public")
    const second = limiter.run(publicWaiting.task, "public")
    await flush()
    expect(publicRunning.isStarted()).toBe(true)
    expect(publicWaiting.isStarted()).toBe(false)
    expect(limiter.stats()).toEqual({ active: 1, waiting: 1 })

    const third = limiter.run(staffRunning.task, "staff")
    const fourth = limiter.run(staffWaiting.task, "staff")
    await flush()
    expect(staffRunning.isStarted()).toBe(true)
    expect(staffWaiting.isStarted()).toBe(false)

    staffRunning.finish()
    await third
    await flush()
    expect(staffWaiting.isStarted()).toBe(true)
    expect(publicWaiting.isStarted()).toBe(false)

    publicRunning.finish()
    await first
    await flush()
    expect(publicWaiting.isStarted()).toBe(true)
    publicWaiting.finish()
    staffWaiting.finish()
    await expect(Promise.all([second, fourth])).resolves.toEqual(["public second", "staff second"])
  })

  it("reserves a waiting slot for staff when public jobs reach their waiting limit", async () => {
    const limiter = createJobLimiter({
      maxActive: 2, maxActivePublic: 1, maxWaiting: 4, maxWaitingPublic: 3, maxWaitMs: 60_000,
    })
    const publicJobs = [1, 2, 3, 4, 5].map(controllableTask)
    const staffFirst = controllableTask("staff first")
    const staffSecond = controllableTask("staff second")
    const publicResults = publicJobs.map((job) => limiter.run(job.task, "public"))
    const [staffFirstResult, staffSecondResult] = [staffFirst, staffSecond].map((job) => limiter.run(job.task, "staff"))
    const results = Promise.allSettled([...publicResults, staffFirstResult, staffSecondResult])

    await expect(publicResults[4]).rejects.toBeInstanceOf(JobLimiterBusyError)
    await expect(publicResults[4]).rejects.toMatchObject({ reason: "queue-full" })
    await flush()
    expect(publicJobs.map((job) => job.isStarted())).toEqual([true, false, false, false, false])
    expect(staffFirst.isStarted()).toBe(true)
    expect(staffSecond.isStarted()).toBe(false)
    expect(limiter.stats()).toEqual({ active: 2, waiting: 4 })

    staffFirst.finish()
    await expect(staffFirstResult).resolves.toBe("staff first")
    await flush()
    expect(staffSecond.isStarted()).toBe(true)
    expect(publicJobs[1].isStarted()).toBe(false)
    staffSecond.finish()
    await expect(staffSecondResult).resolves.toBe("staff second")

    publicJobs[0].finish()
    await publicResults[0]
    await flush()
    expect(publicJobs[1].isStarted()).toBe(true)
    const retry = limiter.run(publicJobs[4].task, "public")
    expect(limiter.stats()).toEqual({ active: 1, waiting: 3 })

    for (const job of publicJobs.slice(1)) {
      job.finish()
    }
    await expect(retry).resolves.toBe(5)
    const settled = await results
    expect(settled.slice(0, 4)).toEqual([1, 2, 3, 4].map((value) => ({ status: "fulfilled", value })))
    expect(limiter.stats()).toEqual({ active: 0, waiting: 0 })
  })

  it("restores the public waiting quota when a queued job times out", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const limiter = createJobLimiter({
      maxActive: 2, maxActivePublic: 1, maxWaiting: 4, maxWaitingPublic: 1, maxWaitMs: 1_000,
    })
    const running = controllableTask("running")
    const first = limiter.run(running.task, "public")
    const expiredTask = vi.fn(async () => "expired")
    const expired = expect(limiter.run(expiredTask, "public")).rejects.toMatchObject({ reason: "wait-timeout" })

    await expect(limiter.run(async () => "rejected", "public")).rejects.toMatchObject({ reason: "queue-full" })
    await vi.advanceTimersByTimeAsync(1_000)
    await expired
    expect(expiredTask).not.toHaveBeenCalled()
    expect(limiter.stats()).toEqual({ active: 1, waiting: 0 })

    const replacement = limiter.run(async () => "replacement", "public")
    expect(limiter.stats()).toEqual({ active: 1, waiting: 1 })
    running.finish()
    await expect(first).resolves.toBe("running")
    await expect(replacement).resolves.toBe("replacement")
    expect(limiter.stats()).toEqual({ active: 0, waiting: 0 })
  })

  it("rejects immediately when the waiting queue is full", async () => {
    const limiter = createJobLimiter({ maxActive: 1, maxWaiting: 1, maxWaitMs: 60_000 })
    const running = controllableTask("a")
    const queued = controllableTask("b")
    const first = limiter.run(running.task)
    const second = limiter.run(queued.task)

    const rejected = limiter.run(async () => "c")
    await expect(rejected).rejects.toBeInstanceOf(JobLimiterBusyError)
    await expect(rejected).rejects.toMatchObject({ reason: "queue-full" })

    running.finish()
    await flush()
    queued.finish()
    await expect(Promise.all([first, second])).resolves.toEqual(["a", "b"])
  })

  it("drops a waiting job after maxWaitMs and keeps the slot count correct", async () => {
    vi.useFakeTimers()
    const limiter = createJobLimiter({ maxActive: 1, maxWaiting: 2, maxWaitMs: 1_000 })
    const running = controllableTask("a")
    const first = limiter.run(running.task)
    const waitingTask = vi.fn(async () => "never")
    const timedOut = limiter.run(waitingTask)
    const timedOutResult = expect(timedOut).rejects.toMatchObject({ reason: "wait-timeout" })

    await vi.advanceTimersByTimeAsync(1_000)
    await timedOutResult
    expect(waitingTask).not.toHaveBeenCalled()
    expect(limiter.stats()).toEqual({ active: 1, waiting: 0 })

    running.finish()
    await expect(first).resolves.toBe("a")
    await expect(limiter.run(async () => "next")).resolves.toBe("next")
    expect(limiter.stats()).toEqual({ active: 0, waiting: 0 })
  })

  it("releases the slot when a job throws", async () => {
    const limiter = createJobLimiter({ maxActive: 1, maxWaiting: 0, maxWaitMs: 1_000 })
    await expect(
      limiter.run(async () => {
        throw new Error("boom")
      }),
    ).rejects.toThrow("boom")
    await expect(limiter.run(async () => "ok")).resolves.toBe("ok")
  })
})
