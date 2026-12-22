import { describe, expect, it } from "vitest";
import { isCorrect, norm, pts, totalPoints } from "../shared/scoring";
import type { Question } from "../shared/types";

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
