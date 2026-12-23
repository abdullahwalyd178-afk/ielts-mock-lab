import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { api } from "../api";
import Proctor from "../components/Proctor";
import { navigate } from "../App";
import { sanitizeAnswers } from "../lib/draft";
import { classifyOutcome, filterReviewItems, summarizeReview, type ReviewFilter } from "../../shared/review-utils";

type Q = { id: string; number: number; type: string; prompt: string; options?: string[]; wordLimit?: string; group?: string; points?: number };
type Group = { id: string; instruction: string; from: number; to: number };
type Part = { part: number; title: string; subtitle?: string; context?: string; audio?: string; body?: string[]; groups: Group[]; questions: Q[] };

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function fmt(sec: number) {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.max(0, sec) % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function QuestionBlock({ q, answers, setAnswer, showLimit = true }: { q: Q; answers: Record<string, string | string[]>; setAnswer: (id: string, v: string | string[]) => void; showLimit?: boolean }) {
  return (
    <div className="q" id={`q${q.number}`}>
      <div className="qnum">
        {q.number}
        {(q.points ?? 1) > 1 && <span className="pts">{q.points} pts</span>}
      </div>
      <div className="qbody">
        {q.type === "gap" && (q.prompt.includes("______") ? (
          <div className="gapprompt">
            {q.prompt.split("______").map((chunk: string, i: number, arr: string[]) => (
              <span key={i}>
                {chunk}
                {i < arr.length - 1 && (
                  <input
                    className="gapinline"
                    value={(answers[q.id] as string) ?? ""}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    spellCheck={false}
                    autoComplete="off"
                    aria-label={q.prompt}
                  />
                )}
              </span>
            ))}
            {q.wordLimit && showLimit && <span className="limit">({q.wordLimit.toLowerCase()})</span>}
          </div>
        ) : (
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
        ))}
        {(q.type === "mcq" || q.type === "tfng" || q.type === "ynng") && (
          <>
            <p className="qprompt">{q.prompt}</p>
            <div className={`options ${q.type !== "mcq" ? "row" : ""}`}>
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
  );
}

export default function ExamRunner({ attemptId, skill = "listening" }: { attemptId: string; skill?: string }) {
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
  const [partNo, setPartNo] = useState(1);
  const submittedRef = useRef(false);
  const [violations, setViolations] = useState<{ type: string; at: string }[]>([]);
  const [showLeaveWarning, setShowLeaveWarning] = useState(false);
  const [cameraState, setCameraState] = useState<string>("idle");
  const openedAt = useRef(Date.now());

  const isListening = skill === "listening";
  const units: Part[] = isListening ? data?.payload?.parts ?? [] : data?.payload?.passages ?? [];
  const questions: Q[] = units.flatMap((u) => u.questions);

  useEffect(() => {
    api.section(attemptId, skill).then((r) => {
      setData(r);
      if (r.review) { setReview(r.review); submittedRef.current = true; }
      setLeft(Math.round((new Date(r.deadlineAt).getTime() - Date.now()) / 1000));
    }).catch((e) => setError(e.message));
  }, [attemptId, skill]);

  useEffect(() => {
    if (!data || review) return;
    const t = setInterval(() => {
      const remaining = Math.round((new Date(data.deadlineAt).getTime() - Date.now()) / 1000);
      setLeft(remaining);
      if (remaining <= 0 && !submittedRef.current) submit(true);
    }, 1000);
    return () => clearInterval(t);
  }, [data, review]);

  const setAnswer = (id: string, value: string | string[]) => setAnswers((a) => ({ ...a, [id]: value }));

  // Autosave: a reload, a crash or a flat battery must not cost the paper.
  const draftKey = `ielts_draft_${attemptId}_${skill}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) setAnswers((prev) => ({ ...sanitizeAnswers(JSON.parse(raw)), ...prev }));
    } catch { /* ignore a corrupt draft */ }
  }, [draftKey]);
  useEffect(() => {
    if (!data || review) return;
    try { localStorage.setItem(draftKey, JSON.stringify(answers)); } catch { /* storage may be full */ }
  }, [answers, data, review, draftKey]);

  const logViolation = (type: string) =>
    setViolations((v) => (v.length > 49 ? v : [...v, { type, at: new Date().toISOString() }]));

  useEffect(() => {
    if (review) return;
    const onVisibility = () => {
      if (document.hidden) {
        logViolation("left the paper");
        setShowLeaveWarning(true);
      }
    };
    // A blur is not automatically cheating: the camera permission prompt, a
    // system dialog or a stray click elsewhere all blur the window. Only a blur
    // that keeps the paper visible and unfocused for over a second is logged,
    // and never while the camera is being requested.
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const onBlur = () => {
      if (Date.now() - openedAt.current < 15000) return;
      if (cameraState === "starting") return;
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!document.hidden && !document.hasFocus()) logViolation("window lost focus");
      }, 1200);
    };
    const onFocus = () => clearTimeout(blurTimer);
    const block = (e: Event) => {
      e.preventDefault();
      logViolation(`${e.type} blocked`);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["c", "x", "v", "u", "p"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        logViolation(`keyboard ${e.key.toLowerCase()} blocked`);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    for (const ev of ["copy", "cut", "paste", "contextmenu"]) document.addEventListener(ev, block);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      clearTimeout(blurTimer);
      for (const ev of ["copy", "cut", "paste", "contextmenu"]) document.removeEventListener(ev, block);
      document.removeEventListener("keydown", onKey);
    };
  }, [review, cameraState]);

  // Translation: we prevent it where the browser honours it (notranslate meta, html
  // attribute, class on the root and on the paper) and we detect it where prevention fails.
  useEffect(() => {
    if (review || !data) return;
    // Each distinct signal is logged once; a paper rewrite can repeat, at most once every 5s.
    const seen = new Set<string>();
    const flag = (what: string) => {
      const key = what === "paper text rewritten" ? `${what}:${Math.floor(Date.now() / 5000)}` : what;
      if (seen.has(key)) return;
      seen.add(key);
      setViolations((v) => (v.length > 49 ? v : [...v, { type: `translation: ${what}`, at: new Date().toISOString() }]));
    };
    const pageSignals = () => {
      const de = document.documentElement;
      if (/translated/i.test(de.className || "")) flag("browser translated the page");
      const lang = de.getAttribute("lang");
      if (lang && !/^en\b/i.test(lang)) flag("page language changed");
      if (document.querySelector("iframe.goog-te-banner-frame, .goog-te-banner-frame, #goog-gt-tt, #google_translate_element, [class^='goog-te'], [id^='goog-gt']"))
        flag("translation toolbar detected");
    };
    const onMut = (muts: MutationRecord[]) => {
      for (const m of muts) {
        if (m.type === "attributes") { pageSignals(); continue; }
        const el = m.target instanceof Element ? m.target : m.target.parentElement;
        if (el && el.closest(".submitbar, .clock, .mictime, .timerbox, .meter, .integrity, .leavewarn")) continue;
        if (m.type === "characterData") flag("paper text rewritten");
        if (m.type === "childList" && [...m.addedNodes].some((n) => n instanceof HTMLElement && /goog-(te|gt)/.test(`${n.id} ${n.className}`)))
          flag("translation toolbar detected");
      }
    };
    const domObs = new MutationObserver(onMut);
    domObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "lang", "style"] });
    const paper = document.querySelector(".paper");
    if (paper) domObs.observe(paper, { characterData: true, childList: true, subtree: true });
    const bodyObs = new MutationObserver(pageSignals);
    bodyObs.observe(document.body, { childList: true });
    pageSignals();
    return () => { domObs.disconnect(); bodyObs.disconnect(); };
  }, [review, data]);

  async function play() {
    if (playing || playedAll || !units.length) return;
    partIndex.current = 0;
    setPartNo(1);
    setPlaying(true);
    const el = audioRef.current!;
    el.src = units[0].audio!;
    el.currentTime = 0;
    await el.play().catch(() => setPlaying(false));
  }

  function onEnded() {
    const next = partIndex.current + 1;
    if (next < units.length) {
      partIndex.current = next;
      setPartNo(next + 1);
      const el = audioRef.current!;
      el.src = units[next].audio!;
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
      const r = await api.submitObjective(attemptId, skill === "listening" ? "listening" : "reading", answers, auto, violations);
      setReview(r.review);
      try { localStorage.removeItem(draftKey); } catch { /* nothing to clean */ }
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
  if (review) return <Review review={review} attemptId={attemptId} skill={skill} />;

  const answeredCount = questions.filter((q) => {
    const v = answers[q.id];
    return Array.isArray(v) ? v.length > 0 : (v ?? "").trim() !== "";
  }).length;
  const totalPoints = questions.reduce((n, q) => n + (q.points ?? 1), 0);
  const earnedSoFar = questions.reduce((n, q) => {
    const v = answers[q.id];
    const answered = Array.isArray(v) ? v.length > 0 : (v ?? "").trim() !== "";
    return answered ? n + (q.points ?? 1) : n;
  }, 0);
  const danger = left <= 300;

  return (
    <div className="exam" translate="no">
      <audio ref={audioRef} onEnded={onEnded} preload="auto" />
      <header className="exambar">
        <div className="examtitle">
          <span className="tag">{skill}</span>
          <span className="sub">{questions.length} questions · {totalPoints} points</span>
          {violations.length > 0 && <span className="integrity" title={violations.map((v) => v.type).join(", ")}>{violations.length} integrity event{violations.length === 1 ? "" : "s"}</span>}
        </div>
        {isListening && (
          <div className="audiozone">
            <button className="playbtn" onClick={play} disabled={playing || playedAll}>
              {playedAll ? "Recording finished" : playing ? "Recording playing…" : "▶ Play the recording"}
            </button>
            <span className="audiohint">{playedAll ? "You cannot play it again." : playing ? `Part ${partNo} of ${units.length}` : "One continuous play. No pause, no replay."}</span>
          </div>
        )}
        <div className={`clock ${danger ? "danger" : ""}`}>
          <span className="clocklabel">Time left</span>
          <span className="clockvalue">{fmt(left)}</span>
        </div>
      </header>

      {showLeaveWarning && !review && (
        <div className="leavewarn">
          <b>You left the paper.</b> This is recorded and will appear in your result. There are {violations.length} integrity event{violations.length === 1 ? "" : "s"} so far.
          <button onClick={() => setShowLeaveWarning(false)}>Back to the exam</button>
        </div>
      )}

      <Proctor onViolation={(t) => logViolation(t)} onStatusChange={setCameraState} />

      <div className="examgrid">
        <main className="paper notranslate" translate="no">
          {units.map((u) => (
            <section key={u.part} className="part">
              <div className="parthead">
                <h2>{isListening ? `Part ${u.part} · ` : ""}{u.title}</h2>
                {u.subtitle && <p className="subtle">{u.subtitle}</p>}
                {u.context && <p>{u.context}</p>}
              </div>
              {u.body && (
                <div className="passage">
                  {u.body.map((para, i) => <p key={i}>{para}</p>)}
                </div>
              )}
              {u.groups.map((g) => (
                <div key={g.id} className="group">
                  <p className="instruction"><b>Questions {g.from}–{g.to}.</b> {g.instruction}</p>
                  {u.questions.filter((q) => q.group === g.id).map((q) => (
                    <QuestionBlock key={q.id} q={q} answers={answers} setAnswer={setAnswer} showLimit={q.number === g.from} />
                  ))}
                </div>
              ))}
            </section>
          ))}
        </main>

        <aside className="palette">
          <h3>Questions</h3>
          <div className="grid40">
            {questions.map((q) => {
              const v = answers[q.id];
              const done = Array.isArray(v) ? v.length > 0 : (v ?? "").trim() !== "";
              return (
                <a key={q.id} href={`#q${q.number}`} className={`cell ${done ? "done" : ""}`} onClick={(e) => { e.preventDefault(); document.getElementById(`q${q.number}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>
                  {q.number}
                </a>
              );
            })}
          </div>
          <p className="progressline">{answeredCount} of {questions.length} answered · {earnedSoFar} of {totalPoints} points in play</p>
          <button className="primary wide" onClick={() => setConfirming(true)}>Submit {skill}</button>
          <p className="warnline">Once submitted you cannot change your answers.</p>
        </aside>
      </div>

      <div className="mobilebar">
        <span>{answeredCount}/{questions.length}</span>
        <button className="primary" onClick={() => setConfirming(true)}>Submit {skill}</button>
      </div>

      {confirming && (
        <div className="modal" onClick={() => setConfirming(false)}>
          <motion.div className="modalbox" initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <h3>Submit {skill}?</h3>
            <p>You have answered <b>{answeredCount}</b> of {questions.length}. Time left: <b>{fmt(left)}</b>. After submitting, the answers are locked and scored.</p>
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

function Review({ review, attemptId, skill }: { review: any; attemptId: string; skill: string }) {
  const [finishing, setFinishing] = useState(false);
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const rows = review.questions.map((q: any) => ({ id: q.id, correct: !!q.correct, response: q.response ?? null, type: q.type }));
  const summary = summarizeReview(rows);
  const shownRows = filterReviewItems(review.questions, filter);
  const byType = Object.entries(summary.byGroup);
  async function finish() {
    setFinishing(true);
    await api.finish(attemptId, {}).catch(() => {});
    navigate("/history");
  }
  const pct = review.total > 0 ? Math.round((review.raw / review.total) * 100) : 0;
  return (
    <div className="exam-shell reviewpage">
      <motion.div className="scorecard" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <p className="eyebrow">{skill} · submitted{review.autoSubmitted ? " (time ran out)" : ""}</p>
        <h1>{review.raw} <span>/ {review.total} points</span></h1>
        <div className="bandbadge">Band {Number(review.band ?? 0).toFixed(1)}</div>
        <div className="bar"><span style={{ width: `${pct}%` }} /></div>
        <div className={`integritypanel ${(review.violations?.length ?? 0) > 0 ? "bad" : "clean"}`}>
          <b>Integrity</b>
          {(review.violations?.length ?? 0) === 0
            ? <span> No tab switches, blocked copy attempts or translation signals were recorded.</span>
            : <span> {review.violations.length} event{review.violations.length === 1 ? "" : "s"}: {Array.from(new Set(review.violations.map((v: any) => v.type))).join(", ")}.</span>}
          <span className="integritynote">
            Translation: <b>prevented</b> where the browser honours it (the page is marked notranslate, so Chrome does not offer to translate it).
            <b> Detected</b>: a changed page language, a translate toolbar, or the paper's text being rewritten under you.
            Not detectable: a phone or computer that translates the screen outside the browser, or an extension working with full permissions.
          </span>
        </div>
        <div className="cta-row">
          <button className="primary" onClick={finish} disabled={finishing}>{finishing ? "Saving…" : "Save and see history"}</button>
          <button className="ghost" onClick={() => navigate("/")}>Back to the lab</button>
        </div>
      </motion.div>

      <h2 className="reviewhead">Every answer</h2>
      <div className="review-filters" role="tablist" aria-label="Filter the review">
        {([
          ["all", `All (${summary.total})`],
          ["wrong", `Wrong (${summary.wrong})`],
          ["unanswered", `Unanswered (${summary.unanswered})`],
        ] as [ReviewFilter, string][]).map(([mode, label]) => (
          <button
            key={mode}
            role="tab"
            aria-selected={filter === mode}
            className={`pick ${filter === mode ? "on" : ""}`}
            onClick={() => setFilter(mode)}
          >
            {label}
          </button>
        ))}
      </div>
      {summary.wrong > 0 && (
        <div className="jump-chips" aria-label="Jump to a mistake">
          {summary.wrongIds.map((id: string) => (
            <button
              key={id}
              className="chip"
              onClick={() => {
                setFilter("all");
                window.setTimeout(() => document.getElementById(`q-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
              }}
            >
              {id}
            </button>
          ))}
        </div>
      )}
      {byType.some(([, g]: any) => g && Object.keys(g).length) && (
        <div className="type-breakdown">
          {byType.map(([type, g]: any) => (
            <span key={type} className="typechip">
              {type}: {g.right}/{g.total}
            </span>
          ))}
        </div>
      )}
      {summary.wrong === 0 && filter === "wrong" && <p className="muted small">No mistakes.</p>}
      <div className="reviewlist">
        {shownRows.map((q: any) => (
          <div key={q.id} id={`q-${q.id}`} className={`reviewrow ${classifyOutcome(!!q.correct, q.response ?? null)}`}>
            <div className="qnum">{q.number}</div>
            <div>
              <p className="qprompt">{q.prompt}</p>
              {q.points > 1 && <p className="qpoints">{q.points} points</p>}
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
