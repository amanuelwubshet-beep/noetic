import { useEffect, useState } from 'react'

const PHASE_ATC_MS = 2600
const TOTAL_MS = 5800

const CSS = `
@keyframes spFade { from { opacity: 0 } to { opacity: 1 } }
@keyframes spRise { from { opacity: 0; transform: translateY(14px) } to { opacity: 1; transform: translateY(0) } }
@keyframes spRing { 0% { transform: scale(0.8); opacity: 0.35 } 100% { transform: scale(1.9); opacity: 0 } }
@keyframes spSweep { from { transform: scaleX(0) } to { transform: scaleX(1) } }
@keyframes spLetter { from { opacity: 0; transform: translateY(18px) scale(0.8) } to { opacity: 1; transform: translateY(0) scale(1) } }
@keyframes spSlideL { from { transform: translate(-340px, 0) rotate(-14deg); opacity: 0 } 70% { opacity: 1 } to { transform: translate(0, 0) rotate(0); opacity: 1 } }
@keyframes spSlideR { from { transform: translate(340px, 0) rotate(14deg); opacity: 0 } 70% { opacity: 1 } to { transform: translate(0, 0) rotate(0); opacity: 1 } }
@keyframes spFloat { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-7px) } }
@keyframes spProgress { from { transform: scaleX(0) } to { transform: scaleX(1) } }
@keyframes spOut { from { opacity: 1 } to { opacity: 0 } }
`

/**
 * Two-part opening animation on a white background:
 * 1. the ATC logo slides in and floats, with "ATC" lettering beneath,
 * 2. the Noetic mark (dark on white) slides together and floats, with the name below.
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'atc' | 'app'>('atc')
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    const switchTimer = window.setTimeout(() => setPhase('app'), PHASE_ATC_MS)
    const outTimer = window.setTimeout(() => setLeaving(true), TOTAL_MS - 350)
    const doneTimer = window.setTimeout(onDone, TOTAL_MS)
    return () => {
      window.clearTimeout(switchTimer)
      window.clearTimeout(outTimer)
      window.clearTimeout(doneTimer)
    }
  }, [onDone])

  return (
    <div
      role="status"
      aria-label="Noetic is starting"
      className="fixed inset-0 flex items-center justify-center overflow-hidden bg-white"
      style={{ animation: leaving ? 'spOut 0.35s ease-in both' : undefined }}
    >
      <style>{CSS}</style>

      {phase === 'atc' && (
        <div className="flex flex-col items-center gap-6" style={{ animation: 'spFade 0.3s ease-out both' }}>
          <div className="relative grid place-items-center">
            <span
              className="absolute h-44 w-44 rounded-full border-2 border-[#1e2a4a]/30"
              style={{ animation: 'spRing 1.6s ease-out 0.9s infinite' }}
            />
            <div style={{ animation: 'spFloat 3.2s ease-in-out 1.4s infinite' }}>
              <img
                src="atc-logo.jpg"
                alt="ATC logo"
                className="relative h-36 w-36 object-contain mix-blend-multiply"
                style={{ animation: 'spSlideL 1.1s cubic-bezier(.2,.9,.25,1) 0.1s both' }}
              />
            </div>
          </div>
          <div className="flex gap-2 text-5xl font-bold tracking-[0.35em] text-[#1e2a4a]">
            {['A', 'T', 'C'].map((ch, i) => (
              <span
                key={ch}
                style={{ animation: `spLetter 0.6s cubic-bezier(.2,.9,.3,1.2) ${0.5 + i * 0.18}s both` }}
              >
                {ch}
              </span>
            ))}
          </div>
          <div
            className="h-[3px] w-40 origin-left rounded-full bg-[#1e2a4a]"
            style={{ animation: 'spSweep 0.9s ease-out 1.2s both' }}
          />
        </div>
      )}

      {phase === 'app' && (
        <div className="flex flex-col items-center gap-5" style={{ animation: 'spFade 0.3s ease-out both' }}>
          <div style={{ animation: 'spFloat 3.2s ease-in-out 1.2s infinite' }}>
            <svg viewBox="0 0 512 512" width="200" height="200" aria-hidden="true">
              <g style={{ animation: 'spSlideL 1.1s cubic-bezier(.2,.9,.25,1) 0.1s both' }}>
                <g transform="translate(91 132.8) scale(2.2) translate(-475 -494)" fill="#2a2b2f">
                  <rect x="475" y="494" width="75" height="37" />
                  <polygon points="475,606 550,531 550,606" />
                </g>
              </g>
              <g style={{ animation: 'spSlideR 1.1s cubic-bezier(.2,.9,.25,1) 0.25s both' }}>
                <g transform="translate(91 132.8) scale(2.2) translate(-475 -494)" fill="#2a2b2f">
                  <polygon points="550,531 587,494 625,494 625,606 587,606 587,531" />
                </g>
              </g>
            </svg>
          </div>
          <div className="text-3xl font-semibold tracking-tight text-[#2a2b2f]" style={{ animation: 'spRise 0.7s ease-out 0.9s both' }}>
            Noetic
          </div>
          <div className="mt-6 h-[3px] w-48 overflow-hidden rounded-full bg-[#2a2b2f]/10">
            <div
              className="h-full w-full origin-left rounded-full bg-[#2a2b2f]"
              style={{ animation: `spProgress ${TOTAL_MS - PHASE_ATC_MS - 300}ms linear both` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
