import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { navigate } from "../App";
import { buildRetryState, classifyOutcome, progressLabel, scorePoints, summarizeReview, type ReviewFilter } from "../../shared/review-utils";
import { FIRST_PAGE, clearPracticeDraft, persistDraft, readPracticeDraft } from "../lib/draft";

type Item = { id: string; topic: string; type: string; prompt: string; options?: string[]; points: number };
const LETTERS = ["A", "B", "C", "D"];

/** The bank answers are single values; a multi-select draft entry is dropped, not coerced. */
const stringAnswers = (record: Record<string, string | string[]>): Record<string, string> =>
  Object.fromEntries(Object.entries(record).filter(([, value]) => typeof value === "string")) as Record<string, string>;

export default function Practice() {
  const [items, setItems] = useState<Item[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<any>(null);
  const [topic, setTopic] = useState<string>("all");
  const [shown, setShown] = useState(FIRST_PAGE);
  const [hydrated, setHydrated] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [checking, setChecking] = useState(false);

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

  // A reload must not cost the student their work: answers, the chosen topic, how
  // many items were shown and the last result all survive. One key holds every
  // item's answer, so switching topic keeps the other topics' answers too.
  useEffect(() => {
    const draft = readPracticeDraft(localStorage);
    setAnswers((prev) => ({ ...stringAnswers(draft.answers), ...prev }));
    setTopic(draft.topic);
    setShown(draft.shown);
    setResult(draft.result);
    setHydrated(true);
  }, []);
  useEffect(() => {
    persistDraft(localStorage, hydrated, { answers, topic, shown, result });
  }, [hydrated, answers, topic, shown, result]);

  const visible = useMemo(() => (topic === "all" ? items : items.filter((i) => i.topic === topic)), [items, topic]);
  // Paginate the render only: the counters, the submit and the score card all
  // still work over the whole topic set.
  const byId = useMemo(() => new Map((result?.results ?? []).map((r: any) => [r.id, r])), [result]);
  const topicOf = useMemo(() => new Map(items.map((i) => [i.id, i.topic])), [items]);
  // The counters, the tabs and the jump chips describe the set the student is
  // looking at, so they are restricted to the chosen topic as well.
  const visibleIds = useMemo(() => new Set(visible.map((i) => i.id)), [visible]);
  const reviewRows = useMemo(
    () =>
      (result?.results ?? [])
        .filter((r: any) => visibleIds.has(r.id))
        .map((r: any) => ({
          id: r.id,
          correct: !!r.correct,
          response: r.response ?? "",
          topic: topicOf.get(r.id),
        })),
    [result, topicOf, visibleIds],
  );
  const summary = useMemo(() => summarizeReview(reviewRows), [reviewRows]);
  // The check grades the whole bank; show the points of what the student is looking at.
  const score = useMemo(() => scorePoints(visible, result?.results ?? []), [visible, result]);
  // Filtering happens before pagination, so a mistake on item 60 is one click away.
  const filtered = useMemo(() => {
    if (!result || filter === "all") return visible;
    return visible.filter((item) => {
      const r = byId.get(item.id) as any;
      if (!r) return false;
      return classifyOutcome(!!r.correct, r.response ?? "") === filter;
    });
  }, [visible, result, filter, byId]);
  const rendered = useMemo(() => filtered.slice(0, shown), [filtered, shown]);
  const answered = visible.filter((i) => (answers[i.id] ?? "").trim() !== "").length;
  const points = visible.reduce((n, i) => n + i.points, 0);

  /** Open the list far enough to show a jumped-to item, then scroll to it. */
  function jumpTo(id: string) {
    const position = visible.findIndex((i) => i.id === id);
    if (position >= 0) setShown((n) => Math.max(n, position + 1));
    else {
      // The item belongs to another topic: widen the view instead of doing nothing.
      const anywhere = items.findIndex((i) => i.id === id);
      if (anywhere < 0) return;
      setTopic("all");
      setShown((n) => Math.max(n, anywhere + 1));
    }
    window.setTimeout(() => document.getElementById(`bank-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }

  async function check() {
    if (checking) return;
    setChecking(true);
    setErr(null);
    try {
      const r = await api.bankCheck(answers);
      setResult(r);
      setFilter("all");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      setErr(e?.message ?? "Could not check the answers. Try again.");
    } finally {
      setChecking(false);
    }
  }

  const topics = useMemo(() => [...new Set(items.map((i) => i.topic))], [items]);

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
            <p className="eyebrow">
              Answered · {summary.right} of {summary.answered} correct
              {summary.answered > 0 ? ` (${Math.round((summary.right / summary.answered) * 100)}%)` : ""}
            </p>
            <h1>{score.earned} <span>/ {score.total} points</span></h1>
            <p className="muted small">
              {progressLabel(topic)} · {summary.right} correct · {summary.wrong} wrong · {summary.unanswered} unanswered of {summary.total}
            </p>
            {summary.wrong > 0 && (
              <div className="jump-chips" aria-label="Jump to a mistake">
                {summary.wrongIds.map((id) => (
                  <button key={id} className="chip" onClick={() => { setFilter("all"); jumpTo(id); }}>{id}</button>
                ))}
              </div>
            )}
            <div className="cta-row">
              {summary.wrong > 0 && (
                <button
                  className="primary"
                  onClick={() => {
                    setAnswers(stringAnswers(buildRetryState(answers, summary.wrongIds).nextAnswers));
                    setResult(null);
                    setFilter("all");
                    // Keep the missed items on screen: collapsing to the first page
                    // would hide every mistake that sits past it.
                    const lastMissed = summary.wrongIds.reduce((max, id) => Math.max(max, visible.findIndex((i) => i.id === id)), -1);
                    setShown(Math.max(FIRST_PAGE, lastMissed + 1));
                  }}
                >
                  Retry missed only ({summary.wrong})
                </button>
              )}
              <button
                className="ghost"
                onClick={() => {
                  clearPracticeDraft(localStorage);
                  setAnswers({});
                  setResult(null);
                  setFilter("all");
                  setShown(FIRST_PAGE);
                  setTopic("all");
                }}
              >
                Try again (all)
              </button>
              <span className="muted small">Answers are kept on this device until you clear them.</span>
            </div>
          </div>
        )}

        {result && (
          <div className="review-filters" role="tablist" aria-label="Filter the review">
            {([
              ["all", `All (${summary.total})`],
              ["wrong", `Wrong (${summary.wrong})`],
              ["unanswered", `Unanswered (${summary.unanswered})`],
              ["right", `Correct (${summary.right})`],
            ] as [ReviewFilter, string][]).map(([mode, label]) => (
              <button
                key={mode}
                role="tab"
                aria-selected={filter === mode}
                className={`pick ${filter === mode ? "on" : ""}`}
                onClick={() => { setFilter(mode); setShown(FIRST_PAGE); }}
              >
                {label}
              </button>
            ))}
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
            const outcome = res ? classifyOutcome(!!res.correct, res.response ?? "") : null;
            return (
              <div key={item.id} id={`bank-${item.id}`} className={`bankitem ${outcome ?? ""}`}>
                <div className="bankhead">
                  <span className="badtopic">{item.topic}</span>
                  <span className="badpts">{item.points} pt{item.points === 1 ? "" : "s"}</span>
                </div>
                <p className="qprompt">{item.prompt}</p>
                {item.type === "mcq" ? (
                  <div className="options row">
                    {item.options?.map((o, i) => (
                      <button key={o} className={`option small ${answers[item.id] === LETTERS[i] ? "on" : ""}`} onClick={() => setAnswers((a) => ({ ...a, [item.id]: LETTERS[i] }))} disabled={!!result}>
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
                      onChange={(e) => { const value = e.target.value; setAnswers((a) => ({ ...a, [item.id]: value })); }}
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

        {shown < filtered.length && (
          <div className="morewrap">
            <button className="ghost" onClick={() => setShown((n) => n + FIRST_PAGE)}>
              Show 10 more · {filtered.length - shown} left
            </button>
            <span className="muted small">
              {Math.min(shown, filtered.length)} of {filtered.length} shown
            </span>
          </div>
        )}
        {result && filtered.length === 0 && (
          <p className="muted small">Nothing in this filter. {summary.wrong === 0 ? "No mistakes." : ""}</p>
        )}

        {!result && (
          <div className="submitbar">
            <span>{answered} of {visible.length} answered · {points} points available</span>
            <button className="primary" onClick={check} disabled={answered === 0 || checking}>
              {checking ? "Checking…" : "Check answers"}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
