# IELTS Mock Lab

A strict IELTS Academic mock exam you can sit in the browser: real section clocks, one continuous listening
recording, auto-submit when time runs out, server-side scoring, integrity logging, and a review that shows the
right answer and why.

Live: https://ielts-mock-lab.majlis-chat-sgo7.workers.dev

Everything runs on Cloudflare's free tier (Worker + D1 + static assets). No credit card, no paid plan, no
third-party service holding the papers.

**Accounts are optional.** You can start a paper straight away as a guest, and the attempt is saved in that
browser. Adding an account (email and password, on `/auth`) keeps the attempts you have already sat and takes
them with you to another device. Nothing is behind a login except your own history.

## What is in it

Two complete papers, `academic-1` and `academic-2`, picked from the landing page:

- **Listening** - 4 parts, 40 questions, 30 minutes. The recording is one continuous file per part: no scrub
  bar, no replay, and the parts play back to back. The clock is set by the server when the section opens, so a
  reload does not buy extra time, and the paper submits itself at zero.
- **Reading** - 3 passages, 40 questions, 60 minutes, same clock rules.
- **Writing** - Task 1 with a generated chart and Task 2, 60 minutes, live word counts. You mark yourself
  against the four public criteria for each task and the band is the mean.
- **Speaking** - the three parts with the real timings: Part 1 questions, a cue card with one minute of
  preparation and two minutes of talking, then Part 3 discussion. The microphone records your answers locally
  with a level meter; you can play each take back and download it before rating yourself.

Every question carries a visible point value (matching-headings and multi-answer items are worth 2, others 1
or 3), and the band is computed from points, not from the count of questions.

**Practice bank** at `/practice`: 100 short items in six topics - vocabulary, grammar, reading, paraphrase,
collocation, word-form - 161 points in total. Answers are checked on the server, so the key never ships to the
browser, and each item returns an explanation.

## Integrity during a paper

The paper records what a browser can actually observe, and the result screen says exactly that:

| Signal | What happens |
| --- | --- |
| Tab switch or minimise | logged as "left the paper", warning shown, appears in the result |
| Copy, cut, paste, right-click, Ctrl+C/X/V/U/P | blocked and logged |
| Window loses focus | logged only if the paper stayed visible and unfocused for over a second, and never while the camera is being requested |
| Machine translation | **prevented** where the browser honours it: `translate="no"` on the document and the paper, plus the notranslate meta. **Detected** where it is not: a translated document state, a changed page language, a translate toolbar, or the paper's text being rewritten |
| Camera (optional) | on demand, with face detection where the browser supports it: camera stopped, covered, too dark, permission refused, no face in frame |

What it cannot do, and does not claim: a web page cannot list or block installed extensions, cannot see a
phone translating the screen, and cannot prove who is in the room. The camera is evidence, not proof.

## Stack

| Layer | Choice |
| --- | --- |
| Front end | React 19 + Vite + TypeScript, Framer Motion |
| Back end | Cloudflare Worker, hand-written router (`worker/index.ts`) |
| Database | Cloudflare D1 (SQLite) |
| Auth | cookie sessions, PBKDF2-SHA256 (100,000 iterations, the Workers ceiling) via WebCrypto |
| Tests | Vitest for the pure logic, plus a contract script against a running worker |

The browser never receives the answer key. It posts answers; the worker marks them, stores them, and returns
raw points, the band from the published Academic conversion tables, and a reason per question.

## Run it locally

```bash
npm install
npx wrangler d1 create ielts-mock-lab        # once, then paste the id into wrangler.toml
npm run db:local                             # schema for the local D1
npm run dev                                  # vite dev server
npm start                                    # worker + static assets on :8787 (wrangler dev)
```

`npm run dev` alone serves the SPA but not the API; use `npm start` for the full app.

## Deploy

```bash
npm run typecheck && npm run build
rm -rf .wrangler          # stale asset manifest otherwise serves old file names
npx wrangler deploy
```

After a deploy, Cloudflare can serve the previous asset filenames for ~20-30 seconds. `public/_headers` sets
`Cache-Control: no-store` on `/` and `/index.html`, but a hard reload in that window is normal.

Database changes: `schema.sql` is the current shape. For a database created before the integrity columns
existed, run `migrations/0001_integrity.sql` once:

```bash
npx wrangler d1 execute ielts-mock-lab --remote --file=migrations/0001_integrity.sql
```

## Tests

```bash
npm run typecheck     # tsc --noEmit
npm test              # vitest: scoring (isCorrect, points) and bands (bandFor, overallBand)

# contract test, against a local worker and local D1
npm run db:local
npm start                                   # wrangler dev on :8787
API_BASE=http://127.0.0.1:8787 node tests/api-contract.mjs

# or against the deployed worker (this creates real rows in the live database)
API_BASE=https://ielts-mock-lab.majlis-chat-sgo7.workers.dev node tests/api-contract.mjs
```

The contract script walks the real HTTP surface: register, sign in, a wrong password, logout, a guest attempt,
a section scoring out of its points, integrity events coming back with the review, `/finish` using the stored
bands rather than anything the client claims, and a second `/finish` not wiping them. All 13 checks pass
against local D1.

## Layout

```
shared/     exam papers, practice bank, scoring, band tables, types (used by both sides)
worker/     the API: auth, attempts, section clocks, scoring, integrity storage
src/        the SPA: landing, exam runners, practice bank, history, account
public/     generated listening audio and headers
scripts/    audio generation (edge-tts) and the script dump used to produce it
tests/      vitest unit tests and the API contract script
```

## Honest limits

- The listening recordings are synthesised speech, one voice per speaker, not a Cambridge recording.
- The questions are original, written to the same shape and difficulty; nothing is copied from Cambridge or
  the British Council.
- Writing and Speaking are self-marked against the public descriptors, not machine-graded. You get the clock,
  the word counts and the four criteria to mark yourself against; no software here claims to produce a real
  examiner's band for them.
- The camera and the integrity log are what a browser can see. They are not a proctoring service.
