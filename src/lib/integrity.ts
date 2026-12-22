import { useCallback, useEffect, useState } from "react";

export type IntegrityEvent = { type: string; at: string };

/**
 * Integrity logging shared by every section. It records what the browser can
 * actually observe: leaving the paper, blocked copy/paste/right-click, and
 * signs that the paper has been machine-translated. It cannot see extensions
 * or anything happening outside this tab.
 */
export function useIntegrity(active: boolean) {
  const [violations, setViolations] = useState<IntegrityEvent[]>([]);

  const log = useCallback((type: string) => {
    setViolations((v) => (v.length > 49 ? v : [...v, { type, at: new Date().toISOString() }]));
  }, []);

  useEffect(() => {
    if (!active) return;

    const openedAt = Date.now();
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const onVisibility = () => {
      clearTimeout(blurTimer);
      if (document.hidden) log("left the paper");
    };
    // Only a blur that lasts: the camera prompt and system dialogs blur the window too.
    const onBlur = () => {
      if (Date.now() - openedAt < 15000) return;
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!document.hidden && !document.hasFocus()) log("window lost focus");
      }, 1200);
    };
    const onFocus = () => clearTimeout(blurTimer);
    const block = (e: Event) => { e.preventDefault(); log(`${e.type} blocked`); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["c", "x", "v", "u", "p"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        log(`keyboard ${e.key.toLowerCase()} blocked`);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    for (const ev of ["copy", "cut", "paste", "contextmenu"]) document.addEventListener(ev, block);
    document.addEventListener("keydown", onKey);

    const seen = new Set<string>();
    const flag = (what: string) => {
      const key = what === "paper text rewritten" ? `${what}:${Math.floor(Date.now() / 5000)}` : what;
      if (seen.has(key)) return;
      seen.add(key);
      log(`translation: ${what}`);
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
        if (m.type !== "characterData") continue;
        const el = m.target instanceof Element ? m.target : m.target.parentElement;
        // only the exam's own wording counts, never the clock or the word counter
        if (el && el.closest(".qprompt, .passage, .cue, .cuetitle, .parthead, .cuecard")) flag("paper text rewritten");
      }
    };

    const domObs = new MutationObserver(onMut);
    domObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "lang", "style"] });
    const paper = document.querySelector(".paper");
    if (paper) domObs.observe(paper, { characterData: true, subtree: true });
    const bodyObs = new MutationObserver(pageSignals);
    bodyObs.observe(document.body, { childList: true });
    pageSignals();

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      clearTimeout(blurTimer);
      for (const ev of ["copy", "cut", "paste", "contextmenu"]) document.removeEventListener(ev, block);
      document.removeEventListener("keydown", onKey);
      domObs.disconnect();
      bodyObs.disconnect();
    };
  }, [active, log]);

  return { violations, log };
}
