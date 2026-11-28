/**
 * Voice input for search, Siri-style: click the mic, speak, and the words appear
 * in the search box as they are recognised.
 *
 * Uses the browser's Web Speech API. Electron may not reach the speech service
 * on every machine, in which case the error is shown to the user.
 */

export interface VoiceSession {
  stop: () => Promise<void>
}

export interface VoiceCallbacks {
  /** Called with the best transcript so far, updated while the user speaks. */
  onText: (text: string) => void
  /** Called once when listening ends, with the final transcript (may be empty). */
  onEnd: (text: string) => void
  /** Called if voice input cannot start or fails, with a short message. */
  onError: (message: string) => void
}

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechCtor = new () => SpeechRecognitionLike

function speechCtor(): SpeechCtor | null {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** True when this app can offer voice search. */
export function voiceSupported(): boolean {
  return speechCtor() !== null
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Allow microphone access to use voice search.',
  'service-not-allowed': 'Allow microphone access to use voice search.',
  'audio-capture': 'No microphone was found.',
  network: 'Voice search could not reach its speech service. Check your internet connection.',
  'no-speech': 'No speech was heard. Try again.',
}

/** Start listening. Returns a session whose stop() ends listening early. */
export function startVoice(cb: VoiceCallbacks): VoiceSession | null {
  const Ctor = speechCtor()
  if (!Ctor) {
    cb.onError('Voice search is not supported in this app.')
    return null
  }
  const rec = new Ctor()
  rec.lang = 'en-US'
  rec.interimResults = true
  rec.continuous = false
  let last = ''
  rec.onresult = (e) => {
    let text = ''
    for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript
    last = text.trim()
    cb.onText(last)
  }
  rec.onerror = (e) => cb.onError(ERRORS[e.error] ?? 'Voice search stopped.')
  rec.onend = () => cb.onEnd(last)
  try {
    rec.start()
  } catch {
    cb.onError('Voice search could not start.')
    return null
  }
  return { stop: async () => rec.stop() }
}
