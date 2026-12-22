import { writeFileSync } from "node:fs";
import { exams } from "../shared/exams";

const out = exams.flatMap((e) => e.listening.parts.map((p) => ({ exam: e.slug, part: p.part, lines: p.script })));
writeFileSync("/tmp/scripts.json", JSON.stringify(out, null, 1));
console.log("jobs:", out.length, "lines:", out.reduce((a, p) => a + p.lines.length, 0));
