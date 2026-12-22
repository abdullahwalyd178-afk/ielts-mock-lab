import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { navigate } from "../App";
import { useIntegrity } from "../lib/integrity";

type Task = {
  task: 1 | 2; minutes: number; minWords: number; prompt: string; guidance: string[];
  chart?: { kind: string; title: string; unit: string; categories: string[]; series: { name: string; values: number[] }[] };
};
type Criterion = { key: string; name: string; bands: { band: number; text: string }[] };

function fmt(sec: number) {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.max(0, sec) % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function Chart({ spec }: { spec: NonNullable<Task["chart"]> }) {
  const w = 620, h = 300, pad = 46, gap = 14;
  const groups = spec.categories.length;
  const max = Math.max(...spec.series.flatMap((s) => s.values)) * 1.15;
  const groupW = (w - pad * 2) / groups;
  const barW = Math.min(34, (groupW - gap) / spec.series.length);
  const colors = ["#0f172a", "#f97316", "#22d3ee", "#a78bfa"];
  return (
    <figure className="chart">
      <figcaption>{spec.title}</figcaption>
      <div className="chartscroll">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={spec.title}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = pad + (h - pad * 2) * (1 - t);
          return (
            <g key={t}>
              <line x1={pad} x2={w - pad / 2} y1={y} y2={y} stroke="#e6e8ee" />
              <text x={pad - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#8a93a6">{Math.round(max * t)}</text>
            </g>
          );
        })}
        {spec.categories.map((c, i) => (
          <g key={c}>
            {spec.series.map((s, j) => {
              const v = s.values[i];
              const barH = ((h - pad * 2) * v) / max;
              const x = pad + i * groupW + (groupW - spec.series.length * barW) / 2 + j * barW;
              return (
                <g key={s.name}>
                  <rect x={x + 2} y={h - pad - barH} width={barW - 4} height={barH} rx="3" fill={colors[j % colors.length]} />
                  <text x={x + barW / 2} y={h - pad - barH - 6} textAnchor="middle" fontSize="10.5" fill="#4a5364">{v}</text>
                </g>
              );
            })}
            <text x={pad + i * groupW + groupW / 2} y={h - pad + 18} textAnchor="middle" fontSize="11.5" fill="#4a5364">{c}</text>
          </g>
        ))}
        {spec.series.map((s, j) => (
          <g key={s.name} transform={`translate(${pad + j * 120}, ${h - 12})`}>
            <rect width="10" height="10" y="-9" rx="2" fill={colors[j % colors.length]} />
            <text x="16" y="0" fontSize="11.5" fill="#4a5364">{s.name}</text>
          </g>
        ))}
      </svg>
      </div>
      <p className="unit">{spec.unit}</p>
    </figure>
  );
}

