import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { api, type SectionSummary } from "./api";
import ExamRunner from "./pages/ExamRunner";
import WritingRunner from "./pages/WritingRunner";
import SpeakingRunner from "./pages/SpeakingRunner";
import Practice from "./pages/Practice";
import Auth from "./pages/Auth";
import History from "./pages/History";
import BandCalculator from "./components/BandCalculator";

export function navigate(to: string) {
  window.history.pushState({}, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return path;
}

const SKILLS = [
  { key: "listening", label: "Listening", ar: "الاستماع", detail: "4 parts · 40 questions · 30 minutes · audio played once", accent: "#f97316" },
  { key: "reading", label: "Reading", ar: "القراءة", detail: "3 passages · 40 questions · 60 minutes", accent: "#22d3ee" },
  { key: "writing", label: "Writing", ar: "الكتابة", detail: "Task 1 and Task 2 · 60 minutes · word counts enforced", accent: "#a78bfa" },
  { key: "speaking", label: "Speaking", ar: "المحادثة", detail: "Part 1, cue card and discussion · prep and speak timers", accent: "#34d399" },
];

function Landing() {
  const [sections, setSections] = useState<SectionSummary[]>([]);
  const [examList, setExamList] = useState<{ slug: string; title: string; level: string; sections: SectionSummary[] }[]>([]);
  const [examSlug, setExamSlug] = useState("academic-1");
  const [spot, setSpot] = useState({ x: 50, y: 20 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<{ name: string | null; isGuest: boolean } | null>(null);

  useEffect(() => {
    api.me().then((r) => setUser(r.user)).catch(() => setUser(null));
    api.exams()
      .then((r) => {
        setExamList(r.exams);
        setSections(r.exams[0]?.sections ?? []);
        setExamSlug(r.exams[0]?.slug ?? "academic-1");
      })
      .catch(() => {});
  }, []);

  async function start(skill: string = "listening") {
    setBusy(true);
    setError(null);
    try {
      try { await api.me(); } catch { await api.guest(); }
      const { attemptId } = await api.startAttempt(examSlug);
      navigate(skill === "listening" ? `/exam/${attemptId}` : `/exam/${attemptId}/${skill}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const ready = sections.find((s) => s.skill === "listening")?.ready;

  return (
    <div
      className="landing"
      onMouseMove={(e) => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setSpot({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
      }}
      style={{ ["--spot-x" as string]: `${spot.x}%`, ["--spot-y" as string]: `${spot.y}%` }}
    >
      <div className="spotlight" aria-hidden />
      <div className="aurora" aria-hidden>
        <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />
      </div>

      <header className="nav">
        <div className="brand"><span className="mark">9</span> IELTS Mock Lab</div>
        <nav>
          <a href="#how">How it works</a>
          <a href="#bands">Bands</a>
          <button className="ghost" onClick={() => navigate("/history")}>My attempts</button>
          <button className="ghost" onClick={() => navigate("/auth")}>Account</button>
        </nav>
      </header>

      <main>
        <section className="hero">
          <motion.p className="eyebrow" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            IELTS Academic · computer-delivered style
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.05 }}>
            Sit the exam.<br /><span className="grad">Not a quiz.</span>
          </motion.h1>
          <motion.p className="lede" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2, duration: 0.6 }}>
            Full-length Academic mock tests with the real clock: one continuous listening recording,
            no pause, auto-submit at zero, and scoring done on the server against a key you never see.
          </motion.p>
          <p className="ar">امتحان آيلتس أكاديمي كامل، بتوقيت صارم، وتصحيح من السيرفر</p>
          {examList.length > 1 && (
            <div className="exampick">
              <span>Paper</span>
              {examList.map((e) => (
                <button
                  key={e.slug}
                  className={`pick ${examSlug === e.slug ? "on" : ""}`}
                  onClick={() => { setExamSlug(e.slug); setSections(e.sections); }}
                >
                  {e.title.replace("IELTS ", "")}
                  <em>{e.sections.filter((x) => x.ready).length}/4 sections</em>
                </button>
              ))}
            </div>
          )}
          <div className="cta-row">
            <button className="primary" onClick={() => start("listening")} disabled={busy}>
              {busy ? "Setting up…" : "Start the Listening mock"}
            </button>
            <button className="ghost" onClick={() => navigate("/history")}>See my band history</button>
            <button className="ghost" onClick={() => navigate("/practice")}>Practice bank</button>
          </div>
          {error && <p className="error">{error}</p>}
          <p className="fineprint">
            Start straight away as a guest: your attempts are saved in this browser.{" "}
            {user?.isGuest !== false ? (
              <>
                Add an account whenever you like and the attempts you already sat come with it, so they follow you to
                another device. <button className="linkish" onClick={() => navigate("/auth")}>Add an account</button>
              </>
            ) : (
              <>Signed in as {user?.name ?? "you"}, so your attempts follow you to another device.</>
            )}
          </p>
        </section>

        <section className="cards" id="how">
          {SKILLS.map((s, i) => {
            const meta = sections.find((x) => x.skill === s.key);
            const live = meta?.ready ?? s.key === "listening";
            return (
              <motion.article
                key={s.key}
                className={`card ${live ? "live" : "soon"}`}
                style={{ ["--accent" as string]: s.accent }}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + i * 0.07, duration: 0.5 }}
                whileHover={{ y: -6, rotateX: 3, rotateY: -3 }}
                onClick={() => live && start(s.key)}
              >
                <div className="card-top">
                  <h3>{s.label}</h3>
                  <span className={`pill ${live ? "on" : ""}`}>{live ? "Live" : "Building"}</span>
                </div>
                <p className="ar-small">{s.ar}</p>
                <p className="detail">{s.detail}</p>
                <div className="shine" />
              </motion.article>
            );
          })}
        </section>

        <section className="strip" id="bands">
          <div>
            <h2>Scored the way IELTS scores</h2>
            <p>
              Raw marks convert through the published Academic tables, per section. The overall band is the mean of
              the four sections rounded to the nearest half band. The review screen shows every answer, the correct
              one, and why.
            </p>
          </div>
          <table className="bandtable">
            <thead><tr><th>Raw /40</th><th>Band</th></tr></thead>
            <tbody>
              {[["39–40", "9.0"], ["35–36", "8.0"], ["30–31", "7.0"], ["23–25", "6.0"], ["16–17", "5.0"], ["10–12", "4.0"]].map(([r, b]) => (
                <tr key={r}><td>{r}</td><td>{b}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="stats">
          {[["4", "sections, timed like the real paper"], ["40", "questions in Listening and in Reading"], ["0.5", "the band step IELTS actually uses"], ["0", "cards needed. An account is optional"]].map(([n, label]) => (
            <div key={label} className="stat">
              <b>{n}</b>
              <span>{label}</span>
            </div>
          ))}
        </section>

        <section className="calcwrap">
          <div className="calcintro">
            <h2>Drag it. See the band.</h2>
            <p>
              The same conversion the exam uses, in your hands. Move the sliders to your raw Listening and Reading
              marks and your Writing and Speaking bands; the overall band is the mean, rounded to the nearest half.
            </p>
          </div>
          <BandCalculator />
        </section>

        <section className="honest">
          <h2>What is honest about this mock</h2>
          <ul>
            <li><b>Audio is synthesised.</b> The listening recording is generated speech, one voice per speaker, not a Cambridge recording. It plays once, with no scrub bar and no replay.</li>
            <li><b>Questions are original.</b> Nothing is copied from Cambridge or the British Council. They are written to the same shape and difficulty.</li>
            <li><b>Writing and Speaking are not machine-graded.</b> You get the timer, the word counts and the official descriptors to mark yourself against. A fake automatic band would be worse than none.</li>
          </ul>
        </section>
      </main>

      <footer className="foot">
        <span>IELTS Mock Lab · built for Abdullah</span>
        <span>{ready ? "Listening live" : "Listening coming up"}</span>
      </footer>
    </div>
  );
}

export default function App() {
  const path = usePath();
  const route = useMemo(() => {
    const m = path.match(/^\/exam\/([\w-]+)(?:\/(\w+))?/);
    if (m) return { page: "exam" as const, id: m[1], skill: m[2] ?? "listening" };
    if (path === "/history") return { page: "history" as const, id: "", skill: "listening" };
    if (path === "/practice") return { page: "practice" as const, id: "", skill: "listening" };
    if (path === "/auth") return { page: "auth" as const, id: "", skill: "listening" };
    return { page: "landing" as const, id: "", skill: "listening" };
  }, [path]);

  if (route.page === "exam" && (route as any).skill === "writing") return <WritingRunner attemptId={route.id} />;
  if (route.page === "exam" && (route as any).skill === "speaking") return <SpeakingRunner attemptId={route.id} />;
  if (route.page === "exam") return <ExamRunner attemptId={route.id} skill={(route as any).skill} />;
  if (route.page === "history") return <History />;
  if (route.page === "practice") return <Practice />;
  if (route.page === "auth") return <Auth />;
  return <Landing />;
}
