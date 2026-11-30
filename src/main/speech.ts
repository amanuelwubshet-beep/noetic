/**
 * Read text aloud using the speech tool that ships with the operating system.
 *
 * Electron's in-page speechSynthesis often produces no audio, so the main
 * process calls the system tool directly. Everything here is free and offline:
 *   Linux:   espeak-ng (or spd-say / espeak as fallbacks)
 *   macOS:   say
 *   Windows: PowerShell's System.Speech synthesizer
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Neural voice (Piper) installed by the setup steps, if present. */
const PIPER_DIR = join(homedir(), '.local', 'share', 'noetic-voices')
const PIPER_PYTHON = join(PIPER_DIR, 'piper-venv', 'bin', 'python')
const PIPER_MODEL = join(PIPER_DIR, 'en_US-lessac-high.onnx')

/** Read-aloud voice packs: an espeak-ng voice with its speed and pitch. */
export type VoicePack = 'us-female' | 'us-male' | 'uk-female' | 'uk-male' | 'calm' | 'fast'

export const VOICE_PACKS: Record<VoicePack, { voice: string; speed: number; pitch: number }> = {
  'us-female': { voice: 'en-us+f3', speed: 158, pitch: 45 },
  'us-male': { voice: 'en-us+m3', speed: 150, pitch: 40 },
  'uk-female': { voice: 'en-gb+f3', speed: 155, pitch: 45 },
  'uk-male': { voice: 'en-gb+m3', speed: 150, pitch: 40 },
  calm: { voice: 'en-us+f2', speed: 125, pitch: 50 },
  fast: { voice: 'en-us+m1', speed: 200, pitch: 40 },
}

export interface SpeechResult {
  ok: boolean
  message: string
}

interface Engine {
  name: string
  cmd: string
  args: string[]
  /** Send the text on stdin instead of as an argument. */
  viaStdin?: boolean
  env?: Record<string, string>
}

let current: ChildProcess | null = null

function enginesFor(text: string, pack: VoicePack): Engine[] {
  switch (process.platform) {
    case 'linux':
      return [
        ...(existsSync(PIPER_PYTHON) && existsSync(PIPER_MODEL)
          ? [
              {
                name: 'Piper',
                cmd: 'sh',
                args: [
                  '-c',
                  `"${PIPER_PYTHON}" -m piper -m "${PIPER_MODEL}" --output-raw | ` +
                    'paplay --raw --rate=22050 --format=s16le --channels=1 2>/dev/null || ' +
                    'pw-play --rate=22050 --format=s16 --channels=1 -',
                ],
                viaStdin: true,
              },
            ]
          : []),
        {
          name: 'espeak-ng',
          cmd: 'espeak-ng',
          args: ['-v', VOICE_PACKS[pack].voice, '-s', String(VOICE_PACKS[pack].speed), '-p', String(VOICE_PACKS[pack].pitch), '--stdin'],
          viaStdin: true,
        },
        { name: 'espeak', cmd: 'espeak', args: ['--stdin'], viaStdin: true },
        { name: 'spd-say', cmd: 'spd-say', args: ['-w', '--', text] },
      ]
    case 'darwin':
      return [{ name: 'say', cmd: 'say', args: [text] }]
    case 'win32':
      return [
        {
          name: 'PowerShell',
          cmd: 'powershell',
          args: [
            '-NoProfile',
            '-Command',
            'Add-Type -AssemblyName System.Speech; ' +
              '(New-Object System.Speech.Synthesis.SpeechSynthesizer).Speak($env:AMEX_TEXT)',
          ],
          env: { AMEX_TEXT: text },
        },
      ]
    default:
      return []
  }
}

/** Stop anything currently being read. */
export function stopSpeech(): void {
  if (current) {
    // Stop the whole process group, so pipelines (Piper | paplay) stop too.
    const pid = current.pid
    try {
      if (pid) process.kill(-pid, 'SIGTERM')
      else current.kill()
    } catch {
      current.kill()
    }
    current = null
  }
}

/**
 * Read `text` aloud. Resolves when speech finishes or is stopped. Tries each
 * engine for the platform in turn, so a missing tool falls through to the next.
 */
export function speak(text: string, pack: VoicePack = 'us-female'): Promise<SpeechResult> {
  stopSpeech()
  const engines = enginesFor(text, pack in VOICE_PACKS ? pack : 'us-female')

  return new Promise((resolve) => {
    const tryEngine = (i: number) => {
      if (i >= engines.length) {
        resolve({
          ok: false,
          message:
            process.platform === 'linux'
              ? 'No speech engine found. Install espeak-ng (for example: sudo dnf install espeak-ng).'
              : 'No speech engine is available on this computer.',
        })
        return
      }

      const engine = engines[i]
      let started = false
      let child: ChildProcess
      try {
        child = spawn(engine.cmd, engine.args, {
          detached: true,
          stdio: [engine.viaStdin ? 'pipe' : 'ignore', 'ignore', 'ignore'],
          env: { ...process.env, ...(engine.env ?? {}) },
        })
      } catch {
        tryEngine(i + 1)
        return
      }

      child.once('spawn', () => {
        started = true
      })
      child.once('error', () => {
        // Not installed: try the next engine.
        if (!started) tryEngine(i + 1)
      })
      child.once('close', (code) => {
        if (!started) return
        if (current === child) current = null
        // A null code means the process was stopped by the user, which is fine.
        resolve({
          ok: code === 0 || code === null,
          message: code === 0 || code === null ? 'Done' : `${engine.name} exited with code ${code}`,
        })
      })

      if (engine.viaStdin && child.stdin) {
        child.stdin.on('error', () => undefined)
        child.stdin.end(text)
      }
      current = child
    }

    tryEngine(0)
  })
}
