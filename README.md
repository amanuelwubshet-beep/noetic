# Noetic

Turn PDF textbooks into flashcards and practice questions. A standalone
desktop app for Linux and Windows — no browser, no server, works offline.

![Library](docs/library.png)

## What it does

1. **Import** a PDF textbook. The text layer is extracted, chapters are
   detected, and the content is split into study-sized sections.
2. **Generate** cards from each section using a local or cloud AI model:
   flashcards, multiple choice, true/false, short answer and fill-in-the-blank.
3. **Study** with spaced repetition (SM-2). Weak cards resurface on schedule;
   cards you consistently get right fade into longer intervals.
4. **Track** accuracy, streaks, mastery and review history.
5. **Export** to Anki, Quizlet, Markdown or a printable sheet.

## Requirements

- Linux or Windows, x64
- An AI model. Either:
  - **Ollama** (recommended, free and private) — <https://ollama.com>
  - An OpenAI-compatible API key (OpenAI, Groq, OpenRouter, Together, LM Studio…)
  - A Google Gemini API key
  - An Anthropic API key for Claude (Haiku 5.5 is the default; Sonnet and Opus are also available)

## Install

### Linux

Download the `.AppImage` — no installation, no setup:

```bash
chmod +x Noetic-1.0.0.AppImage
./Noetic-1.0.0.AppImage
```

Or the `.deb`:

```bash
sudo apt install ./noetic_1.0.0_amd64.deb
```

### Windows

Run `Noetic Setup 1.0.0.exe` and follow the installer, or use the
portable `Noetic 1.0.0.exe`, which needs no installation.

> The Windows build is unsigned, so SmartScreen will warn on first run.
> Choose **More info → Run anyway**.

## First run

**1. Pull a model** (if using Ollama):

```bash
ollama pull gemma3:4b
```

Sizing guide, roughly:

| Model | RAM | Notes |
|---|---|---|
| `gemma3:4b` | ~3.5 GB | Good default. Runs on most laptops. |
| `qwen2.5:7b` | ~5 GB | Better questions, noticeably slower. |
| `llama3.1:8b` | ~5.5 GB | Strongest that still fits consumer hardware. |

**2. Open Settings**, pick your provider, choose a model, and use
**Test connection** to confirm it answers.

**3. Import PDF**, drag your textbook in, set cards per section, and generate.

## Installing is one step

You don't need to build anything: download the prebuilt installer for your OS
(above) and run it. On Windows, `Noetic Setup 1.0.0.exe` is a guided wizard —
no administrator rights required; on Linux, the AppImage runs directly. If you
*are* building from source, `npm run setup` does everything (deps → build →
package) in one command. See `scripts/setup/`.

## Building from source

```bash
npm run setup      # one command: npm ci + build + package installer for this OS
# or step by step:
npm install
npm start          # build and launch
npm run dev        # hot-reload development
npm test           # PDF parser + card validation tests
npm run typecheck  # TypeScript
npm run package:linux   # AppImage + .deb
npm run package:win     # NSIS .exe + portable
npm run package:all
```

Builds land in `release/`. No native modules and no Wine are required for a
native-platform build; `npm run setup` applies a small electron-builder patch
(`scripts/patch-electron-builder.mjs`) automatically. Platform-specific setup
scripts are also in `scripts/setup/` (`setup-linux.sh`, `setup-windows.ps1`,
`setup-windows.bat`, `setup.mjs`).

### Project layout

```
src/
  main/        Electron main process
    main.ts      windows, IPC, generation orchestration
    pdf.ts       text extraction, chapter detection, chunking
    llm.ts       Ollama / OpenAI / Gemini transports
    generator.ts prompting, JSON extraction, validation
    store.ts     atomic JSON persistence
    exporter.ts  Anki, Quizlet, Markdown, printable HTML
  preload/     context-isolated bridge (no Node in the renderer)
  renderer/    React + Tailwind UI
  shared/      types and the SM-2 scheduler, used by both sides
```

## Design notes

**No native modules.** Storage is plain JSON written atomically
(temp file + rename). PDF parsing uses `pdfjs-dist` in JavaScript. This keeps
the build reproducible across platforms — no `node-gyp`, no per-platform
binaries — and your data stays readable and portable.

**Small local models are unreliable JSON emitters.** Every generation attempt
parses strictly, validates each card against the schema, and repairs bad
output up to three times by feeding the failure back to the model. Cards that
still don't validate are dropped rather than shown broken.

**Scheduling is honest.** The SM-2 implementation uses the standard ease
adjustment formula. Answering "got it right" when you guessed will still push
the card out to a longer interval.

**Secrets are encrypted.** API keys are sealed with Electron's `safeStorage`,
which uses your OS keychain (libsecret on Linux, DPAPI on Windows).

**Scanned PDFs are detected, not silently mangled.** If a PDF is mostly page
images with no text layer, the app says so instead of producing zero cards.

## Export formats

| Format | Contents |
|---|---|
| `.apkg` | Anki deck. Basic, basic-reversed, multiple-choice and cloze note types. |
| `.csv` | Quizlet-compatible `Front,Back`. |
| `.md` | Markdown with answers, explanations and correct options marked. |
| `.html` | Printable sheet with page breaks; open and print to PDF. |

## License

MIT
