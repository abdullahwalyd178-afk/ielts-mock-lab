import { describe, expect, it } from "vitest";
import { isCorrect, norm, pts, totalPoints } from "../shared/scoring";
import type { Question } from "../shared/types";
import { bankItems } from "../shared/bank";

const q = (over: Partial<Question>): Question =>
  ({ id: "q1", number: 1, type: "gap", prompt: "", answer: "", ...over }) as Question;

describe("norm", () => {
  it("ignores case, punctuation and spacing", () => {
    expect(norm("  The  Council's plan! ")).toBe("the council s plan");
  });
  it("drops currency signs so £40 and 40 match", () => {
    expect(norm("£40")).toBe("40");
  });
});

describe("isCorrect", () => {
  it("accepts an exact answer regardless of case", () => {
    expect(isCorrect(q({ answer: "tailed" }), "Tailed")).toBe(true);
  });
  it("accepts anything on the accept list", () => {
    expect(isCorrect(q({ answer: "tailed", accept: ["levelled"] }), "levelled")).toBe(true);
  });
  it("rejects a wrong answer and a blank", () => {
    expect(isCorrect(q({ answer: "tailed" }), "rose")).toBe(false);
    expect(isCorrect(q({ answer: "tailed" }), "")).toBe(false);
    expect(isCorrect(q({ answer: "tailed" }), null)).toBe(false);
  });
  it("maps a letter answer onto the option that starts with the key", () => {
    // heading answers are stored as roman numerals, answered as A-D
    const item = q({ type: "match", answer: "ii", options: ["i. First", "ii. Second", "iii. Third"] });
    expect(isCorrect(item, "B")).toBe(true);
    expect(isCorrect(item, "A")).toBe(false);
  });
  it("ignores the order of a multi-answer response", () => {
    const item = q({ type: "multi", answer: ["A", "C"] });
    expect(isCorrect(item, ["C", "A"])).toBe(true);
    expect(isCorrect(item, ["A"])).toBe(false);
  });
});

describe("points", () => {
  it("uses an explicit point value when one is set", () => {
    expect(pts(q({ points: 3 }))).toBe(3);
  });
  it("gives 2 to a matching-headings item answered with a roman numeral", () => {
    expect(pts(q({ type: "match", answer: "iv" }))).toBe(2);
  });
  it("gives 2 to a multi-answer item and 1 to everything else", () => {
    expect(pts(q({ type: "multi", answer: ["A", "B"] }))).toBe(2);
    expect(pts(q({ type: "gap", answer: "tailed" }))).toBe(1);
  });
  it("totals a question list", () => {
    expect(totalPoints([q({ points: 2 }), q({ type: "gap" }), q({ type: "multi" })])).toBe(5);
  });
});

describe("a letter key is never matched against the start of an option", () => {
  it("rejects a distractor that begins with the key letter", () => {
    const item = q({ type: "mcq", options: ["insincere", "deceptive", "dishonest", "disingenuous"], answer: "D" });
    expect(isCorrect(item, "D")).toBe(true);
    expect(isCorrect(item, "B")).toBe(false);
    expect(isCorrect(item, "C")).toBe(false);
  });
  it("still matches a text key against the option that carries it", () => {
    const item = q({ type: "match", options: ["i. first", "ii. second"], answer: "ii" });
    expect(isCorrect(item, "B")).toBe(true);
    expect(isCorrect(item, "A")).toBe(false);
  });
});

describe("the practice bank grades through the same isCorrect as an exam", () => {
  const letters = ["A", "B", "C", "D"];
  const mcq = bankItems.filter((i) => i.type === "mcq");
  const gap = bankItems.filter((i) => i.type === "gap");

  it("marks the key letter right and every other letter wrong on every mcq item", () => {
    for (const item of mcq) {
      const key = String(item.answer);
      expect(isCorrect(item, key), `${item.id} key ${key}`).toBe(true);
      for (const letter of letters.slice(0, item.options?.length ?? 0)) {
        if (letter === key) continue;
        const option = item.options?.[letters.indexOf(letter)] ?? "";
        // A duplicate option text would legitimately grade the same, so skip it.
        if (norm(option) === norm(String(item.answer))) continue;
        expect(isCorrect(item, letter), `${item.id} letter ${letter}`).toBe(false);
      }
    }
  });

  it("accepts every listed spelling on a gap item and rejects a nonsense word", () => {
    for (const item of gap) {
      expect(isCorrect(item, String(item.answer)), `${item.id} key`).toBe(true);
      for (const word of item.accept ?? []) {
        expect(isCorrect(item, word), `${item.id} accept ${word}`).toBe(true);
      }
      expect(isCorrect(item, "zzz-not-an-answer"), `${item.id} nonsense`).toBe(false);
    }
  });

  it("treats an empty response as wrong everywhere", () => {
    for (const item of bankItems) {
      expect(isCorrect(item, ""), `${item.id} empty`).toBe(false);
      expect(isCorrect(item, null), `${item.id} null`).toBe(false);
    }
  });
});
