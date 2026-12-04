/**
 * Optional PIN lock. The PIN is stored as a salted SHA-256 hash, never in plain text.
 * When a PIN is set, the app asks for it on every launch.
 */
const KEY = 'noetic.profile'

export const PIN_LENGTH = 4

interface Profile {
  name: string
  salt: string
  hash: string
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`)
  return toHex(await crypto.subtle.digest('SHA-256', data))
}

function load(): Profile | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Profile) : null
  } catch {
    return null
  }
}

/** True when a PIN lock is set. */
export function hasPin(): boolean {
  return load() !== null
}

export function profileName(): string {
  return load()?.name ?? ''
}

let unlockedThisRun = false

/** True when the app may open: no PIN is set, or the PIN was entered in this run. */
export function isAppUnlocked(): boolean {
  return unlockedThisRun || !hasPin()
}

export function markAppUnlocked(): void {
  unlockedThisRun = true
}

export async function checkPin(pin: string): Promise<boolean> {
  const p = load()
  if (!p) return false
  return (await hashPin(pin, p.salt)) === p.hash
}

/** Sets or changes the PIN. The caller checks the current PIN first when one exists. */
export async function setPin(pin: string): Promise<void> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)).buffer)
  const profile: Profile = { name: profileName(), salt, hash: await hashPin(pin, salt) }
  localStorage.setItem(KEY, JSON.stringify(profile))
  unlockedThisRun = true
}

/** Turns the PIN lock off. Returns false, and changes nothing, when the PIN is wrong. */
export async function removePin(pin: string): Promise<boolean> {
  if (!(await checkPin(pin))) return false
  localStorage.removeItem(KEY)
  return true
}

/* --------------------------- first-run onboarding ----------------------- */

const FIRST_RUN_KEY = 'noetic.firstRunComplete'

/** True once the user has been through (or skipped) first-time setup. */
export function hasCompletedFirstRun(): boolean {
  try {
    return localStorage.getItem(FIRST_RUN_KEY) === '1'
  } catch {
    return false
  }
}

export function markFirstRunComplete(): void {
  try {
    localStorage.setItem(FIRST_RUN_KEY, '1')
  } catch {
    /* ignore */
  }
}

/**
 * Reset this device to a fresh account: wipe app data + settings in the main
 * process, clear all renderer state (localStorage incl. PIN, first-run flag,
 * custom scenarios, preferences), then reload into first-time login.
 * Destructive — callers must confirm. Make a backup if you want recovery.
 */
export async function resetApp(): Promise<void> {
  try {
    await window.amex?.resetApp?.()
  } catch {
    /* still clear local state and reload */
  }
  try {
    localStorage.clear()
  } catch {
    /* ignore */
  }
  // reload back to the first-run login
  window.location.reload()
}
