import { useEffect, useState } from "react";
import { api } from "../api";
import { navigate } from "../App";

function Trend({ points }: { points: { date: string; band: number }[] }) {
  if (points.length === 0) return null;
  const w = 640, h = 180, pad = 46;
  const min = Math.min(4, ...points.map((p) => p.band)) - 0.5;
  const max = Math.max(7, ...points.map((p) => p.band)) + 0.5;
  const x = (i: number) => pad + (points.length === 1 ? (w - pad * 2) / 2 : (i * (w - pad * 2)) / (points.length - 1));
  const y = (b: number) => pad + (h - pad * 2) * (1 - (b - min) / (max - min));
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.band)}`).join(" ");
  return (
    <div className="trendcard">
      <div className="trendhead">
        <h3>Overall band over time</h3>
        <span className="muted">mean of the sections you have sat</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Overall band trend">
        {[4, 5, 6, 7, 8].map((b) => (
          <g key={b}>
            <line x1={pad} x2={w - pad} y1={y(b)} y2={y(b)} stroke="rgba(255,255,255,.07)" />
            <text x={pad - 8} y={y(b) + 4} textAnchor="end" fontSize="11" fill="#93a0bd">{b.toFixed(1)}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke="url(#g)" strokeWidth="2.5" strokeLinejoin="round" />
        <defs>
          <linearGradient id="g" x1="0" x2="1">
            <stop offset="0" stopColor="#f97316" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.band)} r="4.5" fill="#12161f" />
            <text x={x(i)} y={y(p.band) - 12} textAnchor="middle" fontSize="11" fill="#cbd5e1">{p.band.toFixed(1)}</text>
            <text x={x(i)} y={h - 8} textAnchor="middle" fontSize="10" fill="#93a0bd">{p.date}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function History() {
  const [rows, setRows] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api.history().then((r) => setRows(r.attempts)).catch((e) => setErr(e.message)); }, []);

  const bands = rows.map((r) => r.overall_band).filter((b) => typeof b === "number") as number[];
  const points = rows
    .filter((r) => typeof r.overall_band === "number")
    .slice()
    .reverse()
    .map((r) => ({ band: r.overall_band as number, date: new Date(r.started_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) }));

  return (
    <div className="landing history">
      <header className="nav">
        <div className="brand"><span className="mark">9</span> IELTS Mock Lab</div>
        <nav>
          <button className="ghost" onClick={() => navigate("/practice")}>Practice bank</button>
          <button className="ghost" onClick={() => navigate("/auth")}>Account</button>
          <button className="ghost" onClick={() => navigate("/")}>New attempt</button>
        </nav>
      </header>
      <main>
        <h1 className="pagetitle">Your attempts</h1>
        {err && <p className="error">{err}</p>}
        {rows.length === 0 && !err && <p className="lede">Nothing yet. Sit a section and it will appear here with its band.</p>}
        {bands.length > 0 && (
          <div className="trend">
            <span>Best overall</span>
            <b>{Math.max(...bands).toFixed(1)}</b>
            <span>Attempts</span>
            <b>{rows.length}</b>
          </div>
        )}
        <Trend points={points} />
        <div className="attemptlist">
          {rows.map((r) => {
            let b: Record<string, number> = {};
            try { b = r.bands ? JSON.parse(r.bands) : {}; } catch { b = {}; }
            return (
              <div key={r.id} className="attemptrow">
                <div>
                  <b>{new Date(r.started_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</b>
                  <span className="sub"> · {r.status === "completed" ? "completed" : "in progress"}</span>
                </div>
                <div className="chips">
                  {Object.entries(b).map(([k, v]) => <span key={k} className="chip">{k} {String(v)}</span>)}
                  {r.overall_band != null && <span className="chip strong">overall {r.overall_band}</span>}
                </div>
                <div className="sectrow">
                  {(["listening", "reading", "writing", "speaking"] as const).map((sk) => {
                    const done = b[sk] != null;
                    return (
                      <button
                        key={sk}
                        className={`ghost small ${done ? "done" : ""}`}
                        title={done ? `${sk} submitted` : `Open ${sk}`}
                        onClick={() => navigate(sk === "listening" ? `/exam/${r.id}` : `/exam/${r.id}/${sk}`)}
                      >
                        {done ? "✓ " : ""}{sk}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
