import { periodOf, type DateRange } from './range.ts'

/** email-gateway deletes a request this long after it arrived. */
const RETENTION_MS = 180 * 24 * 60 * 60 * 1000

type Sortable = {
  receivedAt: string
  verdict: 'legit' | 'spam' | 'marketing'
  delivered: boolean
}

/**
 * The gateway still delivers a doubtful spam or marketing verdict, so a delivered request is with
 * the broker whatever it was judged. Only an undelivered one with such a verdict was filtered.
 */
export function isGenuine({ delivered, verdict }: Sortable): boolean {
  return delivered || verdict === 'legit'
}

/** Splits the gateway's rows into the range's genuine and filtered ones, newest first. */
export function splitRequests<T extends Sortable>(range: DateRange, requests: T[]) {
  const current: T[] = []
  const filtered: T[] = []
  let previousCount = 0
  for (const request of requests) {
    const period = periodOf(range, new Date(request.receivedAt).getTime())
    if (period === 'previous' && isGenuine(request)) previousCount += 1
    if (period !== 'current') continue
    ;(isGenuine(request) ? current : filtered).push(request)
  }
  const newestFirst = (a: T, b: T) => b.receivedAt.localeCompare(a.receivedAt)
  return {
    requests: current.sort(newestFirst),
    filtered: filtered.sort(newestFirst),
    previousCount,
  }
}

/**
 * Whether the request figures of both periods are complete: none of them deleted by the gateway,
 * none cut off its list. Only then may they be compared or set against the visitors.
 */
export function isComparable(range: DateRange, truncated: boolean, now = Date.now()): boolean {
  return !truncated && range.previousStartAt >= now - RETENTION_MS
}
