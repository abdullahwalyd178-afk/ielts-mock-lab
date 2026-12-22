import { exams, getExam, questionCount } from "../shared/exams";
import { bandFor, overallBand } from "../shared/bands";
import { writingCriteria } from "../shared/writing";
import { bankItems } from "../shared/bank";
import type { ListeningPart, Question, Skill } from "../shared/types";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ENVIRONMENT?: string;
}

type User = { id: string; name: string | null; email: string | null; is_guest: number };

const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });

const uid = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 22)}`;

/* ---------- passwords ---------- */
const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  // Workers' WebCrypto refuses PBKDF2 above 100,000 iterations, so 120k threw on every signup.
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  return `pbkdf2$100000$${hex(salt.buffer)}$${hex(bits)}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iterStr, saltHex, hashHex] = stored.split("$");
  if (scheme !== "pbkdf2") return false;
  const salt = new Uint8Array(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: Number(iterStr), hash: "SHA-256" }, key, 256);
  return timingSafeEqual(hex(bits), hashHex);
}

/** Compares two strings without leaking where they first differ. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A self-assessed band must be a real IELTS half band between 0 and 9. */
function selfBandValue(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 9) return null;
  return Math.round(v * 2) === v * 2 ? v : null;
}

/* ---------- sessions ---------- */
const SESSION_DAYS = 60;

async function createSession(env: Env, userId: string, secure: boolean): Promise<string> {
  const sid = uid("sess");
  const now = new Date();
  const exp = new Date(now.getTime() + SESSION_DAYS * 864e5);
  await env.DB.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(sid, userId, now.toISOString(), exp.toISOString()).run();
  return `sid=${sid}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? "; Secure" : ""}`;
}

