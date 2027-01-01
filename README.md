# IELTS Prep

IELTS practice on your own computer: **Listening**, **Reading**, **Writing**, **Speaking** and full **mock exams**.
Free, no sign-up, no AI needed.

## Download: [camalzadeh.github.io/ielts-prep](https://camalzadeh.github.io/ielts-prep/)

| System | File |
|---|---|
| Windows 10/11 | [IELTS-Prep-Setup.exe](https://github.com/Camalzadeh/ielts-prep/releases/latest/download/IELTS-Prep-Setup.exe) |
| Ubuntu 22.04+ | [ielts-prep.deb](https://github.com/Camalzadeh/ielts-prep/releases/latest/download/ielts-prep.deb) |

The website shows each step with pictures, in Azerbaijani and English. Everything you do stays on
your computer.

![Dashboard with example results](site/img/dashboard.webp)

- **Listening and Reading:** a list of 222 Cambridge tests that open free on engnovate.com. Enter how many answers were
  right and the app works out the band and follows your progress.
- **Practice / Exam / Mock:** no time limit, or with the clock, or all four parts in a row.
- **Mark your own work:** for Writing and Speaking type in a band you
  know, or answer four short questions and the app works it out. It counts in your progress and mock results.
- **Learn:** strategies, model answers, vocabulary cards, writing notes (EN / AZ).

---

The rest of this page is for people who run the app from the source code.

## Run from source
**Windows:** install Python 3.11+ (tick *Add python.exe to PATH*), download this repo, double-click **`setup.bat`**.

**Ubuntu:**
```bash
sudo apt install python3 python3-venv git
git clone https://github.com/Camalzadeh/ielts-prep.git ielts && cd ielts && ./setup.sh
```
Setup creates a Python environment and makes a shortcut. `ffmpeg` is optional.

## Getting the practice tests
The tests are **not** in this repo (copyrighted Cambridge material, ~1.2 GB of audio). Every user
downloads their own copy from engnovate.com for personal study. 
Without them the app links to the tests on engnovate.com; with them it plays and marks them itself.

> **January 2027:** engnovate.com now shows answer keys only to verified accounts and limits how many tests can be
> checked (about 30 days' wait for Listening once the limit is reached). `get_tests` therefore does not work reliably any
> more. Tests that are already on your computer keep working.

| | Windows | Ubuntu |
|---|---|---|
| Everything (tests + audio, ~1.2 GB) | double-click `get_tests.bat` | `./get_tests.sh` |
| Tests only, audio streamed online | `get_tests.bat --no-audio` | `./get_tests.sh --no-audio` |
| A single test | `get_tests.bat --only cam18-listening-2` | `./get_tests.sh --only cam18-listening-2` |

- **Where from:** https://engnovate.com/ielts-reading-tests/ and https://engnovate.com/ielts-listening-tests/
  (free Cambridge IELTS 1–21 tests; premium tests are skipped). Answer keys come from engnovate's own
  checker, transcripts from the test pages.
- **Where to:** `content/tests/reading/*.json`, `content/tests/listening/*.json` (passages, questions, answers),
  `content/media/listening/<test>/part1-4.mp3` (audio), `content/_cache/` (raw pages, speeds up re-runs).
- **How long:** reading ~10 min, listening 20–60 min depending on your connection. You can stop it (Ctrl+C)
  any time; running it again skips finished tests and retries failed downloads.
- **Check:** the script validates every test at the end and prints how many tests and audio files you have.
  The app picks up new tests automatically (or Settings → *Reimport content*).
- **Problems:** "Cannot reach engnovate.com" means there's no internet connection, or the site is down; try
  later. If audio is missing, run the script again; meanwhile those parts stream from engnovate.

## Using the app
Afterwards just click the **IELTS Prep** shortcut. It starts the local server when needed and opens
http://127.0.0.1:8765. To stop the server: `launcher\stop.bat` / `launcher/stop.sh`.

First time: open **Settings → Your name**.

**Study assistant** — the **Help** button (or Alt+H) on every practice screen opens a side panel with:
tactics for the current question/task type, the word tables and phrase bank (click a word to
insert it into your essay), the rules, vocabulary and a free translator (select any text →
*Translate*). It is off during mock exams unless you allow it in Settings.

## AI feedback (optional)
The app hides its AI buttons unless one of these tools is installed. "Explain my mistakes" / "Analyse with AI" uses a coding-agent CLI installed and logged in on your
computer. The header offers the ones it finds; **Settings → AI provider** lists all of them with install steps.
- **Claude Code** — https://claude.com/claude-code (`claude` on PATH)
- **Codex** (OpenAI) — `npm install -g @openai/codex`, then `codex login` once (`codex` on PATH)
- **Antigravity** — the `agy` CLI (`~/.gemini/bin/agy`)

After installing one, press **Re-check** in Settings (or restart the app) and it appears in the header.

The app builds the context from your local database (your answers vs. the correct ones, the passage or
transcript, your essay, speaking transcript + fluency metrics) and runs the CLI with read-only access.
Analyses are saved; *Re-analyse* adds a new one and keeps the history.

## Add your own past results (optional)
Put a Word file **`My Results.docx`** in the project folder with one table:

| Link/Description | Type | Score |
|---|---|---|
| https://engnovate.com/ielts-reading-tests/cambridge-ielts-15-academic-reading-test-1/ | Reading | 7 |
| Part1 (Topic1-15) | Speaking | 6 |
| Part2 (first words of your essay…) | Writing | 6.5 |

They're imported on every start (Settings → *Reimport content* after editing) and count in
your dashboard.

## What's shared in this repo and what isn't
Shared: the app, the curated knowledge base (`knowledge/kb`), question banks (`knowledge/data`:
predicted speaking topics, real-exam writing prompts with Task-1 charts, vocabulary), titles and links of the
practice tests, and the download scripts.
**Not shared** (see `.gitignore`): anyone's personal data — databases, recordings, essays, scores, names,
chat exports — and the downloaded test files (each user fetches them with
`tools/fetch_content.py`; the test material is for personal study only).

## Licence
Free for everyone's personal study; may be shared unchanged, may not be sold. See `LICENSE`. Bundled libraries and
test material keep their own owners and licences.

## For developers
- Architecture & API contract: `ARCHITECTURE.md`. Backend `backend/app` (FastAPI, stdlib sqlite3),
  frontend `frontend/` (vanilla ES modules, no build step), AI rules `.claude/skills/ielts-analysis/SKILL.md`.
- Tests: `.venv/bin/python -m pytest backend/tests` (Windows: `.venv\Scripts\python -m pytest backend\tests`).
- AI parallelism: setting `ai_workers` (default 6).
- Installers: `packaging/` (`build_app.py` makes a self-contained folder with its own Python, then Inno Setup / `dpkg-deb`
  pack it). To release: change `VERSION`, edit `packaging/RELEASE_NOTES.md`, push a tag `vX.Y.Z`; GitHub Actions builds,
  tests and publishes both files. The website is `site/`, published on every push to `main`.
