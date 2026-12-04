const requestsByKey = new Map<string, { timestamps: number[]; expiresAt: number }>()
const MAX_RATE_LIMIT_KEYS = 10_000
let nextExpiry = Infinity

export function takeRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const cutoff = now - windowMs
  const entry = requestsByKey.get(key)
  const recentRequests = (entry?.timestamps ?? []).filter((timestamp) => timestamp > cutoff)
  if (recentRequests.length >= limit) return false

  if (!entry && requestsByKey.size >= MAX_RATE_LIMIT_KEYS) {
    // ตรวจวันหมดอายุของแต่ละ key เพราะ OCR และการส่งใบสมัครใช้คนละช่วงเวลา
    if (nextExpiry <= now) {
      nextExpiry = Infinity
      for (const [entryKey, { expiresAt }] of requestsByKey) {
        if (expiresAt <= now) requestsByKey.delete(entryKey)
        else nextExpiry = Math.min(nextExpiry, expiresAt)
      }
    }
    if (requestsByKey.size >= MAX_RATE_LIMIT_KEYS) {
      const oldest = requestsByKey.keys().next()
      if (!oldest.done) requestsByKey.delete(oldest.value)
    }
  }

  recentRequests.push(now)
  const expiresAt = now + windowMs
  requestsByKey.set(key, { timestamps: recentRequests, expiresAt })
  nextExpiry = Math.min(nextExpiry, expiresAt)
  return true
}
