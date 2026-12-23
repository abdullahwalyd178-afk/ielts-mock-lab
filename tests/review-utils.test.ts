import { describe, expect, it } from "vitest";
import {
  buildRetryState,
  classifyOutcome,
  filterReviewItems,
  hasAnswer,
  progressLabel,
  scorePoints,
  summarizeReview,
  type ReviewItem,
} from "../shared/review-utils";
import {
  DRAFT_KEY,
  LEGACY_DRAFT_KEY,
  clearPracticeDraft,
  persistDraft,
  readPracticeDraft,
  sanitizeResult,
  writePracticeDraft,
} from "../src/lib/draft";

const item = (over: Partial<ReviewItem> & { id: string }): ReviewItem => ({
  correct: false,
  response: "",
  ...over,
});

/** A practice bank of 100 items: 2 answered right, 1 answered wrong, 97 untouched. */
const bank = (): ReviewItem[] => {
  const rows: ReviewItem[] = [];
  for (let i = 1; i <= 100; i++) {
    const id = `B${i}`;
    if (i <= 2) rows.push(item({ id, correct: true, response: "casts", topic: "vocabulary" }));
    else if (i === 15) rows.push(item({ id, correct: false, response: "wrong word", topic: "vocabulary" }));
    else rows.push(item({ id, correct: false, response: "", topic: i <= 40 ? "vocabulary" : "grammar" }));
  }
  return rows;
};

describe("classifyOutcome", () => {
  it("calls a right answer right", () => {
    expect(classifyOutcome(true, "tailed")).toBe("right");
  });
  it("calls a wrong answer wrong", () => {
    expect(classifyOutcome(false, "tentative")).toBe("wrong");
  });
  it("treats blank text as unanswered", () => {
    expect(classifyOutcome(false, "")).toBe("unanswered");
    expect(classifyOutcome(false, "   ")).toBe("unanswered");
  });
  it("treats null, undefined and an empty list as unanswered", () => {
    expect(classifyOutcome(false, null)).toBe("unanswered");
    expect(classifyOutcome(false, undefined)).toBe("unanswered");
    expect(classifyOutcome(false, [])).toBe("unanswered");
  });
  it("treats a non-empty multi-select list as answered", () => {
    expect(classifyOutcome(false, ["A", "B"])).toBe("wrong");
    expect(classifyOutcome(true, ["A", "B"])).toBe("right");
  });
});

describe("summarizeReview", () => {
  it("counts one wrong and 97 unanswered on a bank where three were answered", () => {
    const summary = summarizeReview(bank());
    expect(summary.total).toBe(100);
    expect(summary.right).toBe(2);
    expect(summary.wrong).toBe(1);
    expect(summary.unanswered).toBe(97);
    expect(summary.answered).toBe(3);
    expect(summary.wrongIds).toEqual(["B15"]);
  });
  it("reports no mistakes when everything answered is right", () => {
    const rows = [item({ id: "B1", correct: true, response: "x" }), item({ id: "B2", correct: true, response: "y" })];
    expect(summarizeReview(rows).wrong).toBe(0);
    expect(summarizeReview(rows).wrongIds).toEqual([]);
  });
  it("groups by topic when rows carry one, and by type when they do not", () => {
    const byTopic = summarizeReview([
      item({ id: "B1", correct: true, response: "a", topic: "vocabulary" }),
      item({ id: "B2", topic: "grammar" }),
    ]);
    expect(byTopic.byGroup.vocabulary).toEqual({ total: 1, right: 1, wrong: 0, unanswered: 0 });
    expect(byTopic.byGroup.grammar).toEqual({ total: 1, right: 0, wrong: 0, unanswered: 1 });
    const byType = summarizeReview([
      item({ id: "L1", correct: false, response: "A", type: "mcq" }),
      item({ id: "L2", type: "gap" }),
    ]);
    expect(byType.byGroup.mcq).toEqual({ total: 1, right: 0, wrong: 1, unanswered: 0 });
    expect(byType.byGroup.gap.unanswered).toBe(1);
  });
  it("does not break on a row with neither topic nor type", () => {
    const summary = summarizeReview([item({ id: "X1" })]);
    expect(summary.byGroup.other.total).toBe(1);
  });
});

