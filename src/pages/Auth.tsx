import { useEffect, useState } from "react";
import { api } from "../api";
import { navigate } from "../App";

type Me = { id: string; name: string | null; email: string | null; isGuest: boolean };

export default function Auth() {
  const [me, setMe] = useState<Me | null>(null);
  const [mode, setMode] = useState<"upgrade" | "signin">("upgrade");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.me().then((r) => setMe(r.user)).catch(() => setMe(null));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (mode === "upgrade") await api.upgrade(email, password, name);
      else await api.login(email, password);
      navigate("/history");
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  async function signOut() {
    await api.logout().catch(() => {});
    navigate("/");
  }

  const registered = me && !me.isGuest;

  return (
    <div className="landing authpage">
      <header className="nav">
        <div className="brand"><span className="mark">9</span> IELTS Mock Lab</div>
        <nav><button className="ghost" onClick={() => navigate("/")}>Back to the papers</button></nav>
      </header>

      <main>
        <h1 className="pagetitle">Your account</h1>

        {registered ? (
          <>
            <p className="lede">
              Signed in as <b>{me!.name ?? me!.email}</b>{me!.email ? ` (${me!.email})` : ""}. Your attempts are saved to this
              account, so they follow you to another device.
            </p>
            <div className="cta-row">
              <button className="primary" onClick={() => navigate("/history")}>My attempts</button>
              <button className="ghost" onClick={signOut}>Sign out</button>
            </div>
          </>
        ) : (
          <>
            <p className="lede">
              You are working as a guest, which means these attempts live in this browser only. Add an email and a password and
              the same account keeps every attempt you have already sat.
            </p>

            <div className="topics">
              <button className={`pick ${mode === "upgrade" ? "on" : ""}`} onClick={() => setMode("upgrade")}>Keep my attempts</button>
              <button className={`pick ${mode === "signin" ? "on" : ""}`} onClick={() => setMode("signin")}>I already have an account</button>
            </div>

            <form className="authform" onSubmit={submit}>
              {mode === "upgrade" && (
                <label>
                  <span>Name</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
                </label>
              )}
              <label>
                <span>Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                <span>Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete={mode === "upgrade" ? "new-password" : "current-password"}
                  minLength={8}
                  required
                />
              </label>
              {err && <p className="error">{err}</p>}
              <div className="cta-row">
                <button className="primary" type="submit" disabled={busy}>
                  {busy ? "Saving…" : mode === "upgrade" ? "Save my attempts to an account" : "Sign in"}
                </button>
              </div>
              <p className="muted small">
                {mode === "upgrade"
                  ? "Signing in to a different account later will not bring this browser's guest attempts with it."
                  : "Signing in here replaces the guest session in this browser. Guest attempts stay on the guest account."}
              </p>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
