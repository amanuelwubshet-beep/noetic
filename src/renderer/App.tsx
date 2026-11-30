import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Atom,
  BookOpen,
  CreditCard,
  FileText,
  BarChart3,
  FolderOpen,
  Layers,
  NotebookPen,
  Settings as SettingsIcon,
  MessageCircle,
  Search,
  Sparkles,
} from 'lucide-react'

import { Sidebar, type NavItem } from './components/Sidebar'
import { ProfileButton } from './components/ProfileButton'
import { NotificationsPanel } from './components/NotificationsPanel'
import { Bell, Sun, Moon } from 'lucide-react'
import { startReminderScheduler } from './lib/reminders'
import { LibraryPage } from './pages/LibraryPage'
import { UnitPicker } from './components/UnitPicker'
import { LevelPicker, type Format } from './components/LevelPicker'
import { InteractiveRunner } from './components/InteractiveRunner'
import { ReaderPage, type ReadingTarget } from './reader/ReaderPage'
import { SimulationsPage } from './pages/SimulationsPage'
import type { Level } from '@shared/levels'
import { PracticePage } from './pages/PracticePage'
import { BooksPage } from './pages/BooksPage'
import { ImportPage } from './pages/ImportPage'
import { StudyPage } from './pages/StudyPage'
import { UnitsPage } from './pages/UnitsPage'
import { ProgressPage } from './pages/ProgressPage'
import { NotesPage } from './pages/NotesPage'
import { SearchPage } from './pages/SearchPage'
import { SettingsPage } from './pages/SettingsPage'
import { QuestionsPage } from './pages/QuestionsPage'
import { DEFAULT_SETTINGS } from './lib/defaults'
import { isDue } from '@shared/sm2'
import type { AppSettings, Deck, ReviewLogEntry, ReviewState, Unit } from '@shared/types'

type Route = 'library' | 'import' | 'units' | 'study' | 'reader' | 'simulations' | 'progress' | 'notes' | 'search' | 'questions' | 'practice' | 'settings'

const VERSION = '1.0.0'

