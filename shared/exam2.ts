import type { Exam } from "./types";
import { e2Listening, e2Listening2 } from "./e2-listening";
import { e2WritingTasks, e2Speaking } from "./e2-writing";
import { e2Reading } from "./e2-reading";
import { e2Reading2 } from "./e2-reading-2";
import { e2Reading3 } from "./e2-reading-3";
import { e2ListeningExtra } from "./e2-listening-extra";

export const exam2: Exam = {
  slug: "academic-2",
  title: "Academic Mock 2",
  level: "IELTS Academic",
  listening: {
    minutes: 30,
    parts: [...e2Listening, ...e2Listening2].map((part) => {
      const extra = e2ListeningExtra[part.part] ?? [];
      const closing = part.script[part.script.length - 1];
      return { ...part, script: [...part.script.slice(0, -1), ...extra, closing] };
    }),
  },
  reading: { minutes: 60, passages: [...e2Reading, ...e2Reading2, ...e2Reading3] },
  writing: { minutes: 60, tasks: e2WritingTasks },
  speaking: e2Speaking,
};
