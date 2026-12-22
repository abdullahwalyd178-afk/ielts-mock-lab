import type { Question } from "./types";

/** Normalises an answer for comparison: case, currency signs, punctuation, spacing. */
export const norm = (s: string) =>
  s.toLowerCase().replace(/[£$]/g, "").replace(/[^a-z0-9\s.]/g, " ").replace(/\s+/g, " ").trim();

export const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

/** What a question is worth. Matching-headings and multi-answer items count double. */
export const pts = (q: Question): number =>
  typeof q.points === "number"
    ? q.points
    : q.type === "match" && /^[ivx]+$/i.test(String(q.answer))
      ? 2
      : q.type === "multi"
        ? 2
        : 1;

export function totalPoints(qs: Question[]): number {
  return qs.reduce((n, q) => n + pts(q), 0);
}

export function isCorrect(q: Question, response: string | string[] | null | undefined): boolean {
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
