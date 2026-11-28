import type { ReviewLogEntry } from '@shared/types'

const DAY = 86_400_000
/** Every build gets a new id. When the app is updated, the streak starts again from now. */
const BUILD_KEY = 'noetic.build'
const SINCE_KEY = 'noetic.streakSince'

export function resetStreakOnUpdate(): void {
  if (localStorage.getItem(BUILD_KEY) !== __APP_BUILD__) {
    localStorage.setItem(BUILD_KEY, __APP_BUILD__)
    localStorage.setItem(SINCE_KEY, String(Date.now()))
  }
}

function streakSince(): number {
  return Number(localStorage.getItem(SINCE_KEY) ?? 0)
}


function dayKey(d: Date): number {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x.getTime()
}

/** Consecutive days with at least one review, counting back from today (or yesterday if today is still empty). */
export function streakDays(reviews: ReviewLogEntry[], now = new Date()): number {
  const since = streakSince()
  const days = new Set(reviews.filter((r) => Date.parse(r.at) >= since).map((r) => dayKey(new Date(r.at))))
  let cursor = dayKey(now)
  if (!days.has(cursor)) cursor -= DAY
  let n = 0
  while (days.has(cursor)) {
    n++
    cursor -= DAY
  }
  return n
}

/** Which of the last 7 days (oldest first) had a review. */
export function last7(reviews: ReviewLogEntry[], now = new Date()): { label: string; done: boolean }[] {
  const since = streakSince()
  const days = new Set(reviews.filter((r) => Date.parse(r.at) >= since).map((r) => dayKey(new Date(r.at))))
  const out: { label: string; done: boolean }[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * DAY)
    out.push({ label: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2), done: days.has(dayKey(d)) })
  }
  return out
}
