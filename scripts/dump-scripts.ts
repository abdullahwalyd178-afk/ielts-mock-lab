import { writeFileSync } from "node:fs";
import { listeningParts } from "../shared/listening";
import { listeningParts2 } from "../shared/listening-2";

const all = [...listeningParts, ...listeningParts2];
const out = all.map((p) => ({ part: p.part, lines: p.script }));
writeFileSync("/tmp/scripts.json", JSON.stringify(out, null, 1));
console.log("parts:", out.length, "lines:", out.reduce((a, p) => a + p.lines.length, 0));
