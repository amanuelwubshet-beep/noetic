/**
 * Local sync server for phones on the same Wi-Fi network. It runs only while
 * Noetic is open. A phone pairs by scanning a QR code shown on this computer;
 * the code is single-use and expires after five minutes. After pairing, each
 * phone holds a secret token (only its hash is stored here) and syncs with it.
 *
 * A second kind of pairing, role "controller", gives the Noetic Control app a
 * token for the /api/control routes: list decks and devices, reset a deck, or
 * delete one. Those changes spread to every phone on its next sync.
 */
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http'
import { createHash, randomBytes, randomInt } from 'node:crypto'
import { networkInterfaces, hostname } from 'node:os'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import type { Store } from './store'
import { mergePayloads, type SyncPayload } from '../shared/syncMerge'

export const SYNC_PORT = 8731
/** Version of the sync rules. 2 adds deletes and resets; older PC apps are 1. */
export const SYNC_PROTOCOL = 2
const CODE_TTL_MS = 5 * 60 * 1000
const MAX_WRONG_CODES = 10
const MAX_BODY_BYTES = 200 * 1024 * 1024

export type DeviceRole = 'phone' | 'controller'

interface Device {
  id: string
  name: string
  /** Missing on devices paired before controllers existed; those are phones. */
  role?: DeviceRole
  tokenHash: string
  createdAt: string
  lastSync: string | null
  /** Set from the Noetic Control app. A revoked phone cannot sync until it is restored. */
  revoked?: boolean
}

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')

function send(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(json),
  })
  res.end(json)
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY_BYTES) throw new Error('Request is too large.')
    chunks.push(chunk as Buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : {}
}

function bearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization ?? ''
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null
}

export class SyncServer {
  private server: Server | null = null
  private pairing: { code: string; expiresAt: number; wrong: number; role: DeviceRole } | null = null
  private devices: Device[] = []
  private readonly file: string

  constructor(
    private readonly store: Store,
    userDataDir: string,
    /** Called after a control-app change, so the open window can reload its data. */
    private readonly onChange: () => void = () => {},
  ) {
    this.file = join(userDataDir, 'sync.json')
  }

  async init(): Promise<void> {
    try {
      const parsed = JSON.parse(await readFile(this.file, 'utf8')) as { devices?: Device[] }
      this.devices = parsed.devices ?? []
    } catch {
      this.devices = []
    }
  }

  private async saveDevices(): Promise<void> {
    const tmp = `${this.file}.tmp`
    await writeFile(tmp, JSON.stringify({ devices: this.devices }, null, 2), 'utf8')
    await rename(tmp, this.file)
  }

  start(): void {
    if (this.server) return
    this.server = createServer((req, res) => {
      this.handle(req, res).catch((err: unknown) => {
        send(res, 500, { error: err instanceof Error ? err.message : String(err) })
      })
    })
    this.server.on('error', (err) => console.error('[sync] server error', err))
    this.server.listen(SYNC_PORT, '0.0.0.0')
  }

  stop(): void {
    this.server?.close()
    this.server = null
  }

  lanAddresses(): string[] {
    const out: string[] = []
    for (const list of Object.values(networkInterfaces())) {
      for (const info of list ?? []) {
        if (info.family === 'IPv4' && !info.internal) out.push(info.address)
      }
    }
    return out
  }

  /** Create a new one-time pairing code and the QR payload that carries it. */
  startPairing(role: DeviceRole = 'phone'): { qr: string; code: string; expiresAt: number; addresses: string[] } {
    const code = String(randomInt(100000, 1000000))
    const expiresAt = Date.now() + CODE_TTL_MS
    this.pairing = { code, expiresAt, wrong: 0, role }
    const addresses = this.lanAddresses()
    const qr = JSON.stringify({
      v: 1,
      app: 'noetic',
      host: addresses[0] ?? '127.0.0.1',
      port: SYNC_PORT,
      code,
      name: hostname(),
      role,
    })
    return { qr, code, expiresAt, addresses }
  }

  status(): { running: boolean; port: number; addresses: string[] } {
    return { running: this.server !== null, port: SYNC_PORT, addresses: this.lanAddresses() }
  }

  listDevices(): (Omit<Device, 'tokenHash' | 'role'> & { role: DeviceRole })[] {
    return this.devices.map(({ tokenHash: _hash, role, ...rest }) => ({ ...rest, role: role ?? 'phone' }))
  }

  /** The paired device that owns this bearer token, optionally with a given role. */
  private deviceFor(req: IncomingMessage, role: DeviceRole): Device | undefined {
    const token = bearer(req)
    if (!token) return undefined
    const device = this.devices.find((d) => d.tokenHash === sha(token))
    if (!device || (device.role ?? 'phone') !== role) return undefined
    return device
  }

