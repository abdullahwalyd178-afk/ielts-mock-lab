import type { Exam } from "./types";
import { listeningParts } from "./listening";
import { listeningParts2 } from "./listening-2";
import { readingPassages } from "./reading";
import { readingPassages2 } from "./reading-2";
import { readingPassages3 } from "./reading-3";

export const exam: Exam = {
  slug: "academic-1",
  title: "Academic Mock 1",
  level: "IELTS Academic",
  listening: { minutes: 30, parts: [...listeningParts, ...listeningParts2] },
  reading: { minutes: 60, passages: [...readingPassages, ...readingPassages2, ...readingPassages3] },
  writing: { minutes: 60, tasks: [] },
  speaking: {
    part1: { topic: "Introduction and interview", questions: [] },
    part2: { cue: "", points: [], prepSeconds: 60, speakSeconds: 120 },
    part3: { topic: "", questions: [] },
  },
};

export function questionCount(skill: "listening" | "reading"): number {
  if (skill === "listening") return exam.listening.parts.reduce((n, p) => n + p.questions.length, 0);
  return exam.reading.passages.reduce((n, p) => n + p.questions.length, 0);
}
