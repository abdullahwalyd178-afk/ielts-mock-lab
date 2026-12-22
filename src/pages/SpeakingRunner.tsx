import { useEffect, useState } from "react";
import { api } from "../api";
import { navigate } from "../App";
import { useIntegrity } from "../lib/integrity";
import MicRecorder, { type Take } from "../components/MicRecorder";

function fmt(sec: number) {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.max(0, sec) % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function SpeakingRunner({ attemptId }: { attemptId: string }) {
  const [data, setData] = useState<any>(null);
  const [phase, setPhase] = useState<"p1" | "prep" | "talk" | "p3" | "mark">("p1");
  const [left, setLeft] = useState(0);
  const [phaseLeft, setPhaseLeft] = useState(0);
  const [selfBand, setSelfBand] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [takes, setTakes] = useState<Take[]>([]);
  const [manual, setManual] = useState(false);
  const [micStatus, setMicStatus] = useState<"idle" | "ready" | "denied" | "unsupported">("idle");
  const { violations } = useIntegrity(true);

  useEffect(() => {
    api.section(attemptId, "speaking").then((r) => {
      setData(r);
      setLeft(Math.round((new Date(r.deadlineAt).getTime() - Date.now()) / 1000));
    }).catch((e) => setError(e.message));
  }, [attemptId]);

  useEffect(() => {
    if (!data) return;
    const t = setInterval(() => setLeft(Math.round((new Date(data.deadlineAt).getTime() - Date.now()) / 1000)), 1000);
    return () => clearInterval(t);
  }, [data]);

  useEffect(() => {
    if (!data) return;
    if (phase === "prep") setPhaseLeft(p2?.prepSeconds ?? 60);
    if (phase === "talk") setPhaseLeft(p2?.speakSeconds ?? 120);
  }, [phase, data]);

  useEffect(() => {
    if (phase !== "prep" && phase !== "talk") return;
    const t = setInterval(() => {
      setPhaseLeft((v) => {
        if (v <= 1) { clearInterval(t); setPhase((p) => (p === "prep" ? "talk" : "p3")); return 0; }
        return v - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [phase]);

  const set = data?.payload?.set;
  const p2 = set?.part2;

  function startPrep() {
    setPhaseLeft(p2.prepSeconds);
    setPhase("prep");
  }
  function startTalk() {
    setPhaseLeft(p2.speakSeconds);
    setPhase("talk");
  }

  async function finish() {
    try {
      await api.submitSpeaking(attemptId, selfBand, violations);
      await api.finish(attemptId, { speakingBand: selfBand ?? undefined }).catch(() => {});
      navigate("/history");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error) return <div className="exam-shell"><p className="error">{error}</p><button className="primary" onClick={() => navigate("/")}>Back</button></div>;
  if (!data) return <div className="exam-shell"><p className="loading">Loading…</p></div>;

  return (
    <div className="exam">
      <header className="exambar">
        <div className="examtitle"><span className="tag">Speaking</span><span className="sub">3 parts · 11–14 minutes</span>
          {violations.length > 0 && <span className="integrity" title={violations.map((v) => v.type).join(", ")}>{violations.length} integrity event{violations.length === 1 ? "" : "s"}</span>}</div>
        <div className="tabs">
          <button className={`tab ${phase === "p1" ? "on" : ""}`} onClick={() => setPhase("p1")}>Part 1</button>
          <button className={`tab ${phase === "prep" || phase === "talk" ? "on" : ""}`} onClick={() => setPhase("prep")}>Part 2</button>
          <button className={`tab ${phase === "p3" ? "on" : ""}`} onClick={() => setPhase("p3")}>Part 3</button>
        </div>
        <div className={`clock ${left <= 120 ? "danger" : ""}`}>
          <span className="clocklabel">Session left</span>
          <span className="clockvalue">{fmt(left)}</span>
        </div>
      </header>

      <div className="microw">
        <MicRecorder
          recording={phase === "talk" || manual}
          label={phase === "talk" ? "Part 2 talk" : phase === "p1" ? "Part 1 answer" : phase === "p3" ? "Part 3 answer" : "Speaking"}
          onTake={(t) => setTakes((prev) => [t, ...prev])}
          onStatus={setMicStatus}
        />
        {(phase === "p1" || phase === "p3") && (
          <button className={`ghost small ${manual ? "on" : ""}`} onClick={() => setManual((m) => !m)}>
            {manual ? "Stop recording" : "Record an answer"}
          </button>
        )}
      </div>

      <main className="paper speaking">
        {phase === "p1" && (
          <>
            <div className="parthead"><h2>{set.part1.topic}</h2><p>Answer each question in two or three sentences. Speak out loud; there is nobody in the room.</p></div>
            <ol className="qlist">{set.part1.questions.map((q: string) => <li key={q}>{q}</li>)}</ol>
            <div className="cta-row"><button className="primary" onClick={() => setPhase("prep")}>Go to the cue card</button></div>
          </>
        )}

        {(phase === "prep" || phase === "talk") && (
          <>
            <div className="parthead"><h2>Cue card</h2></div>
            <div className="cuecard">
              <p className="cue">{p2.cue.split("\n")[0]}</p>
              <p className="cuetitle">You should say:</p>
              <ul>{p2.points.map((p: string) => <li key={p}>{p}</li>)}</ul>
            </div>
            <div className="timerbox">
              <span className="phase">{phase === "prep" ? "Preparation" : "Speaking"}</span>
              <span className="bigtime">{fmt(phaseLeft)}</span>
              <span className="muted">{phase === "prep" ? "Make notes. You cannot speak yet." : "Speak until the timer stops."}</span>
            </div>
            <div className="cta-row">
              {phase === "prep" ? <button className="primary" onClick={startTalk}>Start speaking</button> : <button className="ghost" onClick={() => setPhase("p3")}>Finish early</button>}
            </div>
          </>
        )}

        {phase === "p3" && (
          <>
            <div className="parthead"><h2>{set.part3.topic}</h2><p>Longer answers now: give a reason and an example.</p></div>
            <ol className="qlist">{set.part3.questions.map((q: string) => <li key={q}>{q}</li>)}</ol>
            <div className="cta-row"><button className="primary" onClick={() => setPhase("mark")}>Finish the interview</button></div>
          </>
        )}

        {phase === "mark" && (
          <>
            <div className="parthead"><h2>How did that go?</h2><p>Speaking cannot be scored by software. Pick the band that matches how fluently you actually spoke, and it goes into your overall band.</p></div>
            <div className="markopts big">
              {[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8].map((b) => (
                <button key={b} className={`markbtn ${selfBand === b ? "on" : ""}`} onClick={() => setSelfBand(b)}>{b}</button>
              ))}
            </div>
            <div className="cta-row"><button className="primary" disabled={selfBand == null} onClick={finish}>Save and finish</button></div>
          </>
        )}

        {takes.length > 0 && (
          <div className="takes">
            <h3>Your recordings</h3>
            <p className="muted">These stay on this device. Listen back before you rate yourself; nothing is uploaded.</p>
            {takes.map((t, i) => (
              <div className="take" key={t.url}>
                <span className="takelabel">{t.label}</span>
                <audio controls src={t.url} />
                <span className="muted">{Math.floor(t.seconds / 60)}:{String(t.seconds % 60).padStart(2, "0")}</span>
                <a className="ghost small" href={t.url} download={`speaking-${i + 1}.${t.ext}`}>Save</a>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