describe("filterReviewItems", () => {
  it("shows one wrong row, not 98, for the three-answer bank", () => {
    const rows = bank();
    expect(filterReviewItems(rows, "wrong")).toHaveLength(1);
    expect(filterReviewItems(rows, "wrong")[0].id).toBe("B15");
    expect(filterReviewItems(rows, "unanswered")).toHaveLength(97);
    expect(filterReviewItems(rows, "right")).toHaveLength(2);
    expect(filterReviewItems(rows, "all")).toHaveLength(100);
  });
});

describe("buildRetryState", () => {
  it("drops only the answers that were wrong", () => {
    const answers = { B1: "casts", B15: "wrong word", B2: "throw" };
    const { nextAnswers, retrySet } = buildRetryState(answers, ["B15"]);
    expect(nextAnswers).toEqual({ B1: "casts", B2: "throw" });
    expect(retrySet).toEqual(["B15"]);
  });
  it("changes nothing when there is nothing to retry", () => {
    const answers = { B1: "casts" };
    const { nextAnswers, retrySet } = buildRetryState(answers, []);
    expect(nextAnswers).toEqual(answers);
    expect(retrySet).toEqual([]);
  });
});

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  get size() {
    return this.map.size;
  }
  keys() {
    return [...this.map.keys()];
  }
}

describe("the practice draft", () => {
  it("round-trips answers, topic, shown and result, and clears to zero keys", () => {
    const storage = new MemoryStorage();
    const result = { earned: 1, totalPoints: 2, results: [{ id: "B1", correct: true, response: "casts" }] };
    writePracticeDraft(storage, { answers: { B1: "casts" }, topic: "grammar", shown: 20, result });
    expect(readPracticeDraft(storage)).toEqual({
      answers: { B1: "casts" },
      topic: "grammar",
      shown: 20,
      result,
    });
    clearPracticeDraft(storage);
    expect(storage.size).toBe(0);
    expect(storage.getItem(DRAFT_KEY)).toBeNull();
  });

  it("keeps an empty draft out of storage instead of writing an empty object", () => {
    const storage = new MemoryStorage();
    writePracticeDraft(storage, { answers: {}, topic: "all", shown: 10, result: null });
    expect(storage.getItem(DRAFT_KEY)).toBeNull();
    expect(storage.size).toBe(0);
  });

  it("migrates the answers-only draft and drops the old key", () => {
    const storage = new MemoryStorage();
    storage.setItem(LEGACY_DRAFT_KEY, JSON.stringify({ B1: "casts", B2: "throw" }));
    const draft = readPracticeDraft(storage);
    expect(draft.answers).toEqual({ B1: "casts", B2: "throw" });
    expect(draft.topic).toBe("all");
    expect(draft.shown).toBe(10);
    writePracticeDraft(storage, draft);
    expect(storage.getItem(LEGACY_DRAFT_KEY)).toBeNull();
    expect(storage.getItem(DRAFT_KEY)).not.toBeNull();
  });

  it("survives corrupt JSON, an array and null without throwing", () => {
    for (const junk of ["{not json", '["x"]', "null", "42"]) {
      const storage = new MemoryStorage();
      storage.setItem(DRAFT_KEY, junk);
      storage.setItem(LEGACY_DRAFT_KEY, junk);
      expect(() => readPracticeDraft(storage)).not.toThrow();
      expect(readPracticeDraft(storage).answers).toEqual({});
    }
  });

  it("drops a stored result that is not a score with a row list", () => {
    for (const junk of [{}, true, "done", [], { earned: 1 }, { earned: 1, totalPoints: 2 }, { earned: 1, totalPoints: 2, results: "no" }]) {
      const storage = new MemoryStorage();
      storage.setItem(DRAFT_KEY, JSON.stringify({ v: 2, answers: { B1: "casts" }, topic: "all", shown: 10, result: junk }));
      expect(readPracticeDraft(storage).result).toBeNull();
    }
  });

  it("drops the whole result when one row in it is not a row", () => {
    expect(sanitizeResult({ earned: 1, totalPoints: 2, results: [{ id: "B1" }, 7] })).toBeNull();
    expect(sanitizeResult({ earned: 1, totalPoints: 2, results: [{ id: "B1" }] })).toEqual({
      earned: 1,
      totalPoints: 2,
      results: [{ id: "B1" }],
    });
  });

  it("does not write the draft before the page has hydrated", () => {
    const storage = new MemoryStorage();
    storage.setItem(DRAFT_KEY, JSON.stringify({ v: 2, answers: { B1: "casts" }, topic: "all", shown: 10, result: null }));
    const before = storage.getItem(DRAFT_KEY);
    // First render: the state is still empty and hydrated is false.
    expect(persistDraft(storage, false, { answers: {}, topic: "all", shown: 10, result: null })).toBe(false);
    expect(storage.getItem(DRAFT_KEY)).toBe(before);
    // After hydration the same call writes the real state.
    expect(persistDraft(storage, true, { answers: { B1: "casts" }, topic: "all", shown: 10, result: null })).toBe(true);
    expect(readPracticeDraft(storage).answers).toEqual({ B1: "casts" });
  });

  it("counts only the chosen topic when the rows are restricted to it", () => {
    const rows = bank();
    const vocabulary = rows.filter((row) => row.topic === "vocabulary");
    const scoped = summarizeReview(vocabulary);
    const whole = summarizeReview(rows);
    expect(whole.total).toBe(100);
    expect(scoped.total).toBe(vocabulary.length);
    expect(scoped.total).toBe(40);
    expect(scoped.wrong).toBe(1);
  });

  it("does not throw when storage is full", () => {
    const storage = new MemoryStorage();
    storage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    expect(() =>
      writePracticeDraft(storage, { answers: { B1: "casts" }, topic: "all", shown: 10, result: { earned: 1 } }),
    ).not.toThrow();
  });
});

