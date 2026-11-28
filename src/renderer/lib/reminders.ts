/**
 * Study reminders on the PC. Saved on this computer. While Noetic is open, a
 * reminder shows a desktop notification at its time each day.
 */
const KEY = 'noetic.reminders'
const FIRED_KEY = 'noetic.reminders.fired'

export interface Reminder {
  id: number
  time: string // "HH:MM"
  label: string
}

export type NotifStatus = 'granted' | 'denied' | 'prompt' | 'unavailable'

export function loadReminders(): Reminder[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Reminder[]
  } catch {
    return []
  }
}

export async function saveReminders(list: Reminder[]): Promise<void> {
  localStorage.setItem(KEY, JSON.stringify(list))
}

export function lastScheduleError(): string | null {
  return null
}

export async function notificationStatus(): Promise<NotifStatus> {
  if (!('Notification' in window)) return 'unavailable'
  return Notification.permission as NotifStatus
}

export async function allowNotifications(): Promise<NotifStatus> {
  if (!('Notification' in window)) return 'unavailable'
  return (await Notification.requestPermission()) as NotifStatus
}

export async function sendTestNotification(): Promise<string | null> {
  if (!('Notification' in window)) return 'This computer cannot show notifications.'
  if (Notification.permission !== 'granted') return 'Notifications are not allowed. Click Allow first.'
  new Notification('Noetic', { body: 'Test notification: reminders are working.' })
  return null
}

function todayKey(): string {
  return new Date().toDateString()
}

/** Fire any reminder whose time has come today, once per day. */
function checkReminders(): void {
  const now = new Date()
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  let fired: Record<string, string> = {}
  try {
    fired = JSON.parse(localStorage.getItem(FIRED_KEY) ?? '{}')
  } catch {
    fired = {}
  }
  for (const r of loadReminders()) {
    if (r.time !== hhmm || fired[r.id] === todayKey()) continue
    fired[r.id] = todayKey()
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Noetic', { body: r.label || 'Time to study your cards' })
    }
  }
  localStorage.setItem(FIRED_KEY, JSON.stringify(fired))
}

let timer: number | null = null
/** Start checking reminders every 20 seconds. Call once when the app opens. */
export function startReminderScheduler(): void {
  if (timer !== null) return
  checkReminders()
  timer = window.setInterval(checkReminders, 20_000)
}
