# Lumen Study

A clean, futuristic, cross-platform study app that turns any uploaded learning
material into summaries, flashcards, quizzes, tutoring sessions and revision
insight. Built as a responsive web app — it works on laptop, tablet and mobile
from one codebase.

## What it does (MVP)

| Area | Features |
|---|---|
| **Upload** | PDF, images/screenshots (PNG/JPG/GIF/WebP), Word `.docx`, plain text, Markdown, and ~30 code file types. Drag-drop, browse, or paste a screenshot. PowerPoint: export to PDF first. |
| **Summaries** | 7 modes — short, detailed, beginner-friendly, exam-focused, bullet points, lecture recap ("like I missed it"), and mind-map style. Definitions, equations (LaTeX), examples and processes are always preserved. Streamed live, rendered with KaTeX. |
| **Flashcards** | 9 card types: Q&A, definitions, formulas, cloze deletion, process/steps, comparisons, coding syntax, common mistakes, exam-style recall. Built-in **Anki QC mode** re-reviews every card against the source for vagueness, duplicates, length and accuracy before export. Flip-to-study mode with streak tracking. |
| **Anki export** | Anki-importable tab-separated `.txt` (with `#deck`/`#tags` headers and nested subdecks like `Physics::Electricity::Capacitors`), `.csv`, and **direct push via AnkiConnect** (create decks, add notes, skip duplicates, trigger AnkiWeb sync). |
| **Teach me** | A personal tutor that teaches the file step by step at beginner / intermediate / advanced level, checks understanding with questions, explains derivations in LaTeX and code line by line. Quick actions: "make this easier", "make this more detailed", etc. |
| **Explain screenshot** | Upload or paste any screenshot (notes, code, textbook page, whiteboard) and chat about it. |
| **Quiz / past-paper mode** | Exam-style MCQ, short-answer, calculation and coding questions generated strictly from the file, **marked harshly** with per-question feedback, model answers and weak-topic detection. |
| **Organisation** | Course hierarchy (`University > Year 1 > Physics > E&M > Capacitors`), tags, rename/move/delete, per-file dashboard, global search across files, summaries, cards and quizzes. |
| **Progress** | Day streaks, review/quiz activity, weak-topic aggregation on the main dashboard. |

### Accuracy rules baked into every prompt

- Never invent facts, equations or examples that aren't in the material.
- State explicitly when notes are unclear, incomplete or illegible.
- Extra explanation beyond the notes is always labelled **"Beyond the notes:"**.
- All maths in LaTeX; revision usefulness over prose.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
```

Then open **Settings** and paste your Anthropic API key (from
[platform.claude.com](https://platform.claude.com)). The key is stored only in
your browser and sent only to the Anthropic API. The app uses Claude Opus 4.8.

Production build: `npm run build` → static files in `dist/` (deploy anywhere).

## Anki integration

1. **File import (always works):** in any deck, download the Anki `.txt` and use
   *File → Import* in Anki. Nested subdecks are created automatically; cloze
   cards download as a separate file with the Cloze notetype header.
2. **AnkiConnect (direct push):** install the AnkiConnect add-on (code
   `2055492159`), keep Anki open, and add this app's origin to the add-on's
   `webCorsOriginList`. Then "Send to Anki" pushes cards straight into your
   decks; Anki's own sync pushes them to AnkiWeb.

> Direct AnkiWeb account access is not possible — AnkiWeb has no public API —
> so AnkiWeb syncing always goes through the local Anki client (this is also
> what every other Anki tool does).

## Architecture

```
src/
  lib/
    types.ts        # data model (files, summaries, decks, quizzes, chats, activity)
    db.ts           # promise-based IndexedDB wrapper (local-first storage)
    files.ts        # upload parsing: pdf/image → base64, docx → text (mammoth), text/code
    markdown.tsx    # markdown + KaTeX renderer
    anki.ts         # .txt/.csv export + AnkiConnect client
    ai/
      client.ts     # Anthropic SDK client (browser, user-supplied key)
      prompts.ts    # grounding rules + per-feature system prompts
      generate.ts   # summaries (streaming), flashcards + QC, quiz + harsh marking,
                    # tutor/explain chat (all JSON outputs use structured output schemas)
  state/store.tsx   # app state + IndexedDB sync + view routing
  views/            # Dashboard, Library, FileView, Search, Settings
  components/       # SummaryTab, FlashcardsTab, QuizTab, ChatTab
```

Everything is modular by feature so the roadmap items slot in without rewrites.

## Roadmap (post-MVP)

- Accounts + cloud sync (the data layer is id-keyed and flat to make this a
  storage-adapter swap)
- Spaced-repetition scheduling and reminders (activity log already exists)
- `.apkg` export (needs an in-browser SQLite + zip packer)
- Lecture-recap auto-pipeline (one click → recap + cards + quiz)
- Cross-file revision plans and richer weak-topic analytics
