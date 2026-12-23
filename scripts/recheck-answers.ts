/**
 * Recomputes the stored `answers.correct` flags with the current grading rule.
 *
 * Why: until the fix in shared/scoring.ts, a question whose key is a letter also
 * accepted any distractor that began with that letter, so some stored rows say
 * correct when the answer was wrong. This walks the stored responses and reports
 * what would change. It writes nothing unless --apply is passed, and it never
 * connects to production: it works on a SQLite file you hand it.
 *
 * Usage:
 *   npx tsx scripts/recheck-answers.ts --db local.sqlite            dry run, prints the report
 *   npx tsx scripts/recheck-answers.ts --db local.sqlite --sql      also prints the UPDATEs
 *   npx tsx scripts/recheck-answers.ts --db local.sqlite --apply    writes answers.correct
 *
 * For production, export or restore a copy of the database first, run this against
 * that copy, and take the numbers to whoever approves the write.
 */
import { DatabaseSync } from "node:sqlite";
import { exams } from "../shared/exams";
import { bandFor } from "../shared/bands";
import { isCorrect, pts } from "../shared/scoring";
import type { Question, Skill } from "../shared/types";

const args = process.argv.slice(2);
const has = (f: string) => args.includes(f);
const value = (f: string) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};

const dbPath = value("--db");
if (!dbPath) {
  console.error("Pass --db <sqlite file>. This script never opens production.");
  process.exit(2);
}

/** Every graded question in every exam, by id. */
const questions = new Map<string, Question>();
for (const exam of exams) {
  for (const part of exam.listening.parts) for (const q of part.questions) questions.set(q.id, q);
  for (const passage of exam.reading.passages) for (const q of passage.questions) questions.set(q.id, q);
}

type AnswerRow = { id: string; section_attempt_id: string; question_id: string; response: string | null; correct: number };
type SectionRow = { id: string; skill: string; raw: number | null; band: number | null };

const db = new DatabaseSync(dbPath, { readOnly: !has("--apply") });
const rows = db.prepare("SELECT id, section_attempt_id, question_id, response, correct FROM answers").all() as AnswerRow[];

const parse = (raw: string | null): string | string[] | null => {
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === "string" || Array.isArray(parsed)) return parsed as string | string[];
    return String(parsed);
  } catch {
    return raw;
  }
};

const changes: { row: AnswerRow; was: number; now: number; question: Question }[] = [];
const skipped = { writing: 0, unknown: 0 };
for (const row of rows) {
  const question = questions.get(row.question_id);
  if (!question) {
    if (/^W\d$/.test(row.question_id)) skipped.writing++;
    else skipped.unknown++;
    continue;
  }
  const now = isCorrect(question, parse(row.response)) ? 1 : 0;
  if (now !== row.correct) changes.push({ row, was: row.correct, now, question });
}

const byQuestion = changes.reduce<Record<string, number>>((m, c) => {
  m[c.question.id] = (m[c.question.id] ?? 0) + 1;
  return m;
}, {});

console.log(`rows read: ${rows.length}`);
console.log(`rows whose stored flag disagrees with the current rule: ${changes.length}`);
console.log(`per question: ${JSON.stringify(byQuestion)}`);
console.log(`skipped (writing tasks): ${skipped.writing}, skipped (question not in any exam): ${skipped.unknown}`);

console.log("");
console.log("sample (stored -> recomputed):");
for (const c of changes.slice(0, 12)) {
  console.log(
    `  ${c.question.id}  ${c.was} -> ${c.now}  response=${JSON.stringify(parse(c.row.response))}  key=${JSON.stringify(c.question.answer)}`,
  );
}

/** What the section attempt scores would become, per attempt, without writing them. */
const bySection = new Map<string, { fixed: number; total: number }>();
for (const c of changes) {
  const entry = bySection.get(c.row.section_attempt_id) ?? { fixed: 0, total: 0 };
  entry.total += 1;
  entry.fixed += (c.was ? pts(c.question) : 0) - (c.now ? pts(c.question) : 0);
  bySection.set(c.row.section_attempt_id, entry);
}

if (bySection.size) {
  const section = db.prepare("SELECT id, skill, raw, band FROM section_attempts WHERE id = ?");
  console.log("");
  console.log("section attempts whose raw score would drop (not written by this script):");
  for (const [id, entry] of bySection) {
    const row = section.get(id) as SectionRow | undefined;
    if (!row) continue;
    const newRaw = (row.raw ?? 0) - entry.fixed;
    console.log(
      `  ${id} (${row.skill})  raw ${row.raw} -> ${newRaw}  (${entry.total} answer${entry.total === 1 ? "" : "s"} to flip)`,
    );
  }
}

if (has("--sql")) {
  console.log("");
  console.log("-- statements this run would apply");
  for (const c of changes) {
    console.log(`UPDATE answers SET correct = ${c.now} WHERE id = '${c.row.id}'; -- ${c.question.id}`);
  }
}

if (!has("--apply")) {
  console.log("");
  console.log("dry run: nothing written. Re-run with --apply against a copy to write.");
  process.exit(0);
}

const update = db.prepare("UPDATE answers SET correct = ? WHERE id = ?");
db.exec("BEGIN");
try {
  for (const c of changes) update.run(c.now, c.row.id);
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
console.log(`\napplied: ${changes.length} rows updated.`);
