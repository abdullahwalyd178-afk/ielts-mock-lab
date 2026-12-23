import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { navigate } from "../App";

type Item = { id: string; topic: string; type: string; prompt: string; options?: string[]; points: number };
const LETTERS = ["A", "B", "C", "D"];

export default function Practice() {
  const [items, setItems] = useState<Item[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<any>(null);
  const [topic, setTopic] = useState<string>("all");
  const [shown, setShown] = useState(10);
  const hydrated = useRef(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/bank", { credentials: "same-origin" })
      .then(async (r) => {
        if (!r.ok) {
          if (r.status === 401) { await fetch("/api/auth/guest", { method: "POST", credentials: "same-origin" }); return fetch("/api/bank", { credentials: "same-origin" }); }
          throw new Error("Could not load the bank");
        }
        return r;
      })
      .then((r) => r!.json())
      .then((d: any) => setItems(d.items))
      .catch((e) => setErr(e.message));
  }, []);

  // A reload must not cost the student their work. One key holds every item's
  // answer, so switching topic keeps the other topics' answers too.
  const DRAFT_KEY = "ielts_bank_draft_v1";
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) setAnswers((prev) => ({ ...JSON.parse(raw), ...prev }));
    } catch { /* ignore a corrupt draft */ }
    hydrated.current = true;
  }, []);
  useEffect(() => {
    if (!hydrated.current) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(answers)); } catch { /* storage may be full */ }
  }, [answers]);

  const visible = useMemo(() => (topic === "all" ? items : items.filter((i) => i.topic === topic)), [items, topic]);
  // Paginate the render only: the counters, the submit and the score card all
  // still work over the whole topic set.
  const rendered = useMemo(() => visible.slice(0, shown), [visible, shown]);
  const answered = visible.filter((i) => (answers[i.id] ?? "").trim() !== "").length;
  const points = visible.reduce((n, i) => n + i.points, 0);

  async function check() {
    const r = await api.bankCheck(answers);
    setResult(r);
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* nothing to clean */ }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const topics = useMemo(() => [...new Set(items.map((i) => i.topic))], [items]);

  const byId = useMemo(() => new Map((result?.results ?? []).map((r: any) => [r.id, r])), [result]);

  return (
    <div className="landing practice">
      <header className="nav">
        <div className="brand"><span className="mark">9</span> IELTS Mock Lab</div>
        <nav>
          <button className="ghost" onClick={() => navigate("/")}>Back to the papers</button>
        </nav>
      </header>
      <main>
        <h1 className="pagetitle">Practice bank</h1>
        <p className="lede" style={{ marginTop: 0 }}>
          Short items in the style of Duolingo, with IELTS-style reading and paraphrase mixed in. Every item shows its points.
        </p>

        {err && <p className="error">{err}</p>}

        {result && (
          <div className="scorecard" style={{ marginTop: 18 }}>
            <p className="eyebrow">Bank · {result.results.filter((r: any) => r.correct).length} of {result.results.length} correct</p>
            <h1>{result.earned} <span>/ {result.totalPoints} points</span></h1>
            <div className="cta-row">
              <button className="primary" onClick={() => { setResult(null); setAnswers({}); }}>Try again</button>
              <span className="muted small">Saved answers were cleared when you checked.</span>
            </div>
          </div>
        )}

        <div className="topics">
          {["all", ...topics].map((t) => (
            <button key={t} className={`pick ${topic === t ? "on" : ""}`} onClick={() => { setTopic(t); setShown(10); }}>{t}</button>
          ))}
        </div>

        {!result && (
          <p className="muted small draftnote">Answers are kept on this device, so a reload will not lose them.</p>
        )}

        <div className="banklist">
          {rendered.map((item) => {
            const res = byId.get(item.id) as any;
            return (
              <div key={item.id} className={`bankitem ${res ? (res.correct ? "right" : "wrong") : ""}`}>
                <div className="bankhead">
                  <span className="badtopic">{item.topic}</span>
                  <span className="badpts">{item.points} pt{item.points === 1 ? "" : "s"}</span>
                </div>
                <p className="qprompt">{item.prompt}</p>
                {item.type === "mcq" ? (
                  <div className="options row">
                    {item.options?.map((o, i) => (
                      <button key={o} className={`option small ${answers[item.id] === LETTERS[i] ? "on" : ""}`} onClick={() => setAnswers({ ...answers, [item.id]: LETTERS[i] })} disabled={!!result}>
                        <span className="letter">{LETTERS[i]}</span>{o}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="gapwrap">
                    <span className="gaplabel">Type the missing word</span>
                    <input
                      className="gapinput"
                      value={answers[item.id] ?? ""}
                      onChange={(e) => setAnswers({ ...answers, [item.id]: e.target.value })}
                      disabled={!!result}
                      spellCheck={false}
                      placeholder="Your answer"
                      aria-label="Type the missing word"
                    />
                  </div>
                )}
                {res && <p className="why">{res.correct ? "Correct. " : `Answer: ${res.answerText ?? res.answer}. `}{res.explanation}</p>}
              </div>
            );
          })}
        </div>

        {!result && shown < visible.length && (
          <div className="morewrap">
            <button className="ghost" onClick={() => setShown((n) => n + 10)}>
              Show 10 more · {visible.length - shown} left
            </button>
            <span className="muted small">
              {shown} of {visible.length} shown
            </span>
          </div>
        )}

        {!result && (
          <div className="submitbar">
            <span>{answered} of {visible.length} answered · {points} points available</span>
            <button className="primary" onClick={check} disabled={answered === 0}>Check answers</button>
          </div>
        )}
      </main>
    </div>
  );
}
