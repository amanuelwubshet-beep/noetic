import type { Note } from '../shared/types'

/**
 * The note that appears on first run. It explains the whole app so a new
 * user can find their way around without reading the code.
 */
export function welcomeNote(now: string): Note {
  return {
    id: 'welcome',
    title: 'Welcome to Noetic: how everything works',
    createdAt: now,
    updatedAt: now,
    body: `WHAT THIS APP IS
Noetic turns a textbook PDF into study material. You import a PDF, an AI model reads it and writes multiple-choice questions and a summary for each unit, and then you practise those questions. The app remembers what you got right and wrong and uses that to decide when each question should come back to you.

THE SIDEBAR
Library: every deck you have made. A deck is one textbook. You can open, rename or delete decks here, and export them.
Import PDF: add a new textbook. Pick a PDF, the app reads its text, and then generates questions.
Units: one section per unit of the textbook, with its summary, key points and the questions that belong to it. You can answer the questions here.
Study: a focused practice session on one deck. A number next to Study shows how many questions are due for review today.
Progress: how much you have answered and how accurate you have been.
Notes: this page. Write and keep your own notes.
Settings: theme, the AI provider, and how the questions are generated.

GETTING STARTED
1. Open Settings and choose an AI provider. Paste its API key and press Test to confirm it works.
2. Go to Import PDF and pick a textbook PDF.
3. Start generation. The app splits the book into chunks, sends each chunk to the model, and saves the questions and unit summaries as a new deck.
4. Open Units to read the summaries and answer the questions, or open Study to practise.

HOW QUESTIONS ARE ORGANISED
Each question is a "choose the best answer" item with four options, exactly one correct. Every question records the textbook page it came from, so you can check it against the book. Questions are grouped by unit. Units show the questions tagged with their unit number. Older decks that have no tags fall back to matching questions by page range.

ANSWERING AND REVIEW
On the Units page, your first choice is the answer. It is marked right or wrong straight away, with an explanation where one exists, and the result is saved.
On the Study page, the same happens, and each card is then scheduled with the SM-2 spacing method. A card you get right comes back after a longer gap. A card you get wrong comes back soon. Cards due today are counted in the sidebar.
Your answers persist between sessions. Questions you have answered before are marked with your last result.

AI PROVIDERS
The app works with several services. You pick one as the main provider and can add fallbacks.
Ollama and LM Studio run models on your own computer. They are free and private but slower.
OpenAI, Google Gemini, Anthropic Claude, Groq, OpenRouter, Together AI and Cerebras are hosted services that need an API key. Some have free tiers and some bill per token.
OpenCode uses the account already signed in on this computer.
If the main provider is rate-limited or its key is rejected, the app moves to the next fallback so generation keeps going.
Benchmark times a real generation call on each provider so you can see which is fastest.

API KEYS AND PRIVACY
Keys are encrypted with your operating system's secure storage (Electron safeStorage) before they are written to disk. They are only sent to the provider you chose. The text of your textbook is sent to that provider when you generate questions, so use a provider you trust for copyrighted material.

LIBRARY AND EXPORT
From the Library you can export a deck as an Anki package (.apkg), a Quizlet-style CSV, a Markdown file or a printable HTML/PDF page. You can also reset a deck's progress if you want to start its schedule again.

SETTINGS
Theme: light, dark or follow the system.
Cards per chunk: how many questions to ask the model for each part of the book.
Chunk size: how many characters of text go to the model at once. Smaller chunks are more precise but take more calls.

WHERE YOUR DATA IS STORED
All data stays on this computer, in the app's data folder (on Linux, ~/.config/Noetic):
decks.json holds every deck: its units, summaries, questions and options.
state.json holds your settings (keys are encrypted), review history, per-question progress and these notes.
The app saves automatically. If you edit these files by hand, close the app first. If a file is ever unreadable, the app moves it aside as a .corrupt backup instead of deleting it.

TROUBLESHOOTING
No units or summaries in a deck: re-import the textbook with "Summarise each unit" turned on.
Scanned PDFs with no text layer need OCR first, for example with tesseract, before the app can read them.
Generation is slow or stops: check your provider's Test result and its rate limits. Cancel and run again; questions already saved are kept.
A question seems wrong: compare it with the textbook page shown under the question. Model-written questions can contain mistakes, so the book is the authority.

THE BOOKS IN THIS APP
Physics, Biology, Chemistry and English (Grade 11) decks were built from their textbooks, with questions grouped by unit. The Mathematics deck is a first pass of 76 questions across its eight units. More can be added unit by unit.`,
  }
}
