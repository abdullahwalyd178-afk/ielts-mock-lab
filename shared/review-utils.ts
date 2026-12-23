/**
 * One place that decides what a review row is, how many there are of each kind,
 * and what a filtered view or a retry contains.
 *
 * The practice bank and the exam review both use this, so a student who answered
 * three items and missed one sees "1 wrong", never "98 wrong" - an unanswered
 * item is not a mistake.
 */

export type Outcome = "right" | "wrong" | "unanswered";
export type ReviewFilter = "all" | "wrong" | "unanswered" | "right";

/** The parts of a review row this module needs. */
export interface ReviewItem {
  id: string;
  correct: boolean;
  response?: string | string[] | null;
  /** Practice bank topic, or the question type in an exam. */
  topic?: string;
  type?: string;
}

export interface ReviewSummary {
  total: number;
  answered: number;
  right: number;
  wrong: number;
  unanswered: number;
  wrongIds: string[];
  byGroup: Record<string, { total: number; right: number; wrong: number; unanswered: number }>;
}

/** Anything a student typed, or any non-empty option list, counts as answered. */
export function hasAnswer(response: string | string[] | null | undefined): boolean {
  if (Array.isArray(response)) return response.some((part) => String(part).trim() !== "");
  if (typeof response === "string") return response.trim() !== "";
  return false;
}

export function classifyOutcome(correct: boolean, response: string | string[] | null | undefined): Outcome {
  if (correct) return "right";
  return hasAnswer(response) ? "wrong" : "unanswered";
}

/** Group a row by its topic (practice) or question type (exam); ungrouped rows count under "other". */
const groupOf = (item: ReviewItem): string => item.topic ?? item.type ?? "other";

export function summarizeReview(items: ReviewItem[]): ReviewSummary {
  const summary: ReviewSummary = {
    total: 0,
    answered: 0,
    right: 0,
    wrong: 0,
    unanswered: 0,
    wrongIds: [],
    byGroup: {},
  };
  for (const item of items) {
    const outcome = classifyOutcome(item.correct, item.response);
    const group = groupOf(item);
    const bucket = (summary.byGroup[group] ??= { total: 0, right: 0, wrong: 0, unanswered: 0 });
    summary.total += 1;
    bucket.total += 1;
    summary[outcome] += 1;
    bucket[outcome] += 1;
    if (outcome === "wrong") summary.wrongIds.push(item.id);
    if (outcome !== "unanswered") summary.answered += 1;
  }
  return summary;
}

export function filterReviewItems<T extends ReviewItem>(items: T[], mode: ReviewFilter): T[] {
  if (mode === "all") return items;
  return items.filter((item) => classifyOutcome(item.correct, item.response) === mode);
}

/**
 * Answers for everything except the items that were wrong, so a student can retry
 * only those. The retried ids come back too, to highlight them in the list.
 */
export function buildRetryState(
  answers: Record<string, string | string[]>,
  wrongIds: string[],
): { nextAnswers: Record<string, string | string[]>; retrySet: string[] } {
  const retrySet = [...new Set(wrongIds)];
  const nextAnswers = { ...answers };
  for (const id of retrySet) delete nextAnswers[id];
  return { nextAnswers, retrySet };
}

/**
 * Points earned and available for a set of items, given the graded rows.
 *
 * The bank check returns every item in the bank; a student working one topic must
 * see that topic's points, not the whole bank's, so the same scoping the counters
 * use applies here too.
 */
export function scorePoints<T extends { id: string; points: number }>(
  items: T[],
  results: { id: string; correct: boolean; points?: number }[],
): { earned: number; total: number } {
  const byId = new Map(results.map((row) => [row.id, row]));
  let earned = 0;
  let total = 0;
  for (const item of items) {
    total += item.points;
    const row = byId.get(item.id);
    if (row?.correct) earned += typeof row.points === "number" ? row.points : item.points;
  }
  return { earned, total };
}

/**
 * What to call the progress line. The bank's own label only fits the whole bank;
 * once a topic is picked, the counters under it are that topic's, so the label
 * has to say so.
 */
export function progressLabel(topic: string | null | undefined): string {
  const name = (topic ?? "").trim();
  if (!name || name.toLowerCase() === "all") return "Bank progress";
  return `${name[0].toUpperCase()}${name.slice(1)} progress`;
}
