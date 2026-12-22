// Contract test against a running worker (local `wrangler dev` or the live URL).
//   API_BASE=https://... node tests/api-contract.mjs
const BASE = (process.env.API_BASE || "http://127.0.0.1:8787").replace(/\/$/, "");

let cookie = "";
const call = async (path, init = {}) => {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...(init.headers || {}) },
  });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
};

const fail = (msg) => { console.error("FAIL", msg); process.exitCode = 1; };
const ok = (cond, msg) => (cond ? console.log("ok  ", msg) : fail(msg));

const main = async () => {
  // register and sign in against the same database the rest of the run uses
  const email = `contract_${Date.now()}@example.com`;
  const reg = await call("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password: "testpass1234", name: "Contract" }),
  });
  ok(reg.status === 200 && reg.body.user?.email === email, "register creates an account");
  const me = await call("/api/me");
  ok(me.body.user?.email === email && me.body.user?.isGuest === false, "the session belongs to the new account");

  await call("/api/auth/logout", { method: "POST" });
  const anon = await call("/api/me");
  ok(anon.status === 401, "logout clears the session");

  const login = await call("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: "testpass1234" }),
  });
  ok(login.status === 200 && login.body.user?.email === email, "login works with the same password");
  const wrong = await call("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password: "wrongpassword" }) });
  ok(wrong.status === 401, "a wrong password is refused");

  await call("/api/auth/guest", { method: "POST" });
  const started = await call("/api/attempts", { method: "POST", body: JSON.stringify({ examSlug: "academic-1" }) });
  const id = started.body.attemptId;
  ok(!!id, "a guest can start an attempt");

  await call(`/api/attempts/${id}/sections/listening`);
  const listening = await call(`/api/attempts/${id}/sections/listening/submit`, {
    method: "POST",
    body: JSON.stringify({ responses: {}, violations: [{ type: "left the paper", at: new Date().toISOString() }] }),
  });
  ok(listening.body.review.total === 40, "listening scores out of 40 points");
  ok(listening.body.review.violations.length === 1, "integrity events come back with the review");

  const first = await call(`/api/attempts/${id}/finish`, { method: "POST", body: "{}" });
  ok(first.body.overallBand === 0, "finish uses the stored section band, not the client");

  const forged = await call(`/api/attempts/${id}/finish`, { method: "POST", body: JSON.stringify({ writingBand: 9 }) });
  ok(forged.body.overallBand === 0, "a band the client claims is ignored");

  await call(`/api/attempts/${id}/sections/writing`);
  const marks = { W1: { task: 6.5, coherence: 6.5, lexical: 6.5, grammar: 6.5 }, W2: { task: 6.5, coherence: 6.5, lexical: 6.5, grammar: 6.5 } };
  const writing = await call(`/api/attempts/${id}/sections/writing/submit`, {
    method: "POST",
    body: JSON.stringify({ texts: { W1: "word ".repeat(160), W2: "word ".repeat(260) }, selfBands: marks }),
  });
  ok(writing.body.review.band === 6.5, "writing stores the self-marked band");

  const after = await call(`/api/attempts/${id}/finish`, { method: "POST", body: "{}" });
  ok(after.body.overallBand === 3.5, "finish picks the writing band up from the database (mean of 0 and 6.5)");

  const reFinish = await call(`/api/attempts/${id}/finish`, { method: "POST", body: "{}" });
  ok(reFinish.body.overallBand === 3.5, "a second finish does not wipe the stored bands");
};

main().catch((e) => fail(e.message));
