#!/usr/bin/env node
/**
 * Rewrites stored MCQ answers after the P0-I1 option rotation.
 *
 * Answers are stored as a letter (`answers.response`, written from
 * src/pages/ExamRunner.tsx and worker/index.ts). The rotation keeps every option
 * text and the correct answer, but moves them inside the list, so an old letter
 * would point at a different option. This script maps each stored letter through
 * the option text it used to mean:
 *
 *   old letter -> old option text -> same text in the new order -> new letter
 *
 * The chosen option and `answers.correct` never change, because both the answer
 * and the key move together.
 *
 * Usage:
 *   node scripts/migrate-mcq-answers.mjs --sql                 print the SQL, write nothing
 *   node scripts/migrate-mcq-answers.mjs --db app.sqlite       dry run against a SQLite file
 *   node scripts/migrate-mcq-answers.mjs --db app.sqlite --apply
 *
 * This script never reaches production. After review, the printed SQL is applied
 * with wrangler by whoever holds that approval:
 *   wrangler d1 execute ielts_mock_lab --remote --file=migration.sql
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const here = dirname(fileURLToPath(import.meta.url));
const map = JSON.parse(readFileSync(join(here, "mcq-rotation-map.json"), "utf8"));

const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const value = (f) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};

/** old letter -> new letter, through the option text. Throws if a text moved away. */
function letterMap(entry) {
  const pairs = entry.oldOptions.map((text, i) => {
    const j = entry.newOptions.indexOf(text);
    if (j < 0) throw new Error(`${entry.id}: option "${text}" disappeared from the new list`);
    return [LETTERS[i], LETTERS[j]];
  });
  return new Map(pairs);
}

const plans = map.map((entry) => {
  const map_ = letterMap(entry);
  const moved = [...map_].filter(([a, b]) => a !== b);
  return { ...entry, letters: map_, moved };
});

const changed = plans.filter((p) => p.moved.length);

if (has("--sql") || (!has("--db") && !has("--apply"))) {
  const out = ["-- P0-I1: stored MCQ letters after the option rotation.", "-- Review first, then apply with wrangler d1 execute ... --remote --file=<this file>.", ""];
  for (const p of changed) {
    const when = p.moved.map(([a, b]) => `WHEN '${a}' THEN '${b}'`).join(" ");
    out.push(`-- ${p.id}: key ${p.oldKey} -> ${p.newKey} ("${p.correctText}")`);
    out.push(`UPDATE answers SET response = CASE response ${when} ELSE response END`);
    out.push(` WHERE question_id = '${p.id}' AND response IN (${p.moved.map(([a]) => `'${a}'`).join(", ")});`);
  }
  out.push("");
  out.push("-- Verification: every stored letter must still point at the option it meant.");
  out.push("SELECT question_id, response, count(*) FROM answers");
  out.push(` WHERE question_id IN (${changed.map((p) => `'${p.id}'`).join(", ")}) GROUP BY 1, 2;`);
  console.log(out.join("\n"));
  process.exit(0);
}

const dbPath = value("--db");
if (!dbPath) {
  console.error("Pass --db <sqlite file> (or --sql to print the statements).");
  process.exit(2);
}

const { DatabaseSync } = await import("node:sqlite");
const db = new DatabaseSync(dbPath, { readOnly: !has("--apply") });
const ids = changed.map((p) => p.id);
const placeholders = ids.map(() => "?").join(", ");
const rows = db
  .prepare(`SELECT id, question_id, response, correct FROM answers WHERE question_id IN (${placeholders})`)
  .all(...ids);

const byQuestion = new Map(changed.map((p) => [p.id, p]));
const todo = [];
const skipped = [];
for (const row of rows) {
  const plan = byQuestion.get(row.question_id);
  const letter = String(row.response ?? "");
  if (letter.length !== 1 || !plan.letters.has(letter)) {
    skipped.push(row);
    continue;
  }
  const next = plan.letters.get(letter);
  const before = plan.oldOptions[LETTERS.indexOf(letter)];
  const after = plan.newOptions[LETTERS.indexOf(next)];
  if (before !== after) throw new Error(`${row.id}: "${before}" would become "${after}"`);
  if (next !== letter) todo.push({ ...row, from: letter, to: next, option: before });
}

console.log(`questions in the map: ${map.length} (${changed.length} with moved keys)`);
console.log(`stored rows on those questions: ${rows.length}`);
console.log(`rows to rewrite: ${todo.length}`);
console.log(`rows left alone (not a single letter): ${skipped.length}`);
const perQuestion = todo.reduce((m, r) => ({ ...m, [r.question_id]: (m[r.question_id] ?? 0) + 1 }), {});
console.log(`per question: ${JSON.stringify(perQuestion)}`);
console.log("");
console.log("sample (before -> after), option text must be identical:");
for (const r of todo.slice(0, 12)) {
  console.log(`  ${r.question_id}  ${r.from} -> ${r.to}  "${r.option}"  correct=${r.correct}`);
}
for (const r of skipped.slice(0, 5)) console.log(`  skipped ${r.question_id} "${r.response}"`);

if (!has("--apply")) {
  console.log("\ndry run: nothing written. Re-run with --apply to write.");
  process.exit(0);
}

const update = db.prepare("UPDATE answers SET response = ? WHERE id = ?");
db.exec("BEGIN");
try {
  for (const r of todo) update.run(r.to, r.id);
  db.exec("COMMIT");
} catch (e) {
  db.exec("ROLLBACK");
  throw e;
}
const after = db
  .prepare(`SELECT question_id, response, count(*) AS n FROM answers WHERE question_id IN (${placeholders}) GROUP BY 1, 2`)
  .all(...ids);
console.log(`\napplied: ${todo.length} rows updated.`);
console.log("after: " + after.map((r) => `${r.question_id}:${r.response}=${r.n}`).join(" "));