describe("scorePoints", () => {
  const bank = [
    { id: "B1", topic: "vocabulary", points: 1 },
    { id: "B2", topic: "vocabulary", points: 2 },
    { id: "G1", topic: "grammar", points: 1 },
  ];
  const results = [
    { id: "B1", correct: true, points: 1 },
    { id: "B2", correct: false, points: 2 },
    { id: "G1", correct: true, points: 1 },
  ];

  it("counts the whole bank when every item is in scope", () => {
    expect(scorePoints(bank, results)).toEqual({ earned: 2, total: 4 });
  });

  it("scopes both earned and total to the items given", () => {
    const vocabulary = bank.filter((item) => item.topic === "vocabulary");
    expect(scorePoints(vocabulary, results)).toEqual({ earned: 1, total: 3 });
  });

  it("counts an unanswered item in the total but never in earned", () => {
    expect(scorePoints([{ id: "G9", points: 2 }], results)).toEqual({ earned: 0, total: 2 });
  });

  it("uses the row's points when the graded row carries them", () => {
    expect(scorePoints([{ id: "B2", points: 1 }], [{ id: "B2", correct: true, points: 2 }])).toEqual({
      earned: 2,
      total: 1,
    });
  });
});

describe("progressLabel", () => {
  it("keeps the bank's own label for the whole bank", () => {
    expect(progressLabel("all")).toBe("Bank progress");
    expect(progressLabel("")).toBe("Bank progress");
    expect(progressLabel(null)).toBe("Bank progress");
    expect(progressLabel("  ALL ")).toBe("Bank progress");
  });

  it("names the chosen topic", () => {
    expect(progressLabel("vocabulary")).toBe("Vocabulary progress");
    expect(progressLabel("word-form")).toBe("Word-form progress");
    expect(progressLabel("  grammar  ")).toBe("Grammar progress");
  });
});
