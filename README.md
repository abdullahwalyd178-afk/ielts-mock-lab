# IELTS Mock Lab

A strict, IELTS Academic style mock exam you can sit in the browser: real section clocks, one continuous
listening recording, auto-submit when the time runs out, server-side scoring and a review screen that shows
the correct answer and why.

Live: https://ielts-mock-lab.majlis-chat-sgo7.workers.dev

## What works today

- **Listening** — 4 parts, 40 questions, 30 minutes. The recording plays once: no scrub bar, no replay,
  and the parts play continuously. The clock is set by the server when the section starts, so reloading the
  page does not give you extra time. At zero it submits itself.
- **Scoring** — the browser never receives the answer key. It posts answers, the Worker marks them against
  the key and returns raw marks, the band from the published Academic conversion table, and a one-line
  reason for every question.
- **Attempts** — guest attempts and accounts, attempt history and per-section bands.

Reading, Writing and Speaking are next (see Roadmap).

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Front end | React 19 + Vite + TypeScript, Framer Motion | static assets, no server rendering needed for an exam |
| Back end | Cloudflare Worker (TypeScript, hand-written router) | one deploy target, no cold-start games, free tier |
| Database | Cloudflare D1 (SQLite) | free tier, no card, same platform as the Worker |
| Auth | cookie sessions, PBKDF2-SHA256 (120k iterations) via WebCrypto | no third-party auth dependency |
| Hosting | Cloudflare Workers + static assets | free tier, no credit card |

The Worker serves `/api/*` itself and hands everything else to the static asset bundle, so the SPA and the
API live on one origin and one free deployment.

## Free tier, plainly

Cloudflare's free plan allows 100,000 Worker requests per day and 5 GB of D1 storage. For personal mock
exams that is far more than needed; there is no card on the account and nothing here can bill.

## Run it locally

```bash
npm install
npm run build
npx wrangler d1 create ielts-mock-lab      # once, copy the database_id into wrangler.toml
npm run db:local                            # creates the tables in the local D1
npm start                                   # wrangler dev, serves the built app + API
```

`npm run dev` runs the Vite dev server for the UI only; use `npm start` when you need the API.

## Deploy

```bash
npm run build
npm run db:remote        # first time only, or after changing schema.sql
npx wrangler deploy
```

## Data model

`users` → `sessions`, `attempts` → `section_attempts` → `answers`. Exam content lives in `shared/` as typed
data (server-side only); the client receives questions with the answer and explanation stripped.

## Content and honesty

- All questions, passages and listening scripts are original, written to IELTS shape and difficulty. Nothing
  is copied from Cambridge University Press or the British Council.
- The band conversion tables are the publicly published Academic raw-score conversions.
- Listening audio is synthesised speech (Edge neural voices, one per speaker), not a real recording; real
  IELTS audio is copyrighted. It still plays once, continuously, with no replay.
- Writing and Speaking will use the official band descriptors and a self-assessment panel, not an invented
  automatic band.

## Roadmap

1. Reading: 3 passages, 40 questions, 60 minutes (in progress).
2. Writing: Task 1 with a generated chart, Task 2, word counts, descriptor-based self-marking.
3. Speaking: cue card with prep and speak timers, recorded answers, prompt bank.
4. Band history chart across attempts.
