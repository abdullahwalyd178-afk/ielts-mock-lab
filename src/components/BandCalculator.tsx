import { useState } from "react";
import { motion } from "framer-motion";
import { bandFor, overallBand, bandLabel } from "@shared/bands";

export default function BandCalculator() {
  const [listening, setListening] = useState(30);
  const [reading, setReading] = useState(27);
  const [writing, setWriting] = useState(6);
  const [speaking, setSpeaking] = useState(6);

  const lb = bandFor("listening", listening, 40);
  const rb = bandFor("reading", reading, 40);
  const overall = overallBand([lb, rb, writing, speaking]) ?? 0;

  const rows = [
    { key: "Listening", raw: `${listening}/40`, band: lb, control: (
      <input type="range" min={0} max={40} value={listening} onChange={(e) => setListening(Number(e.target.value))} aria-label="Listening raw score" />
    ) },
    { key: "Reading", raw: `${reading}/40`, band: rb, control: (
      <input type="range" min={0} max={40} value={reading} onChange={(e) => setReading(Number(e.target.value))} aria-label="Reading raw score" />
    ) },
    { key: "Writing", raw: "band", band: writing, control: (
      <input type="range" min={0} max={9} step={0.5} value={writing} onChange={(e) => setWriting(Number(e.target.value))} aria-label="Writing band" />
    ) },
    { key: "Speaking", raw: "band", band: speaking, control: (
      <input type="range" min={0} max={9} step={0.5} value={speaking} onChange={(e) => setSpeaking(Number(e.target.value))} aria-label="Speaking band" />
    ) },
  ];

  return (
    <div className="calc">
      <div className="calcrows">
        {rows.map((r) => (
          <div key={r.key} className="calcrow">
            <span className="calckey">{r.key}</span>
            <span className="calcraw">{r.raw}</span>
            {r.control}
            <span className="calcband">{r.band.toFixed(1)}</span>
          </div>
        ))}
      </div>
      <motion.div className="calcresult" key={overall} initial={{ scale: 0.96, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 22 }}>
        <span className="calclabel">Overall band</span>
        <span className="calcvalue">{overall.toFixed(1)}</span>
        <span className="calcdesc">{bandLabel(overall)}</span>
      </motion.div>
    </div>
  );
}
