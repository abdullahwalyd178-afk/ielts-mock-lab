/**
 * The practice bank's saved work.
 *
 * The first version stored only the answers under `ielts_bank_draft_v1`; this one
 * keeps the answers, the chosen topic, how many items were shown and the last
 * check result, so a reload during review does not lose the student's place. A
 * draft written by the old version is migrated on read instead of being dropped.
 *
 * Storage is injected so this stays testable without a browser.
 */

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type Answers = Record<string, string | string[]>;

export interface PracticeDraft {
  answers: Answers;
  topic: string;
  shown: number;
  result: unknown;
}

export interface PracticeResult {
  earned: number;
  totalPoints: number;
  results: Array<{ id: string; correct?: boolean; response?: string | string[] | null }>;
}

export const DRAFT_KEY = "ielts_bank_draft_v2";
export const LEGACY_DRAFT_KEY = "ielts_bank_draft_v1";
export const FIRST_PAGE = 10;

/** Keeps only plain string values, so a corrupt draft cannot poison the page state. */
export function sanitizeAnswers(raw: unknown): Answers {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const clean: Answers = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string") clean[key] = value;
    else if (Array.isArray(value) && value.every((part) => typeof part === "string")) clean[key] = value as string[];
  }
  return clean;
}

/**
 * A stored result is only usable when it carries a score and a row list. A truthy
 * but broken value would disable every input and render an empty score card, so
 * anything that does not match is dropped instead of restored.
 */
export function sanitizeResult(raw: unknown): PracticeResult | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const draft = raw as Record<string, unknown>;
  if (typeof draft.earned !== "number" || !Number.isFinite(draft.earned)) return null;
  if (typeof draft.totalPoints !== "number" || !Number.isFinite(draft.totalPoints)) return null;
  if (!Array.isArray(draft.results)) return null;
  const rows = draft.results.filter(
    (row): row is PracticeResult["results"][number] =>
      !!row && typeof row === "object" && !Array.isArray(row) && typeof (row as Record<string, unknown>).id === "string",
  );
  if (rows.length !== draft.results.length) return null;
  return { earned: draft.earned, totalPoints: draft.totalPoints, results: rows };
}

const parse = (text: string | null): unknown => {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export function readPracticeDraft(storage: StorageLike): PracticeDraft {
  const empty: PracticeDraft = { answers: {}, topic: "all", shown: FIRST_PAGE, result: null };
  const current = parse(storage.getItem(DRAFT_KEY));
  if (current && typeof current === "object" && !Array.isArray(current)) {
    const draft = current as Record<string, unknown>;
    return {
      answers: sanitizeAnswers(draft.answers),
      topic: typeof draft.topic === "string" ? draft.topic : "all",
      shown: typeof draft.shown === "number" && draft.shown >= FIRST_PAGE ? draft.shown : FIRST_PAGE,
      result: sanitizeResult(draft.result),
    };
  }
  // A draft from the version that stored answers only: keep the work, start the rest fresh.
  const legacy = parse(storage.getItem(LEGACY_DRAFT_KEY));
  const answers = sanitizeAnswers(legacy);
  if (Object.keys(answers).length) return { ...empty, answers };
  return empty;
}

export function writePracticeDraft(storage: StorageLike, draft: PracticeDraft): void {
  const answers = sanitizeAnswers(draft.answers);
  const nothingToKeep = Object.keys(answers).length === 0 && draft.result == null;
  if (nothingToKeep) {
    clearPracticeDraft(storage);
    return;
  }
  try {
    storage.setItem(
      DRAFT_KEY,
      JSON.stringify({ v: 2, answers, topic: draft.topic, shown: draft.shown, result: draft.result }),
    );
    // The old key has been migrated on read; drop it so the two cannot disagree.
    storage.removeItem(LEGACY_DRAFT_KEY);
  } catch {
    // A full or blocked storage must not break the page; the answers stay in memory.
    try {
      storage.setItem(DRAFT_KEY, JSON.stringify({ v: 2, answers, topic: draft.topic, shown: draft.shown, result: null }));
    } catch { /* nothing else to do */ }
  }
}

/**
 * Writes only after the page has read what was stored. Before that, a write would
 * run with the pre-hydration state and wipe the draft on the very first render.
 */
export function persistDraft(storage: StorageLike, hydrated: boolean, draft: PracticeDraft): boolean {
  if (!hydrated) return false;
  writePracticeDraft(storage, draft);
  return true;
}

export function clearPracticeDraft(storage: StorageLike): void {
  try {
    storage.removeItem(DRAFT_KEY);
    storage.removeItem(LEGACY_DRAFT_KEY);
  } catch { /* nothing to clean */ }
}
