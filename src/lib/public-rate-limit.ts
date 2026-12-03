const requestsByKey = new Map<string, number[]>()
const MAX_RATE_LIMIT_KEYS = 10_000

export function takeRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const cutoff = now - windowMs
  const recentRequests = (requestsByKey.get(key) ?? []).filter((timestamp) => timestamp > cutoff)

  if (recentRequests.length >= limit) {
    requestsByKey.set(key, recentRequests)
    return false
  }

  if (!requestsByKey.has(key) && requestsByKey.size >= MAX_RATE_LIMIT_KEYS) {
    for (const [entryKey, timestamps] of requestsByKey) {
      const activeRequests = timestamps.filter((timestamp) => timestamp > cutoff)
      if (activeRequests.length === 0) requestsByKey.delete(entryKey)
      else requestsByKey.set(entryKey, activeRequests)
    }
    if (requestsByKey.size >= MAX_RATE_LIMIT_KEYS) return false
  }

  recentRequests.push(now)
  requestsByKey.set(key, recentRequests)
  return true
}