  async unpair(id: string): Promise<void> {
    this.devices = this.devices.filter((d) => d.id !== id)
    await this.saveDevices()
  }

  /** Remove every paired device (used by app reset / start fresh). */
  async resetDevices(): Promise<void> {
    this.devices = []
    await this.saveDevices()
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = req.url ?? ''

    if (req.method === 'GET' && url === '/api/hello') {
      send(res, 200, { app: 'noetic', v: 1, protocol: SYNC_PROTOCOL, name: hostname() })
      return
    }

    if (req.method === 'POST' && url === '/api/pair') {
      const body = (await readJson(req)) as { code?: unknown; device?: unknown }
      const active = this.pairing
      if (!active || Date.now() > active.expiresAt) {
        send(res, 403, { error: 'The pairing code has expired. Show a new code on the PC.' })
        return
      }
      if (String(body.code ?? '') !== active.code) {
        active.wrong += 1
        if (active.wrong >= MAX_WRONG_CODES) this.pairing = null
        send(res, 403, { error: 'Wrong pairing code.' })
        return
      }
      this.pairing = null // single use
      const token = randomBytes(32).toString('hex')
      this.devices.push({
        id: randomBytes(6).toString('hex'),
        name: String(body.device ?? 'Phone').slice(0, 60),
        role: active.role,
        tokenHash: sha(token),
        createdAt: new Date().toISOString(),
        lastSync: null,
      })
      await this.saveDevices()
      send(res, 200, { token, pcName: hostname() })
      return
    }

    if (req.method === 'POST' && url === '/api/sync') {
      const device = this.deviceFor(req, 'phone')
      if (!device) {
        send(res, 401, { error: 'This phone is not paired. Pair it again from the PC.' })
        return
      }
      if (device.revoked) {
        send(res, 403, { error: 'This copy of Noetic was turned off by its owner.', revoked: true })
        return
      }
      const remote = (await readJson(req)) as SyncPayload
      const local: SyncPayload = this.store.getSyncPayload()
      const merged = mergePayloads(local, remote)
      await this.store.applySync(merged)
      device.lastSync = new Date().toISOString()
      await this.saveDevices()
      send(res, 200, { payload: merged, protocol: SYNC_PROTOCOL })
      return
    }

    if (url.startsWith('/api/control/')) {
      await this.handleControl(req, res, url)
      return
    }

    send(res, 404, { error: 'Not found' })
  }

  /** Routes used by the Noetic Control app. Each needs a controller token. */
  private async handleControl(req: IncomingMessage, res: ServerResponse, url: string): Promise<void> {
    if (!this.deviceFor(req, 'controller')) {
      send(res, 401, { error: 'This control app is not paired. Pair it again from the PC.' })
      return
    }

    if (req.method === 'GET' && url === '/api/control/state') {
      const progress = this.store.getProgress()
      const now = Date.now()
      const decks = this.store.getDecks().map((d) => ({
        id: d.id,
        title: d.title,
        sourceFile: d.sourceFile,
        createdAt: d.createdAt,
        cardCount: d.cards.length,
        reviewed: d.cards.filter((c) => progress[c.id]?.reviews).length,
        dueNow: d.cards.filter((c) => new Date(c.due).getTime() <= now).length,
      }))
      send(res, 200, { pcName: hostname(), devices: this.listDevices(), decks })
      return
    }

    if (req.method === 'POST' && url === '/api/control/revoke') {
      const body = (await readJson(req)) as { deviceId?: unknown; revoked?: unknown }
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId : ''
      const device = this.devices.find((d) => d.id === deviceId && (d.role ?? 'phone') === 'phone')
      if (!device) {
        send(res, 404, { error: 'That phone is not paired with this PC.' })
        return
      }
      device.revoked = body.revoked === true
      await this.saveDevices()
      send(res, 200, { ok: true, revoked: device.revoked })
      return
    }

    if (req.method === 'POST' && (url === '/api/control/reset' || url === '/api/control/delete')) {
      const body = (await readJson(req)) as { deckId?: unknown }
      const deckId = typeof body.deckId === 'string' ? body.deckId : ''
      if (!this.store.getDeck(deckId)) {
        send(res, 404, { error: 'That deck is not on this PC.' })
        return
      }
      if (url === '/api/control/reset') await this.store.resetDeckProgress(deckId)
      else await this.store.deleteDeck(deckId)
      this.onChange()
      send(res, 200, { ok: true })
      return
    }

    send(res, 404, { error: 'Not found' })
  }
}