export default function App() {
  const [route, setRoute] = useState<Route>('library')
  const [decks, setDecks] = useState<Deck[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [progress, setProgress] = useState<Record<string, ReviewState>>({})
  const [reviews, setReviews] = useState<ReviewLogEntry[]>([])
  const [notifOpen, setNotifOpen] = useState(false)
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null)
  /** Subject whose unit picker is open (library → choose units). */
  const [pickDeckId, setPickDeckId] = useState<string | null>(null)
  /** Unit numbers to limit the Study page to; null studies the whole subject. */
  const [studyUnits, setStudyUnits] = useState<number[] | null>(null)
  /** Difficulty to limit the Study page to; null means every level. */
  const [studyLevel, setStudyLevel] = useState<Level | null>(null)
  /** Unit the user clicked; shows the level picker while set. */
  const [levelUnit, setLevelUnit] = useState<(Unit & { number: number }) | null>(null)
  /** Interactive exercises in progress for the chosen unit and level. */
  const [interactive, setInteractive] = useState<{ level: Level } | null>(null)
  const [ready, setReady] = useState(false)
  const [dark, setDark] = useState(false)
  // Set by a search result: which deck, unit or note to open. `key` remounts the page.
  const [focus, setFocus] = useState<{ key: number; deckId?: string; unit?: string; noteId?: string } | null>(null)

  /* ------------------------------ bootstrap ----------------------------- */

  const refresh = useCallback(async () => {
    const [d, p, r] = await Promise.all([window.amex.getDecks(), window.amex.getProgress(), window.amex.getReviews()])
    setDecks(d)
    setProgress(p)
    setReviews(r)
  }, [])

  // Reload when a change arrives from the Noetic Control app.
  useEffect(() => window.amex.onDataChanged(() => void refresh()), [refresh])

  useEffect(() => {
    let cancelled = false

    void (async () => {
      const [s, d, p, r] = await Promise.all([
        window.amex.getSettings(),
        window.amex.getDecks(),
        window.amex.getProgress(),
        window.amex.getReviews(),
      ])
      if (cancelled) return
      setSettings(s)
      setDecks(d)
      setProgress(p)
      setReviews(r)
      startReminderScheduler()
      setReady(true)
    })()

    return () => {
      cancelled = true
    }
  }, [])

  /* ------------------------------- theme -------------------------------- */

  useEffect(() => {
    document.documentElement.dataset.style = settings.style ?? 'clay'
  }, [settings.style])

  useEffect(() => {
    const c = settings.backgroundColor || ''
    document.documentElement.style.setProperty('--user-bg', c)
    document.body.style.backgroundColor = c
  }, [settings.backgroundColor])

  // The theme comes from Settings → Appearance (light, dark or system).
  useEffect(() => {
    const apply = () => {
      const pref = settings.theme ?? 'light'
      const isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      setDark(isDark)
      document.documentElement.classList.toggle('dark', isDark)
      document.documentElement.classList.toggle('light', !isDark)
    }

    apply()
    if (settings.theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings.theme])

  // Ctrl+K (Cmd+K on macOS) jumps to search from any page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setRoute('search')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The top-bar button flips light and dark and saves the choice, same as Settings.
  const toggleTheme = useCallback(() => {
    const next: AppSettings['theme'] = dark ? 'light' : 'dark'
    const updated = { ...settings, theme: next }
    setSettings(updated)
    void window.amex.saveSettings(updated)
  }, [dark, settings])

  /* ----------------------------- derived -------------------------------- */

  const dueCount = useMemo(() => {
    const now = new Date()
    let n = 0
    for (const deck of decks) {
      for (const card of deck.cards) {
        if (isDue(card, now)) n++
      }
    }
    return n
  }, [decks])

  // The Reader section: which book and page are open.
  const [reading, setReading] = useState<ReadingTarget | null>(null)
  const openReader = useCallback((deckId: string, page = 1) => {
    setReading({ deckId, page })
    setRoute('reader')
  }, [])

  const navItems: NavItem[] = useMemo(
    () => [
      { id: 'library', label: 'Library', icon: <FolderOpen className="h-[18px] w-[18px]" /> },
      { id: 'search', label: 'Search', icon: <Search className="h-[18px] w-[18px]" /> },
      { id: 'import', label: 'Import PDF', icon: <Sparkles className="h-[18px] w-[18px]" /> },
      { id: 'units', label: 'Units', icon: <Layers className="h-[18px] w-[18px]" /> },
      {
        id: 'study',
        label: 'Study',
        icon: <BookOpen className="h-[18px] w-[18px]" />,
        badge: dueCount,
      },
      { id: 'reader', label: 'Reader', icon: <FileText className="h-[18px] w-[18px]" /> },
      { id: 'simulations', label: 'Simulations', icon: <Atom className="h-[18px] w-[18px]" /> },
      { id: 'progress', label: 'Progress', icon: <BarChart3 className="h-[18px] w-[18px]" /> },
      { id: 'notes', label: 'Notes', icon: <NotebookPen className="h-[18px] w-[18px]" /> },
      { id: 'questions', label: 'Questions', icon: <MessageCircle className="h-[18px] w-[18px]" /> },
      { id: 'practice', label: 'Flashcards', icon: <CreditCard className="h-[18px] w-[18px]" /> },
      { id: 'settings', label: 'Settings', icon: <SettingsIcon className="h-[18px] w-[18px]" /> },
    ],
    [dueCount],
  )

  /* ------------------------------ actions ------------------------------- */

  const openStudy = useCallback((deckId: string, units: number[] | null = null, level: Level | null = null) => {
    setActiveDeckId(deckId)
    setStudyUnits(units)
    setStudyLevel(level)
    setRoute('study')
  }, [])

  const closeLibraryFlow = useCallback(() => {
    setPickDeckId(null)
    setLevelUnit(null)
    setInteractive(null)
  }, [])

  const handleGenerateDone = useCallback(async () => {
    await refresh()
  }, [refresh])

  if (!ready) {
    return (
      <div className="grid h-full place-items-center">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
          <div className="text-sm text-ink-muted dark:text-ink-dark-muted">Loading your library…</div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full">
      <Sidebar
        items={navItems}
        active={route}
        onSelect={(id) => {
          closeLibraryFlow()
          setRoute(id as Route)
        }}
        theme={dark ? 'dark' : 'light'}
        onToggleTheme={toggleTheme}
        version={VERSION}
      />

      <main className="relative flex flex-1 flex-col overflow-hidden">
        {/* Top bar: streak & reminders bell, and the profile circle */}
        <div className="flex shrink-0 justify-end gap-2 px-6 pt-4">
          <button
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-white/90 active:scale-95"
          >
            {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <button
            onClick={() => setNotifOpen(true)}
            aria-label="Streak and reminders"
            className="relative grid h-10 w-10 place-items-center rounded-full border border-white/15 text-white/90 active:scale-95"
          >
            <Bell className="h-[18px] w-[18px]" />
            {dueCount > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#c9f26b]" />}
          </button>
          <ProfileButton />
        </div>

        {notifOpen && (
          <NotificationsPanel
            reviews={reviews}
            dueCount={dueCount}
            onClose={() => setNotifOpen(false)}
            onStudy={() => {
              setNotifOpen(false)
              setStudyUnits(null)
              setStudyLevel(null)
              setRoute('study')
            }}
          />
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={route}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {route === 'library' && pickDeckId && decks.some((d) => d.id === pickDeckId) && !levelUnit && (
              <UnitPicker
                deck={decks.find((d) => d.id === pickDeckId)!}
                onBack={() => setPickDeckId(null)}
                onPickUnit={(unit) => {
                  const picked = decks.find((d) => d.id === pickDeckId)
                  if (picked?.sourcePath) {
                    const deckId = pickDeckId
                    closeLibraryFlow()
                    openStudy(deckId, [unit.number], null)
                    return
                  }
                  setLevelUnit(unit)
                }}
              />
            )}

            {route === 'library' && pickDeckId && levelUnit && decks.some((d) => d.id === pickDeckId) && !interactive && (
              <LevelPicker
                deck={decks.find((d) => d.id === pickDeckId)!}
                unitNumber={levelUnit.number}
                unitName={levelUnit.name}
                onBack={() => setLevelUnit(null)}
                onStart={(level: Level, format: Format) => {
                  if (format === 'interactive') {
                    setInteractive({ level })
                    return
                  }
                  const deckId = pickDeckId
                  const unitNumber = levelUnit.number
                  closeLibraryFlow()
                  openStudy(deckId, [unitNumber], level)
                }}
              />
            )}

            {route === 'library' && pickDeckId && levelUnit && interactive && (
              <InteractiveRunner
                level={interactive.level}
                unitName={levelUnit.name}
                subject={decks.find((d) => d.id === pickDeckId)?.title ?? ''}
                onBack={() => setInteractive(null)}
              />
            )}

            {route === 'library' && !(pickDeckId && decks.some((d) => d.id === pickDeckId)) && (
              <LibraryPage
                decks={decks}
                onImport={() => setRoute('import')}
                bookPanel={
                  <BooksPage
                    decks={decks}
                    onOpenBook={(deckId) => openReader(deckId, 1)}
                    onStudy={(deckId, unitNumber) => {
                      const d = decks.find((x) => x.id === deckId)
                      openReader(deckId, d?.units.find((u) => u.number === unitNumber)?.pageStart ?? 1)
                    }}
                    onInteractive={(deckId, unit) => {
                      setPickDeckId(deckId)
                      setLevelUnit(unit)
                      setRoute('library')
                    }}
                  />
                }
              />
            )}

            {route === 'import' && (
              <ImportPage
                settings={settings}
                onDeckCreated={async (deck) => {
                  await refresh()
                  setActiveDeckId(deck.id)
                }}
                onOpenDeck={(id) => openStudy(id)}
                onGenerationDone={handleGenerateDone}
              />
            )}

            {route === 'units' && (
              <UnitsPage
                key={focus?.key ?? 0}
                initialDeckId={focus?.deckId}
                focusUnit={focus?.unit}
                decks={decks}
                progress={progress}
                onStudy={openStudy}
                onChanged={() => void refresh()}
              />
            )}

            {route === 'simulations' && <SimulationsPage />}

            {route === 'reader' && (
              <ReaderPage decks={decks} reading={reading} onOpen={openReader} onClose={() => setReading(null)} />
            )}

            {route === 'study' && (
              <StudyPage
                deck={decks.find((d) => d.id === activeDeckId) ?? null}
                unitFilter={studyUnits}
                levelFilter={studyLevel}
                allDecks={decks}
                onPickDeck={(id) => {
                  setActiveDeckId(id)
                  setStudyUnits(null)
                  setStudyLevel(null)
                }}
                onChanged={refresh}
              />
            )}

            {route === 'progress' && (
              <ProgressPage
                decks={decks}
                progress={progress}
                activityStat={settings.activityStat ?? 'semicircle'}
              />
            )}

            {route === 'notes' && (
              <NotesPage key={focus?.key ?? 0} initialNoteId={focus?.noteId} />
            )}

            {route === 'search' && (
              <SearchPage decks={decks} onOpen={(target) => {
                setFocus({ ...target, key: Date.now() })
                setRoute(target.route)
              }} />
            )}

            {route === 'questions' && <QuestionsPage />}
            {route === 'practice' && <PracticePage onChanged={refresh} />}

            {route === 'settings' && (
              <SettingsPage settings={settings} onSaved={setSettings} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  )
}