function cookieOf(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

async function currentUser(req: Request, env: Env): Promise<User | null> {
  const sid = cookieOf(req, "sid");
  if (!sid) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.is_guest FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > ?`,
  ).bind(sid, new Date().toISOString()).first<User>();
  return row ?? null;
}

/* ---------- scoring ---------- */
const norm = (s: string) =>
  s.toLowerCase().replace(/[£$]/g, "").replace(/[^a-z0-9\s.]/g, " ").replace(/\s+/g, " ").trim();

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function isCorrect(q: Question, response: string | string[] | null | undefined): boolean {
  if (response == null) return false;
  // Headings and other option lists are answered with a letter; the key may be
  // written as the heading's numeral (e.g. "ii"), so accept the matching option.
  if (typeof response === "string" && /^[A-H]$/.test(response) && q.options?.length) {
    const opt = q.options[LETTERS.indexOf(response)];
    if (opt && norm(opt).startsWith(norm(String(q.answer)))) return true;
  }
  const given = Array.isArray(response) ? response.map(norm).sort().join("|") : norm(response);
  const want = Array.isArray(q.answer) ? q.answer.map(norm).sort().join("|") : norm(q.answer);
  if (given === want) return true;
  if (typeof response === "string" && q.accept?.some((a) => norm(a) === norm(response))) return true;
  return false;
}

function questionsOf(ex: ReturnType<typeof getExam>, skill: Skill): Question[] {
  if (skill === "listening") return ex.listening.parts.flatMap((p) => p.questions);
  if (skill === "reading") return ex.reading.passages.flatMap((p) => p.questions);
  return [];
}

function sanitizeReading(passages: any[]) {
  return passages.map((p) => ({
    part: p.part, title: p.title, subtitle: p.subtitle, body: p.body, groups: p.groups,
    questions: p.questions.map((q: Question) => ({
      id: q.id, number: q.number, type: q.type, prompt: q.prompt, options: q.options, wordLimit: q.wordLimit, group: q.group, points: pts(q),
    })),
  }));
}

const pts = (q: Question): number =>
  typeof q.points === "number"
    ? q.points
    : q.type === "match" && /^[ivx]+$/i.test(String(q.answer))
      ? 2
      : q.type === "multi"
        ? 2
        : 1;

function totalPoints(qs: Question[]): number {
  return qs.reduce((n, q) => n + pts(q), 0);
}

function sanitizeListening(parts: ListeningPart[]) {
  return parts.map((p) => ({
    part: p.part,
    title: p.title,
    context: p.context,
    audio: p.audio,
    groups: p.groups,
    questions: p.questions.map((q) => ({
      id: q.id, number: q.number, type: q.type, prompt: q.prompt, options: q.options, wordLimit: q.wordLimit, group: q.group,
    })),
  }));
}

/* ---------- helpers ---------- */
async function readJson<T>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { return {} as T; }
}

const sectionMinutes = (ex: ReturnType<typeof getExam>, skill: Skill) =>
  skill === "listening" ? ex.listening.minutes
  : skill === "reading" ? ex.reading.minutes
  : skill === "writing" ? ex.writing.minutes
  : 14;

async function reviewOf(env: Env, sectionId: string) {
  const rows = await env.DB.prepare("SELECT question_id, response, correct FROM answers WHERE section_attempt_id = ?")
    .bind(sectionId).all<{ question_id: string; response: string; correct: number }>();
  const byId = new Map(rows.results.map((r) => [r.question_id, r]));
  return byId;
}

/* ---------- routes ---------- */
async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]
  const path = parts.slice(1);
  const method = req.method;
  const secure = url.protocol === "https:";

  if (path[0] === "auth") {
    const action = path[1];
    if (method === "POST" && action === "guest") {
      const id = uid("usr");
      await env.DB.prepare("INSERT INTO users (id, name, is_guest, created_at) VALUES (?, ?, 1, ?)")
        .bind(id, "Guest", new Date().toISOString()).run();
      const cookie = await createSession(env, id, secure);
      return json({ user: { id, name: "Guest", email: null, isGuest: true } }, 200, { "set-cookie": cookie });
    }
    if (method === "POST" && (action === "register" || action === "login")) {
      const body = await readJson<{ email?: string; password?: string; name?: string }>(req);
      const email = (body.email ?? "").trim().toLowerCase();
      const password = body.password ?? "";
      if (!email.includes("@") || password.length < 8) return json({ error: "Enter a valid email and a password of at least 8 characters." }, 400);
      if (action === "register") {
        const exists = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
        if (exists) return json({ error: "That email already has an account. Sign in instead." }, 409);
        const id = uid("usr");
        const hash = await hashPassword(password);
        await env.DB.prepare("INSERT INTO users (id, name, email, password_hash, is_guest, created_at) VALUES (?, ?, ?, ?, 0, ?)")
          .bind(id, body.name?.trim() || email.split("@")[0], email, hash, new Date().toISOString()).run();
        const cookie = await createSession(env, id, secure);
        return json({ user: { id, name: body.name ?? null, email, isGuest: false } }, 200, { "set-cookie": cookie });
      }
      const user = await env.DB.prepare("SELECT id, name, email, is_guest, password_hash FROM users WHERE email = ?")
        .bind(email).first<User & { password_hash: string }>();
      if (!user || !user.password_hash || !(await verifyPassword(password, user.password_hash)))
        return json({ error: "Email or password is not correct." }, 401);
      const cookie = await createSession(env, user.id, secure);
      return json({ user: { id: user.id, name: user.name, email: user.email, isGuest: false } }, 200, { "set-cookie": cookie });
    }
    if (method === "POST" && action === "upgrade") {
      // A guest keeps every attempt: the same user row simply gains an email and a password.
      const me = await currentUser(req, env);
      if (!me) return json({ error: "Start a session first." }, 401);
      if (!me.is_guest) return json({ error: "This session already has an account. Sign in instead." }, 409);
      const body = await readJson<{ email?: string; password?: string; name?: string }>(req);
      const email = (body.email ?? "").trim().toLowerCase();
      const password = body.password ?? "";
      if (!email.includes("@") || password.length < 8)
        return json({ error: "Enter a valid email and a password of at least 8 characters." }, 400);
      const taken = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
      if (taken) return json({ error: "That email already has an account. Sign in instead." }, 409);
      const hash = await hashPassword(password);
      const name = body.name?.trim() || email.split("@")[0];
      await env.DB.prepare("UPDATE users SET email = ?, name = ?, password_hash = ?, is_guest = 0 WHERE id = ?")
        .bind(email, name, hash, me.id).run();
      return json({ user: { id: me.id, name, email, isGuest: false } });
    }
    if (method === "POST" && action === "logout") {
      const sid = cookieOf(req, "sid");
      if (sid) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
      const secureLogout = new URL(req.url).protocol === "https:" ? "; Secure" : "";
      return json({ ok: true }, 200, { "set-cookie": `sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureLogout}` });
    }
    return json({ error: "Not found" }, 404);
  }

  const user = await currentUser(req, env);
  if (!user) return json({ error: "Sign in to continue." }, 401);

  if (path[0] === "bank") {
    if (method === "GET" && path.length === 1) {
      return json({
        items: bankItems.map(({ answer, accept, explanation, ...rest }) => rest),
        totalPoints: bankItems.reduce((n, i) => n + i.points, 0),
      });
    }
    if (method === "POST" && path[1] === "check") {
      const body = await readJson<{ answers?: Record<string, string> }>(req);
      const given = body.answers ?? {};
      let earned = 0;
      const results = bankItems.map((item) => {
        const response = given[item.id] ?? "";
        const ok =
          norm(response) === norm(item.answer) || (item.accept ?? []).some((a) => norm(a) === norm(response));
        if (ok) earned += item.points;
        const answerText = item.type === "mcq" ? (item.options?.["ABCD".indexOf(item.answer)] ?? item.answer) : item.answer;
        return { id: item.id, correct: ok, response, answer: item.answer, answerText, explanation: item.explanation, points: item.points };
      });
      return json({ earned, totalPoints: bankItems.reduce((n, i) => n + i.points, 0), results });
    }
  }

  if (path[0] === "me" && method === "GET")
    return json({ user: { id: user.id, name: user.name, email: user.email, isGuest: !!user.is_guest } });

  if (path[0] === "exams" && method === "GET") {
    return json({
      exams: exams.map((e) => ({
        slug: e.slug, title: e.title, level: e.level,
        sections: [
          { skill: "listening", minutes: e.listening.minutes, questions: questionCount(e, "listening"), ready: e.listening.parts.length > 0 },
          { skill: "reading", minutes: e.reading.minutes, questions: questionCount(e, "reading"), ready: e.reading.passages.length > 0 },
          { skill: "writing", minutes: e.writing.minutes, questions: e.writing.tasks.length * 2, ready: e.writing.tasks.length > 0 },
          { skill: "speaking", minutes: 14, questions: 0, ready: e.speaking.part1.questions.length > 0 },
        ],
      })),
    });
  }

  if (path[0] === "attempts") {
    if (method === "GET" && path.length === 1) {
      const rows = await env.DB.prepare(
        `SELECT a.id, a.exam_slug, a.status, a.started_at, a.completed_at, a.overall_band,
           (SELECT json_group_object(skill, band) FROM section_attempts s WHERE s.attempt_id = a.id AND s.submitted_at IS NOT NULL) AS bands
         FROM attempts a WHERE a.user_id = ? ORDER BY a.started_at DESC LIMIT 50`,
      ).bind(user.id).all();
      return json({ attempts: rows.results });
    }

    if (method === "POST" && path.length === 1) {
      const body = await readJson<{ examSlug?: string }>(req);
      const id = uid("att");
      await env.DB.prepare("INSERT INTO attempts (id, user_id, exam_slug, status, started_at) VALUES (?, ?, ?, 'in_progress', ?)")
        .bind(id, user.id, getExam(body.examSlug).slug, new Date().toISOString()).run();
      return json({ attemptId: id });
    }

    const attemptId = path[1];
    const attempt = await env.DB.prepare("SELECT * FROM attempts WHERE id = ? AND user_id = ?")
      .bind(attemptId, user.id).first<{ id: string; status: string; started_at: string; overall_band: number | null; exam_slug: string }>();
    const ex = getExam(attempt?.exam_slug);
    if (!attempt) return json({ error: "Attempt not found." }, 404);

    if (method === "GET" && path.length === 2) {
      const sections = await env.DB.prepare(
        "SELECT skill, started_at, deadline_at, submitted_at, raw, total, band FROM section_attempts WHERE attempt_id = ?",
      ).bind(attemptId).all();
      return json({ attempt, sections: sections.results });
    }

    if (method === "POST" && path.length === 3 && path[2] === "finish") {
      // Bands come from the stored section attempts, not from whatever the client claims.
      await readJson<{ writingBand?: number; speakingBand?: number }>(req);
      const bands = await env.DB.prepare("SELECT skill, band FROM section_attempts WHERE attempt_id = ? AND submitted_at IS NOT NULL")
        .bind(attemptId).all<{ skill: string; band: number }>();
      const map = Object.fromEntries(bands.results.map((r) => [r.skill, r.band]));
      const writingBand = map.writing ?? null;
      const speakingBand = map.speaking ?? null;
      const overall = overallBand([map.listening ?? null, map.reading ?? null, writingBand, speakingBand]);
      // COALESCE keeps an already stored self band when this call does not carry one.
      await env.DB.prepare(
        "UPDATE attempts SET status = 'completed', completed_at = ?, overall_band = ?, self_writing_band = COALESCE(?, self_writing_band), self_speaking_band = COALESCE(?, self_speaking_band) WHERE id = ?",
      ).bind(new Date().toISOString(), overall, writingBand, speakingBand, attemptId).run();
      return json({ overallBand: overall });
    }

    if (path[2] === "sections" && path[3]) {
      const skill = path[3] as Skill;
      if (!["listening", "reading", "writing", "speaking"].includes(skill)) return json({ error: "Unknown section." }, 400);

      if (method === "GET") {
        let row = await env.DB.prepare("SELECT * FROM section_attempts WHERE attempt_id = ? AND skill = ?")
          .bind(attemptId, skill).first<{ id: string; started_at: string; deadline_at: string; submitted_at: string | null; raw: number | null; total: number | null; band: number | null; auto_submitted: number }>();

        if (!row) {
          const now = new Date();
          const deadline = new Date(now.getTime() + sectionMinutes(ex, skill) * 60000);
          const id = uid("sec");
          await env.DB.prepare(
            "INSERT INTO section_attempts (id, attempt_id, skill, started_at, deadline_at, total) VALUES (?, ?, ?, ?, ?, ?)",
          ).bind(id, attemptId, skill, now.toISOString(), deadline.toISOString(), totalPoints(questionsOf(ex, skill))).run();
          row = { id, started_at: now.toISOString(), deadline_at: deadline.toISOString(), submitted_at: null, raw: null, total: totalPoints(questionsOf(ex, skill)), band: null, auto_submitted: 0 };
        }

        const base = {
          skill,
          startedAt: row.started_at,
          deadlineAt: row.deadline_at,
          serverNow: new Date().toISOString(),
          durationSeconds: sectionMinutes(ex, skill) * 60,
          submitted: !!row.submitted_at,
        };

        if (row.submitted_at) {
          const byId = await reviewOf(env, row.id);
          const qs = questionsOf(ex, skill).map((q) => {
            const a = byId.get(q.id);
            return {
              id: q.id, number: q.number, prompt: q.prompt,
              response: a ? JSON.parse(a.response) : null, points: pts(q),
              answer: q.answer, correct: !!a?.correct, explanation: q.explanation,
            };
          });
          const vlog = await env.DB.prepare("SELECT violations, violation_log FROM section_attempts WHERE id = ?").bind(row.id).first<{ violations: number; violation_log: string | null }>();
          return json({ ...base, payload: null, review: { raw: row.raw, total: row.total, band: row.band, autoSubmitted: !!row.auto_submitted, violations: vlog?.violation_log ? JSON.parse(vlog.violation_log) : [], questions: qs } });
        }

        const payload =
          skill === "listening" ? { parts: sanitizeListening(ex.listening.parts) }
          : skill === "reading" ? { passages: sanitizeReading(ex.reading.passages) }
          : skill === "writing" ? { tasks: ex.writing.tasks, criteria: writingCriteria }
          : skill === "speaking" ? { set: ex.speaking }
          : null;
        return json({ ...base, payload });
      }

      if (method === "POST" && path[4] === "submit" && skill === "speaking") {
        const body = await readJson<{ selfBand?: number; violations?: { type: string; at: string }[] }>(req);
        const row = await env.DB.prepare("SELECT * FROM section_attempts WHERE attempt_id = ? AND skill = ?")
          .bind(attemptId, skill).first<{ id: string; submitted_at: string | null }>();
        if (!row) return json({ error: "Start the section before submitting." }, 400);
        if (row.submitted_at) return json({ error: "This section was already submitted." }, 409);
        const band = selfBandValue(body.selfBand) ?? 0;
        const vlog = Array.isArray((body as any).violations) ? (body as any).violations.slice(0, 50) : [];
        await env.DB.prepare("UPDATE section_attempts SET submitted_at = ?, raw = 0, total = 0, band = ?, violations = ?, violation_log = ? WHERE id = ?")
          .bind(new Date().toISOString(), band, vlog.length, JSON.stringify(vlog), row.id).run();
        return json({ review: { raw: 0, total: 0, band, autoSubmitted: false, questions: [] } });
      }

      if (method === "POST" && path[4] === "submit" && skill === "writing") {
        const body = await readJson<{ texts?: Record<string, string>; selfBands?: Record<string, Record<string, number>>; violations?: { type: string; at: string }[] }>(req);
        const row = await env.DB.prepare("SELECT * FROM section_attempts WHERE attempt_id = ? AND skill = ?")
          .bind(attemptId, skill).first<{ id: string; submitted_at: string | null }>();
        if (!row) return json({ error: "Start the section before submitting." }, 400);
        if (row.submitted_at) return json({ error: "This section was already submitted." }, 409);
        const texts = body.texts ?? {};
        const self = body.selfBands ?? {};
        const count = (t?: string) => (t ? t.trim().split(/\s+/).filter(Boolean).length : 0);
        const taskBands: number[] = [];
        const stmts: D1PreparedStatement[] = [];
        for (const task of ex.writing.tasks) {
          const key = `W${task.task}`;
          const text = texts[key] ?? "";
          const marks = self[key] ?? {};
          const values = Object.values(marks).map(selfBandValue).filter((v): v is number => v != null);
          const band = values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 2) / 2 : null;
          if (band != null) taskBands.push(band);
          stmts.push(
            env.DB.prepare("INSERT INTO answers (id, section_attempt_id, question_id, response, correct) VALUES (?, ?, ?, ?, ?)")
              .bind(uid("ans"), row.id, key, JSON.stringify({ text, words: count(text), marks, band }), band != null ? 1 : 0),
          );
        }
        await env.DB.batch(stmts);
        const band = taskBands.length ? Math.round((taskBands.reduce((a, b) => a + b, 0) / taskBands.length) * 2) / 2 : 0;
        const totalWords = count(texts.W1) + count(texts.W2);
        const vlog = Array.isArray(body.violations) ? body.violations.slice(0, 50) : [];
        await env.DB.prepare("UPDATE section_attempts SET submitted_at = ?, raw = ?, total = ?, band = ?, violations = ?, violation_log = ? WHERE id = ?")
          .bind(new Date().toISOString(), totalWords, 2, band, vlog.length, JSON.stringify(vlog), row.id).run();
        return json({
          review: {
            raw: totalWords, total: 2, band, autoSubmitted: false,
            questions: ex.writing.tasks.map((task) => {
              const key = `W${task.task}`;
              const words = count(texts[key]);
              return {
                id: key, number: task.task, prompt: `Task ${task.task} · ${words} words (minimum ${task.minWords})`,
                response: String(words), answer: `${task.minWords}+`,
                correct: words >= task.minWords, explanation: words >= task.minWords ? "Word count meets the requirement." : "Under the word count: IELTS applies a penalty for short answers.",
              };
            }),
          },
        });
      }

      if (method === "POST" && path[4] === "submit") {
        const body = await readJson<{ responses?: Record<string, string | string[]>; autoSubmitted?: boolean; violations?: { type: string; at: string }[] }>(req);
        const row = await env.DB.prepare("SELECT * FROM section_attempts WHERE attempt_id = ? AND skill = ?")
          .bind(attemptId, skill).first<{ id: string; submitted_at: string | null; deadline_at: string }>();
        if (!row) return json({ error: "Start the section before submitting." }, 400);
        if (row.submitted_at) return json({ error: "This section was already submitted." }, 409);

        const responses = body.responses ?? {};
        const qs = questionsOf(ex, skill);
        const totalMarks = totalPoints(qs);
        let raw = 0;
        const stmts = qs.map((q) => {
          const response = responses[q.id] ?? null;
          const correct = isCorrect(q, response);
          if (correct) raw += pts(q);
          return env.DB.prepare("INSERT INTO answers (id, section_attempt_id, question_id, response, correct) VALUES (?, ?, ?, ?, ?)")
            .bind(uid("ans"), row.id, q.id, JSON.stringify(response), correct ? 1 : 0);
        });
        for (let i = 0; i < stmts.length; i += 40) await env.DB.batch(stmts.slice(i, i + 40));

        const band = bandFor(skill, raw, totalMarks);
        const late = Date.now() > new Date(row.deadline_at).getTime() + 5000;
        const violations = Array.isArray(body.violations) ? body.violations.slice(0, 50) : [];
        await env.DB.prepare("UPDATE section_attempts SET submitted_at = ?, raw = ?, total = ?, band = ?, auto_submitted = ?, violations = ?, violation_log = ? WHERE id = ?")
          .bind(new Date().toISOString(), raw, totalMarks, band, body.autoSubmitted || late ? 1 : 0, violations.length, JSON.stringify(violations), row.id).run();

        const byId = await reviewOf(env, row.id);
        return json({
          review: {
            raw, total: totalMarks, band, autoSubmitted: !!body.autoSubmitted || late, violations,
            questions: qs.map((q) => {
              const a = byId.get(q.id);
              return { id: q.id, number: q.number, prompt: q.prompt, response: a ? JSON.parse(a.response) : null, points: pts(q), answer: q.answer, correct: !!a?.correct, explanation: q.explanation };
            }),
          },
        });
      }
    }
  }

  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(req, env, url);
      } catch (err) {
        console.error("unhandled", err);
        return json({ error: "Server error" }, 500);
      }
    }
    const res = await env.ASSETS.fetch(req);
    // Never let a browser keep an old index.html: it points at hashed asset
    // filenames that a new deploy removes, which leaves the page unstyled.
    if ((res.headers.get("content-type") ?? "").includes("text/html")) {
      const headers = new Headers(res.headers);
      headers.set("cache-control", "no-store, must-revalidate");
      return new Response(res.body, { status: res.status, headers });
    }
    return res;
  },
};
