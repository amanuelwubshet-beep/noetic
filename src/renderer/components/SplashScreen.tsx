import { Swirling } from './Swirling'

/** Shown for three seconds when the app opens: the ATC logo, the name, a line about the app, and the credit. */
export function SplashScreen() {
  return (
    <div
      role="status"
      aria-label="Noetic is starting"
      className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-black px-6 text-center text-lime-400"
      style={{ animation: 'splashIn 0.5s ease-out both' }}
    >
      <img src="atc-logo.jpg" alt="ATC logo" className="h-28 w-28 rounded-[32px] object-cover shadow-lg" />
      <div className="text-3xl font-semibold tracking-tight">Noetic</div>
      <div className="text-sm text-lime-200/80">Turn textbook PDFs into flashcards</div>
      <div className="mt-2 flex items-center gap-2 text-sm text-lime-200/80">
        <Swirling className="h-5 w-5 text-lime-400" />
        Loading your library…
      </div>
      <div className="absolute bottom-10">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-lime-400/40 bg-black px-5 py-2.5 text-base text-lime-200">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-lime-400 text-sm font-bold text-black">A</span>
          <span>
            Developed by <span className="font-semibold text-lime-400">ATC</span>
          </span>
        </div>
      </div>
    </div>
  )
}
