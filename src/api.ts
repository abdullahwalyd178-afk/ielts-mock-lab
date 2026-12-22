export type SectionSummary = { skill: string; minutes: number; questions: number; ready: boolean };

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  me: () => req<{ user: { id: string; name: string | null; email: string | null; isGuest: boolean } }>("/api/me"),
  guest: () => req<{ user: unknown }>("/api/auth/guest", { method: "POST" }),
  login: (email: string, password: string) => req<{ user: unknown }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (email: string, password: string, name: string) => req<{ user: unknown }>("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password, name }) }),
  logout: () => req("/api/auth/logout", { method: "POST" }),
  exams: () => req<{ exams: { slug: string; title: string; level: string; sections: SectionSummary[] }[] }>("/api/exams"),
  startAttempt: (examSlug: string) => req<{ attemptId: string }>("/api/attempts", { method: "POST", body: JSON.stringify({ examSlug }) }),
  attempt: (id: string) => req<any>(`/api/attempts/${id}`),
  section: (id: string, skill: string) => req<any>(`/api/attempts/${id}/sections/${skill}`),
  submit: (id: string, skill: string, responses: Record<string, string | string[]>, autoSubmitted = false, violations: { type: string; at: string }[] = []) =>
    req<any>(`/api/attempts/${id}/sections/${skill}/submit`, { method: "POST", body: JSON.stringify({ responses, autoSubmitted, violations }) }),
  finish: (id: string, body: { writingBand?: number; speakingBand?: number }) =>
    req<any>(`/api/attempts/${id}/finish`, { method: "POST", body: JSON.stringify(body) }),
  history: () => req<{ attempts: any[] }>("/api/attempts"),
  bankCheck: (answers: Record<string, string>) => req<any>("/api/bank/check", { method: "POST", body: JSON.stringify({ answers }) }),
};
