export type Skill = "listening" | "reading" | "writing" | "speaking";

export type QuestionType =
  | "gap"        // form / note / sentence completion
  | "mcq"        // one correct option
  | "multi"      // choose N letters
  | "tfng"       // TRUE / FALSE / NOT GIVEN
  | "ynng"       // YES / NO / NOT GIVEN
  | "match";     // match to a list of options

export interface Question {
  id: string;
  number: number;
  type: QuestionType;
  prompt: string;
  options?: string[];
  /** correct answer, or list of answers for multi-select */
  answer: string | string[];
  /** additional accepted spellings/forms for gap fill */
  accept?: string[];
  explanation: string;
  /** marks this question is worth; 1 when unstated */
  points?: number;
  wordLimit?: string; // e.g. "ONE WORD AND/OR A NUMBER"
  group?: string;     // question-group id used for instructions
}

export interface QuestionGroup {
  id: string;
  instruction: string;
  from: number;
  to: number;
}

export interface ScriptLine {
  speaker: string; // "N" narrator, or a role key
  text: string;
}

export interface ListeningPart {
  part: number;
  title: string;
  context: string;
  groups: QuestionGroup[];
  script: ScriptLine[];
  questions: Question[];
  audio: string; // path under /audio
}

export interface ReadingPassage {
  part: number;
  title: string;
  subtitle?: string;
  body: string[]; // paragraphs
  groups: QuestionGroup[];
  questions: Question[];
}

export interface WritingTask {
  task: 1 | 2;
  minutes: number;
  minWords: number;
  prompt: string;
  /** Task 1 visual, rendered by the client */
  chart?: ChartSpec;
  guidance: string[];
}

export interface ChartSpec {
  title: string;
  unit: string;
  categories: string[];
  series: { name: string; values: number[] }[];
  kind: "bar" | "line";
}

export interface SpeakingSet {
  part1: { topic: string; questions: string[] };
  part2: { cue: string; points: string[]; prepSeconds: number; speakSeconds: number };
  part3: { topic: string; questions: string[] };
}

export interface Exam {
  slug: string;
  title: string;
  level: string;
  listening: { minutes: number; parts: ListeningPart[] };
  reading: { minutes: number; passages: ReadingPassage[] };
  writing: { minutes: number; tasks: WritingTask[] };
  speaking: SpeakingSet;
}

export interface SectionView {
  skill: Skill;
  startedAt: string;
  deadlineAt: string;
  serverNow: string;
  durationSeconds: number;
  payload: unknown;
  submitted?: boolean;
  review?: SectionReview | null;
}

export interface SectionReview {
  raw: number;
  total: number;
  band: number;
  autoSubmitted: boolean;
  questions: {
    id: string;
    number: number;
    prompt: string;
    response: string | null;
    answer: string | string[];
    correct: boolean;
    explanation: string;
  }[];
}
