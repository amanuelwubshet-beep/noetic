import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

interface Device {
  id: string
  name: string
  role: 'phone' | 'controller'
  createdAt: string
  lastSync: string | null
}

/** Pair a phone or the Noetic Control app by scanning the QR code, and manage them. */
export function PhoneSync() {
  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [pairingRole, setPairingRole] = useState<'phone' | 'controller'>('phone')
  const [code, setCode] = useState('')
  const [expiresAt, setExpiresAt] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [devices, setDevices] = useState<Device[]>([])
  const [status, setStatus] = useState<{ running: boolean; port: number; addresses: string[] } | null>(null)
  const [err, setErr] = useState('')

  async function load() {
    const [st, devs] = await Promise.all([window.amex.syncStatus?.(), window.amex.syncDevices?.()])
    setStatus(st ?? null)
    setDevices(devs ?? [])
  }

  useEffect(() => {
    void load()
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function showCode(role: 'phone' | 'controller') {
    setErr('')
    try {
      if (!window.amex.syncStartPairing) throw new Error('Phone sync is not available in this build.')
      const result = await window.amex.syncStartPairing(role)
      setPairingRole(role)
      setQrUrl(await QRCode.toDataURL(result.qr, { width: 260, margin: 2 }))
      setCode(result.code)
      setExpiresAt(result.expiresAt)
    } catch (e) {
      setErr(String((e as Error)?.message ?? e))
    }
  }

  async function unpair(id: string) {
    await window.amex.syncUnpair?.(id)
    await load()
  }

  const secondsLeft = Math.max(0, Math.round((expiresAt - now) / 1000))
  const active = qrUrl !== null && secondsLeft > 0

  return (
    <div className="space-y-4 rounded-xl border border-border p-4 dark:border-border-dark">
      <div>
        <div className="text-sm font-semibold">Phone sync</div>
        <p className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted">
          {status?.running
            ? `Listening on port ${status.port}${status.addresses.length ? ` at ${status.addresses.join(', ')}` : ''}. Keep Noetic open while you sync.`
            : 'The sync server is not running.'}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void showCode('phone')}
          className="rounded-lg bg-brand-500 px-3 py-2 text-sm font-semibold text-white"
        >
          Pair phone (show QR code)
        </button>
        <button
          type="button"
          onClick={() => void showCode('controller')}
          className="rounded-lg border border-border px-3 py-2 text-sm font-semibold dark:border-border-dark"
        >
          Pair Noetic Control app
        </button>
      </div>

      {active && (
        <div className="flex flex-col items-start gap-2">
          <img src={qrUrl} alt="Pairing QR code" className="rounded-lg bg-white p-2" width={260} height={260} />
          <div className="text-sm">
            Code <span className="font-mono text-base font-semibold">{code}</span> · expires in {secondsLeft}s
          </div>
          <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
            {pairingRole === 'controller'
              ? 'In Noetic Control, choose "Add PC" and enter this host, port and code.'
              : 'On the phone, open Settings, tap "Scan QR to pair", and point the camera at this code.'}
          </p>
        </div>
      )}
      {qrUrl !== null && !active && (
        <p className="text-sm text-danger">The code expired. Show a new one to pair.</p>
      )}

      <div className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Paired phones</div>
        {devices.length === 0 && <p className="text-sm text-ink-muted dark:text-ink-dark-muted">No phones paired yet.</p>}
        {devices.map((d) => (
          <div key={d.id} className="flex items-center justify-between gap-3 text-sm">
            <span>
              {d.name}
              {d.role === 'controller' && <span className="text-ink-muted dark:text-ink-dark-muted"> (control app)</span>}
              <span className="text-ink-muted dark:text-ink-dark-muted">
                {' '}· {d.lastSync ? `last sync ${new Date(d.lastSync).toLocaleString()}` : 'never synced'}
              </span>
            </span>
            <button type="button" onClick={() => void unpair(d.id)} className="text-danger underline">
              Unpair
            </button>
          </div>
        ))}
      </div>

      {err && <p className="text-sm text-danger">{err}</p>}
    </div>
  )
}
