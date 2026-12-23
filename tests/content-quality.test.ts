import { describe, it, expect } from "vitest";
import { readingPassages } from "../shared/reading";
import { readingPassages3 } from "../shared/reading-3";
import { e2Reading } from "../shared/e2-reading";
import { e2Reading3 } from "../shared/e2-reading-3";
import { listeningParts } from "../shared/listening";
import { listeningParts2 } from "../shared/listening-2";
import { e2Listening, e2Listening2 } from "../shared/e2-listening";
import { bankItems } from "../shared/bank";
import { moreItems } from "../shared/bank2";
import { LETTERS } from "../shared/scoring";
import type { Question } from "../shared/types";
import type { BankItem } from "../shared/bank";

/** One exam paper's questions, so balance is judged per paper and not only overall. */
const paper = (parts: { questions: Question[] }[]): Question[] =>
  parts.flatMap((p) => p.questions);

/** Everything that renders letter options: exam papers and both practice-bank files. */
const papers: Record<string, Question[]> = {
  "reading.ts": paper(readingPassages),
  "reading-3.ts": paper(readingPassages3),
  "e2-reading.ts": paper(e2Reading),
  "e2-reading-3.ts": paper(e2Reading3),
  "listening.ts": paper(listeningParts),
  "listening-2.ts": paper(listeningParts2),
  "e2-listening.ts (paper 1)": paper(e2Listening),
  "e2-listening.ts (paper 2)": paper(e2Listening2),
};

const mcqOf = (qs: Question[]) => qs.filter((q) => q.type === "mcq");

const keyCounts = (qs: { answer: string | string[] }[]) =>
  qs.reduce<Record<string, number>>((m, q) => {
    const k = String(q.answer);
    m[k] = (m[k] ?? 0) + 1;
    return m;
  }, {});

/** Share of each available letter, 0-1. */
const shares = (qs: { answer: string | string[] }[], n: number) =>
  Object.entries(keyCounts(qs)).map(([k, v]) => [k, v / n] as const);

describe("MCQ keys point at a real option", () => {
  const all: [string, Question][] = [
    ...Object.entries(papers).flatMap(([f, qs]) => mcqOf(qs).map((q) => [f, q] as [string, Question])),
    ...bankItems.filter((i) => i.type === "mcq").map((i) => ["bank", i as unknown as Question] as [string, Question]),
  ];

  it("every mcq has a single-letter key inside its own option list", () => {
    for (const [file, q] of all) {
      expect(q.options && q.options.length, `${file} ${q.id} has options`).toBeTruthy();
      const key = String(q.answer);
      expect(LETTERS, `${file} ${q.id} key ${key} is a letter`).toContain(key);
      expect(
        LETTERS.indexOf(key),
        `${file} ${q.id} key ${key} is inside ${q.options!.length} options`,
      ).toBeLessThan(q.options!.length);
    }
  });

  it("no mcq repeats or blanks an option", () => {
    for (const [file, q] of all) {
      const opts = (q.options ?? []).map((o) => o.trim().toLowerCase());
      expect(new Set(opts).size, `${file} ${q.id} options are distinct`).toBe(opts.length);
      expect(opts.every((o) => o.length > 0), `${file} ${q.id} options are non-empty`).toBe(true);
    }
  });
});

describe("MCQ key positions are balanced per paper", () => {
  // Balance is judged per paper: the two halves of a paper share one key set.
  const groups: Record<string, Question[]> = {
    "reading paper 1 (R11-13, R27-30)": mcqOf([...paper(readingPassages), ...paper(readingPassages3)]),
    "reading paper 2 (E2R10-13, E2R27-30)": mcqOf([...paper(e2Reading), ...paper(e2Reading3)]),
    "listening paper 1 (L11-14, L21-25)": mcqOf([...paper(listeningParts), ...paper(listeningParts2)]),
    "listening paper 2 (E1L11-14, E1L21-25)": mcqOf([...paper(e2Listening), ...paper(e2Listening2)]),
    "bank2.ts": moreItems.filter((i) => i.type === "mcq") as unknown as Question[],
    "bank.ts + bank2.ts": bankItems.filter((i) => i.type === "mcq") as unknown as Question[],
  };

  it("no key position is empty and none carries more than 40%", () => {
    for (const [name, qs] of Object.entries(groups)) {
      const n = qs.length;
      if (!n) continue;
      const available = qs.reduce((max, q) => Math.max(max, (q.options ?? []).length), 0);
      const counts = keyCounts(qs);
      for (let i = 0; i < available; i++) {
        const letter = LETTERS[i];
        const share = (counts[letter] ?? 0) / n;
        // A letter may only be absent when there are more letters than questions.
        if (n >= available) {
          expect(share, `${name}: ${letter} never used`).toBeGreaterThan(0);
        }
        expect(share, `${name}: ${letter} is ${(share * 100).toFixed(1)}%`).toBeLessThanOrEqual(0.4);
      }
    }
  });

  it("papers and bank files with 12+ mcq stay between 20% and 35%", () => {
    for (const [name, qs] of Object.entries(groups)) {
      if (qs.length < 12) continue;
      for (const [letter, share] of shares(qs, qs.length)) {
        expect(share, `${name}: ${letter} is ${(share * 100).toFixed(1)}%`).toBeGreaterThanOrEqual(0.2);
        expect(share, `${name}: ${letter} is ${(share * 100).toFixed(1)}%`).toBeLessThanOrEqual(0.35);
      }
    }
  });

  it("keeps the rotation targets the audit asked for", () => {
    // 7 reading questions, 4 options: 2/1/2/2 is the flattest split possible.
    const r7 = [...mcqOf(paper(readingPassages)), ...mcqOf(paper(readingPassages3))];
    expect(keyCounts(r7)).toEqual({ A: 2, B: 1, C: 2, D: 2 });
    const e2r8 = [...mcqOf(paper(e2Reading)), ...mcqOf(paper(e2Reading3))];
    expect(keyCounts(e2r8)).toEqual({ A: 2, B: 2, C: 2, D: 2 });
    const l9 = [...mcqOf(paper(listeningParts)), ...mcqOf(paper(listeningParts2))];
    expect(keyCounts(l9)).toEqual({ A: 3, B: 3, C: 3 });
    const e1l9 = [...mcqOf(paper(e2Listening)), ...mcqOf(paper(e2Listening2))];
    expect(keyCounts(e1l9)).toEqual({ A: 3, B: 3, C: 3 });
    const b2 = moreItems.filter((i) => i.type === "mcq") as unknown as BankItem[];
    const counts = keyCounts(b2);
    for (const letter of ["A", "B", "C", "D"]) {
      expect(counts[letter], `bank2 ${letter}`).toBeGreaterThanOrEqual(7);
      expect(counts[letter], `bank2 ${letter}`).toBeLessThanOrEqual(8);
    }
  });
});
