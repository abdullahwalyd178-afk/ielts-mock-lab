import type { Exam, Skill } from "./types";
import { exam } from "./exam";
import { exam2 } from "./exam2";

export const exams: Exam[] = [exam, exam2];

export function getExam(slug: string | null | undefined): Exam {
  return exams.find((e) => e.slug === slug) ?? exams[0];
}

export function questionCount(e: Exam, skill: Skill): number {
  if (skill === "listening") return e.listening.parts.reduce((n, p) => n + p.questions.length, 0);
  if (skill === "reading") return e.reading.passages.reduce((n, p) => n + p.questions.length, 0);
  if (skill === "writing") return e.writing.tasks.length;
  return 0;
}
