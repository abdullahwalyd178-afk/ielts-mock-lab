import { writeFileSync } from "node:fs";
import { exam } from "../shared/exam";

const all = exam.listening.parts;
const out = all.map((p) => ({ part: p.part, lines: p.script }));
writeFileSync("/tmp/scripts.json", JSON.stringify(out, null, 1));
console.log("parts:", out.length, "lines:", out.reduce((a, p) => a + p.lines.length, 0));