export default function WritingRunner({ attemptId }: { attemptId: string }) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<1 | 2>(1);
  const [texts, setTexts] = useState<Record<string, string>>({ W1: "", W2: "" });
  const [left, setLeft] = useState(0);
  const [review, setReview] = useState<any>(null);
  const [marking, setMarking] = useState(false);
  const [marks, setMarks] = useState<Record<string, Record<string, number>>>({ W1: {}, W2: {} });

  // Autosave the two essays locally: 60 minutes of writing must survive a reload.
  const draftKey = `ielts_draft_${attemptId}_writing`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const saved = JSON.parse(raw) as { texts?: Record<string, string>; marks?: Record<string, Record<string, number>> };
        if (saved.texts) setTexts((prev) => ({ ...prev, ...saved.texts }));
        if (saved.marks) setMarks((prev) => ({ ...prev, ...saved.marks }));
      }
    } catch { /* ignore a corrupt draft */ }
  }, [draftKey]);
  useEffect(() => {
    if (!data || review) return;
    try { localStorage.setItem(draftKey, JSON.stringify({ texts, marks })); } catch { /* storage may be full */ }
  }, [texts, marks, data, review, draftKey]);
  const [error, setError] = useState<string | null>(null);
  const { violations } = useIntegrity(!review);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.section(attemptId, "writing").then((r) => {
      setData(r);
      if (r.review) setReview(r.review);
      setLeft(Math.round((new Date(r.deadlineAt).getTime() - Date.now()) / 1000));
    }).catch((e) => setError(e.message));
  }, [attemptId]);

  useEffect(() => {
    if (!data || review) return;
    const t = setInterval(() => {
      const r = Math.round((new Date(data.deadlineAt).getTime() - Date.now()) / 1000);
      setLeft(r);
      if (r <= 0 && !review && !marking) setMarking(true);
    }, 1000);
    return () => clearInterval(t);
  }, [data, review, marking]);

  const tasks: Task[] = data?.payload?.tasks ?? [];
  const criteria: Criterion[] = data?.payload?.criteria ?? [];
  const current = tasks.find((t) => t.task === tab);
  const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).filter(Boolean).length : 0);

  const allMarked = useMemo(
    () => tasks.every((t) => criteria.every((c) => typeof marks[`W${t.task}`]?.[c.key] === "number")),
    [tasks, criteria, marks],
  );

  async function submit() {
    setSaving(true);
    try {
      const r = await api.submitWriting(attemptId, texts, marks, violations);
      setReview(r.review);
      try { localStorage.removeItem(draftKey); } catch { /* nothing to clean */ }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
    }
    setSaving(false);
  }

  if (error) return <div className="exam-shell"><p className="error">{error}</p><button className="primary" onClick={() => navigate("/")}>Back</button></div>;
  if (!data) return <div className="exam-shell"><p className="loading">Loading the paper…</p></div>;

  if (review) {
    return (
      <div className="exam-shell reviewpage">
        <div className="scorecard">
          <p className="eyebrow">Writing · self-marked against the public criteria</p>
          <h1>{review.raw} <span>words in total</span></h1>
          <div className="bandbadge">Band {review.band.toFixed(1)}</div>
          <p className="lede">This band comes from the marks you gave yourself on the four criteria for each task. No machine can grade IELTS writing honestly; the examiners are trained people.</p>
          <div className="cta-row">
            <button className="primary" onClick={async () => { await api.finish(attemptId, { writingBand: review.band }).catch(() => {}); navigate("/history"); }}>Save and see history</button>
            <button className="ghost" onClick={() => navigate("/")}>Back to the lab</button>
          </div>
        </div>
        <div className="reviewlist">
          {review.questions.map((q: any) => (
            <div key={q.id} className={`reviewrow ${q.correct ? "right" : "wrong"}`}>
              <div className="qnum">{q.number}</div>
              <div><p className="qprompt">{q.prompt}</p><p className="why">{q.explanation}</p></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="exam">
      <header className="exambar">
        <div className="examtitle"><span className="tag">Writing</span><span className="sub">2 tasks · 60 minutes</span>
          {violations.length > 0 && <span className="integrity" title={violations.map((v) => v.type).join(", ")}>{violations.length} integrity event{violations.length === 1 ? "" : "s"}</span>}</div>
        <div className="tabs">
          {tasks.map((t) => (
            <button key={t.task} className={`tab ${tab === t.task ? "on" : ""}`} onClick={() => setTab(t.task)}>
              Task {t.task} · {words(texts[`W${t.task}`] ?? "")}/{t.minWords}
            </button>
          ))}
        </div>
        <div className={`clock ${left <= 300 ? "danger" : ""}`}>
          <span className="clocklabel">Time left</span>
          <span className="clockvalue">{fmt(left)}</span>
        </div>
      </header>

      <div className="writinggrid">
        <main className="paper">
          {current && (
            <>
              <div className="parthead">
                <h2>Task {current.task}</h2>
                <p>{current.prompt}</p>
              </div>
              {current.chart && <Chart spec={current.chart} />}
              <textarea
                className="answerbox"
                value={texts[`W${current.task}`] ?? ""}
                onChange={(e) => setTexts({ ...texts, [`W${current.task}`]: e.target.value })}
                placeholder="Write your answer here."
                spellCheck={false}
              />
              <div className="wordrow">
                <span className={words(texts[`W${current.task}`] ?? "") >= current.minWords ? "ok" : "low"}>
                  {words(texts[`W${current.task}`] ?? "")} words
                </span>
                <span className="muted">minimum {current.minWords}</span>
              </div>
            </>
          )}
        </main>
        <aside className="palette">
          <h3>What the examiner looks for</h3>
          <ul className="guidance">
            {(current?.guidance ?? []).map((g) => <li key={g}>{g}</li>)}
          </ul>
          <button className="primary wide" onClick={() => setMarking(true)}>Finish and mark</button>
          <p className="warnline">You mark yourself against the four public criteria.</p>
        </aside>
      </div>

      {marking && (
        <div className="modal">
          <div className="modalbox wide">
            <h3>Mark your writing</h3>
            <p>Pick the band that best describes each criterion. This is the honest way to score writing without an examiner.</p>
            {tasks.map((t) => (
              <div key={t.task} className="marktask">
                <h4>Task {t.task} · {words(texts[`W${t.task}`] ?? "")} words</h4>
                {criteria.map((c) => (
                  <div key={c.key} className="markrow">
                    <span className="marklabel">{c.name}</span>
                    <div className="markopts">
                      {c.bands.map((b) => (
                        <button
                          key={b.band}
                          title={b.text}
                          className={`markbtn ${marks[`W${t.task}`]?.[c.key] === b.band ? "on" : ""}`}
                          onClick={() => setMarks({ ...marks, [`W${t.task}`]: { ...marks[`W${t.task}`], [c.key]: b.band } })}
                        >
                          {b.band}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="deschint">{criteria.map((c) => `${c.name}: ` + (c.bands.find((b) => b.band === marks[`W${t.task}`]?.[c.key])?.text ?? "not marked")).join(" · ")}</p>
              </div>
            ))}
            <div className="modalactions">
              <button className="ghost" onClick={() => setMarking(false)}>Back to writing</button>
              <button className="primary" disabled={!allMarked || saving} onClick={submit}>{saving ? "Saving…" : allMarked ? "Save and score" : "Mark every criterion"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
