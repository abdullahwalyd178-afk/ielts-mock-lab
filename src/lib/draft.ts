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
      result: draft.result ?? null,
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

export function clearPracticeDraft(storage: StorageLike): void {
  try {
    storage.removeItem(DRAFT_KEY);
    storage.removeItem(LEGACY_DRAFT_KEY);
  } catch { /* nothing to clean */ }
}
