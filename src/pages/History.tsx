import { useEffect, useState } from "react";
import { api } from "../api";
import { navigate } from "../App";

export default function History() {
  const [rows, setRows] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api.history().then((r) => setRows(r.attempts)).catch((e) => setErr(e.message)); }, []);

  const bands = rows.map((r) => r.overall_band).filter((b) => typeof b === "number") as number[];

  return (
    <div className="landing history">
      <header className="nav">
        <div className="brand"><span className="mark">9</span> IELTS Mock Lab</div>
        <nav><button className="ghost" onClick={() => navigate("/")}>New attempt</button></nav>
      </header>
      <main>
        <h1 className="pagetitle">Your attempts</h1>
        {err && <p className="error">{err}</p>}
        {rows.length === 0 && !err && <p className="lede">Nothing yet. Sit the Listening section and it will appear here with its band.</p>}
        {bands.length > 0 && (
          <div className="trend">
            <span>Best overall</span>
            <b>{Math.max(...bands).toFixed(1)}</b>
            <span>Attempts</span>
            <b>{rows.length}</b>
          </div>
        )}
        <div className="attemptlist">
          {rows.map((r) => {
            const b = r.bands ? JSON.parse(r.bands) : {};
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
                <button className="ghost small" onClick={() => navigate(`/exam/${r.id}`)}>Open</button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
