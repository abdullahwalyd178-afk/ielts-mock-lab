import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { api } from "../api";
import { navigate } from "../App";

type Q = { id: string; number: number; type: string; prompt: string; options?: string[]; wordLimit?: string; group?: string };
type Part = { part: number; title: string; context: string; audio: string; groups: { id: string; instruction: string; from: number; to: number }[]; questions: Q[] };

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function fmt(sec: number) {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.max(0, sec) % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function ExamRunner({ attemptId }: { attemptId: string }) {
  const [data, setData] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [left, setLeft] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playedAll, setPlayedAll] = useState(false);
  const [review, setReview] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const partIndex = useRef(0);
  const submittedRef = useRef(false);
  const parts: Part[] = data?.payload?.parts ?? [];

  useEffect(() => {
    api.section(attemptId, "listening").then((r) => {
      setData(r);
      if (r.review) { setReview(r.review); submittedRef.current = true; }
      setLeft(Math.round((new Date(r.deadlineAt).getTime() - Date.now()) / 1000));
    }).catch((e) => setError(e.message));
  }, [attemptId]);

  useEffect(() => {
    if (!data || review) return;
    const t = setInterval(() => {
      const remaining = Math.round((new Date(data.deadlineAt).getTime() - Date.now()) / 1000);
      setLeft(remaining);
      if (remaining <= 0 && !submittedRef.current) submit(true);
    }, 1000);
    return () => clearInterval(t);
  }, [data, review]);

  function setAnswer(id: string, value: string | string[]) {
    setAnswers((a) => ({ ...a, [id]: value }));
  }

  function toggleMulti(id: string, letter: string) {
    const cur = (answers[id] as string[]) ?? [];
    setAnswer(id, cur.includes(letter) ? cur.filter((x) => x !== letter) : [...cur, letter].sort());
  }

  async function play() {
    if (playing || playedAll || !parts.length) return;
    partIndex.current = 0;
    setPlaying(true);
    const el = audioRef.current!;
    el.src = parts[0].audio;
    el.currentTime = 0;
    await el.play().catch(() => setPlaying(false));
  }

  function onEnded() {
    const next = partIndex.current + 1;
    if (next < parts.length) {
      partIndex.current = next;
      const el = audioRef.current!;
      el.src = parts[next].audio;
      el.play().catch(() => {});
    } else {
      setPlaying(false);
      setPlayedAll(true);
    }
  }

  async function submit(auto = false) {
    if (submittedRef.current) return;
    submittedRef.current = true;
    try {
      const r = await api.submit(attemptId, "listening", answers, auto);
      setReview(r.review);
      if (audioRef.current) audioRef.current.pause();
      setPlaying(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      submittedRef.current = false;
      setError((e as Error).message);
    }
  }

  if (error) return <div className="exam-shell"><p className="error">{error}</p><button className="primary" onClick={() => navigate("/")}>Back</button></div>;
  if (!data) return <div className="exam-shell"><p className="loading">Loading the paper…</p></div>;

  if (review) return <Review review={review} attemptId={attemptId} />;

  const answeredCount = Object.values(answers).filter((v) => (Array.isArray(v) ? v.length > 0 : String(v).trim() !== "")).length;
  const danger = left <= 300;

  return (
    <div className="exam">
      <audio ref={audioRef} onEnded={onEnded} preload="auto" />
      <header className="exambar">
        <div className="examtitle">
          <span className="tag">Listening</span>
          <span className="sub">4 parts · 40 questions</span>
        </div>
        <div className="audiozone">
          <button className="playbtn" onClick={play} disabled={playing || playedAll}>
            {playedAll ? "Recording finished" : playing ? "Recording playing…" : "▶ Play the recording"}
          </button>
          <span className="audiohint">{playedAll ? "You cannot play it again." : playing ? `Part ${partIndex.current + 1} of ${parts.length}` : "One continuous play. No pause, no replay."}</span>
        </div>
        <div className={`clock ${danger ? "danger" : ""}`}>
          <span className="clocklabel">Time left</span>
          <span className="clockvalue">{fmt(left)}</span>
        </div>
      </header>

      <div className="examgrid">
        <main className="paper">
          {parts.map((p) => (
            <section key={p.part} className="part">
              <div className="parthead">
                <h2>Part {p.part} · {p.title}</h2>
                <p>{p.context}</p>
              </div>
              {p.groups.map((g) => (
                <div key={g.id} className="group">
                  <p className="instruction"><b>Questions {g.from}–{g.to}.</b> {g.instruction}</p>
                  {p.questions.filter((q) => q.group === g.id).map((q) => (
                    <div key={q.id} className="q">
                      <div className="qnum">{q.number}</div>
                      <div className="qbody">
                        {q.type === "gap" && (
                          <>
                            <label className="qprompt">{q.prompt}</label>
                            <input
                              className="gapinput"
                              value={(answers[q.id] as string) ?? ""}
                              onChange={(e) => setAnswer(q.id, e.target.value)}
                              spellCheck={false}
                              autoComplete="off"
                              placeholder={q.wordLimit ? q.wordLimit.toLowerCase() : "your answer"}
                            />
                          </>
                        )}
                        {q.type === "mcq" && (
                          <>
                            <p className="qprompt">{q.prompt}</p>
                            <div className="options">
                              {q.options?.map((o, i) => (
                                <button key={o} className={`option ${answers[q.id] === LETTERS[i] ? "on" : ""}`} onClick={() => setAnswer(q.id, LETTERS[i])}>
                                  <span className="letter">{LETTERS[i]}</span>{o}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                        {q.type === "match" && (
                          <>
                            <p className="qprompt">{q.prompt}</p>
                            <div className="options row">
                              {q.options?.map((o, i) => (
                                <button key={o} className={`option small ${answers[q.id] === LETTERS[i] ? "on" : ""}`} onClick={() => setAnswer(q.id, LETTERS[i])}>
                                  <span className="letter">{LETTERS[i]}</span>{o}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          ))}
        </main>

        <aside className="palette">
          <h3>Questions</h3>
          <div className="grid40">
            {parts.flatMap((p) => p.questions).map((q) => {
              const v = answers[q.id];
              const done = Array.isArray(v) ? v.length > 0 : (v ?? "").trim() !== "";
              return (
                <a key={q.id} href={`#q${q.number}`} className={`cell ${done ? "done" : ""}`} onClick={(e) => { e.preventDefault(); document.querySelector(`.q:nth-of-type(${q.number})`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>
                  {q.number}
                </a>
              );
            })}
          </div>
          <p className="progressline">{answeredCount} of 40 answered</p>
          <button className="primary wide" onClick={() => setConfirming(true)}>Submit Listening</button>
          <p className="warnline">Once submitted you cannot change your answers.</p>
        </aside>
      </div>

      {confirming && (
        <div className="modal" onClick={() => setConfirming(false)}>
          <motion.div className="modalbox" initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <h3>Submit Listening?</h3>
            <p>You have answered <b>{answeredCount}</b> of 40. Time left: <b>{fmt(left)}</b>. After submitting, the answers are locked and scored.</p>
            <div className="modalactions">
              <button className="ghost" onClick={() => setConfirming(false)}>Keep working</button>
              <button className="primary" onClick={() => { setConfirming(false); submit(false); }}>Submit and score</button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

function Review({ review, attemptId }: { review: any; attemptId: string }) {
  const [finishing, setFinishing] = useState(false);
  async function finish() {
    setFinishing(true);
    await api.finish(attemptId, {}).catch(() => {});
    navigate("/history");
  }
  const pct = Math.round((review.raw / review.total) * 100);
  return (
    <div className="exam-shell reviewpage">
      <motion.div className="scorecard" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <p className="eyebrow">Listening · submitted{review.autoSubmitted ? " (time ran out)" : ""}</p>
        <h1>{review.raw} <span>/ {review.total}</span></h1>
        <div className="bandbadge">Band {review.band.toFixed(1)}</div>
        <div className="bar"><span style={{ width: `${pct}%` }} /></div>
        <div className="cta-row">
          <button className="primary" onClick={finish} disabled={finishing}>{finishing ? "Saving…" : "Save and see history"}</button>
          <button className="ghost" onClick={() => navigate("/")}>Back to the lab</button>
        </div>
      </motion.div>

      <h2 className="reviewhead">Every answer</h2>
      <div className="reviewlist">
        {review.questions.map((q: any) => (
          <div key={q.id} className={`reviewrow ${q.correct ? "right" : "wrong"}`}>
            <div className="qnum">{q.number}</div>
            <div>
              <p className="qprompt">{q.prompt}</p>
              <p className="answers">
                <span className="yours">You: {Array.isArray(q.response) ? q.response.join(", ") || "—" : (q.response || "—")}</span>
                {!q.correct && <span className="right">Correct: {Array.isArray(q.answer) ? q.answer.join(", ") : q.answer}</span>}
              </p>
              <p className="why">{q.explanation}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
