import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Flame, Plus, Trash2, X, Clock } from 'lucide-react'
import type { ReviewLogEntry } from '@shared/types'
import { streakDays, last7 } from '../lib/streak'
import {
  allowNotifications,
  lastScheduleError,
  loadReminders,
  notificationStatus,
  saveReminders,
  sendTestNotification,
  type NotifStatus,
  type Reminder,
} from '../lib/reminders'

/** Bell panel: current streak, last 7 days, and the study reminders the user set. */
export function NotificationsPanel({
  reviews,
  dueCount,
  onClose,
  onStudy,
}: {
  reviews: ReviewLogEntry[]
  dueCount: number
  onClose: () => void
  onStudy: () => void
}) {
  const streak = streakDays(reviews)
  const week = last7(reviews)
  const [reminders, setReminders] = useState<Reminder[]>(() => loadReminders())
  const [time, setTime] = useState('20:00')
  const [label, setLabel] = useState('')
  const [status, setStatus] = useState<NotifStatus>('prompt')
  const [message, setMessage] = useState('')

  useEffect(() => {
    void notificationStatus().then(setStatus)
  }, [])

  async function allow() {
    const next = await allowNotifications()
    setStatus(next)
    setMessage(next === 'granted' ? 'Notifications are on.' : 'Notifications are still off. Turn them on in your phone settings.')
  }

  async function test() {
    const err = await sendTestNotification()
    setMessage(err ?? 'Test sent. It should appear in about 5 seconds.')
  }

  async function add() {
    if (!time) return
    const next = [...reminders, { id: Date.now() % 2_000_000_000, time, label: label.trim() }]
    setReminders(next)
    setLabel('')
    await saveReminders(next)
    const err = lastScheduleError()
    setMessage(err ?? 'Reminder saved.')
    setStatus(await notificationStatus())
  }

  async function remove(id: number) {
    const next = reminders.filter((r) => r.id !== id)
    setReminders(next)
    await saveReminders(next)
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose}>
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 38 }}
        className="h-full w-full max-w-[430px] overflow-y-auto rounded-l-[30px] bg-[#1c1c22] p-6 text-white shadow-[-24px_0_60px_-20px_rgba(0,0,0,0.6)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="text-[18px] font-semibold">Streak & reminders</div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* streak */}
        <div className="rounded-[22px] bg-[#101014] p-5">
          <div className="flex items-center gap-2">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#c9f26b]/15 text-[#c9f26b]">
              <Flame className="h-6 w-6" />
            </div>
            <div>
              <div className="text-[28px] font-bold tabular-nums">{streak}</div>
              <div className="text-[13px] text-white/55">day streak</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-2 text-center">
            {week.map((d, i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <span
                  className={`h-3 w-3 rounded-full ${d.done ? 'bg-[#c9f26b]' : 'bg-white/15'}`}
                />
                <span className="text-[11px] text-white/45">{d.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 text-[13px] text-white/60">
            {dueCount > 0 ? `${dueCount} card${dueCount === 1 ? '' : 's'} due today.` : 'Nothing due right now.'}
          </div>
          <button
            onClick={onStudy}
            className="mt-4 h-11 w-full rounded-2xl bg-[#9d8bf5] text-[15px] font-semibold text-white active:scale-[0.98]"
          >
            Study now
          </button>
        </div>

        {/* reminders */}
        <div className="mt-6 text-[16px] font-semibold">Study reminders</div>
        <div className="mt-1 text-[13px] text-white/50">Daily alerts on this computer at the time you pick.</div>

        {/* notification status */}
        <div className="mt-4 rounded-[22px] bg-[#101014] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[14px] text-white/80">
              {status === 'granted' && 'Notifications are on'}
              {status === 'denied' && 'Notifications are off'}
              {(status === 'prompt' || status === 'unavailable') && 'Notifications not allowed yet'}
            </div>
            {status !== 'granted' && status !== 'unavailable' && (
              <button onClick={() => void allow()} className="h-9 rounded-full bg-[#9d8bf5] px-4 text-[13px] font-semibold text-white active:scale-95">
                Allow
              </button>
            )}
          </div>
          <button onClick={() => void test()} className="mt-2 h-10 w-full rounded-2xl bg-white/10 text-[14px] font-medium text-white active:scale-[0.98]">
            Send a test notification
          </button>
          {message && <div className="mt-2 text-[13px] text-white/70">{message}</div>}
        </div>

        <div className="mt-4 grid gap-2">
          {reminders.length === 0 && <div className="rounded-2xl bg-[#101014] p-4 text-[14px] text-white/50">No reminders yet.</div>}
          {reminders.map((r) => (
            <div key={r.id} className="flex items-center gap-2 rounded-2xl bg-[#101014] p-4">
              <Clock className="h-5 w-5 text-[#b9a8ff]" />
              <div className="flex-1">
                <div className="text-[16px] font-semibold tabular-nums">{r.time}</div>
                <div className="text-[13px] text-white/55">{r.label || 'Time to study'}</div>
              </div>
              <button onClick={() => void remove(r.id)} aria-label="Delete reminder" className="grid h-9 w-9 place-items-center rounded-full text-white/60">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-2 rounded-[22px] bg-[#101014] p-4">
          <div className="flex gap-2">
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-12 flex-1 rounded-2xl bg-[#1c1c22] px-4 text-[16px] text-white outline-none"
            />
          </div>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label, e.g. Biology review"
            className="h-12 rounded-2xl bg-[#1c1c22] px-4 text-[16px] text-white outline-none placeholder:text-white/35"
          />
          <button
            onClick={() => void add()}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-semibold text-[#14160c] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" /> Add reminder
          </button>
        </div>
      </motion.div>
    </div>
  )
}
