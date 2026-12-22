import { useEffect, useRef, useState } from "react";

export type Take = { url: string; seconds: number; label: string };

type Props = {
  /** true while the parent wants audio captured (e.g. the Part 2 talk phase) */
  recording: boolean;
  label: string;
  onTake: (t: Take) => void;
  onStatus?: (s: "idle" | "ready" | "denied" | "unsupported") => void;
};

/**
 * Records the candidate's microphone locally. Nothing is uploaded: the blob
 * stays in this tab and can be played back or downloaded before the page closes.
 */
export default function MicRecorder({ recording, label, onTake, onStatus }: Props) {
  const [status, setStatus] = useState<"idle" | "ready" | "denied" | "unsupported">("idle");
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const startedRef = useRef<number>(0);

  useEffect(() => {
    onStatus?.(status);
  }, [status, onStatus]);

  useEffect(() => {
    if (!recording) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    async function begin() {
      if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setStatus("unsupported");
        setErr("This browser cannot record audio. You can still speak your answers and rate yourself.");
        return;
      }
      try {
        const stream = streamRef.current ?? (await navigator.mediaDevices.getUserMedia({ audio: true }));
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        setStatus("ready");
        setErr(null);

        // level meter
        try {
          const ctx = ctxRef.current ?? new AudioContext();
          ctxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteTimeDomainData(buf);
            let peak = 0;
            for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
            setLevel(Math.min(1, peak / 60));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        } catch { /* meter is decoration */ }

        const rec = new MediaRecorder(stream);
        chunksRef.current = [];
        rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
        rec.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: chunksRef.current[0]?.type || "audio/webm" });
          if (blob.size > 0) {
            onTake({ url: URL.createObjectURL(blob), seconds: Math.round((Date.now() - startedRef.current) / 1000), label });
          }
        };
        startedRef.current = Date.now();
        setElapsed(0);
        timer = setInterval(() => setElapsed(Math.round((Date.now() - startedRef.current) / 1000)), 500);
        rec.start();
        recRef.current = rec;
      } catch (e) {
        setStatus("denied");
        setErr("The microphone is blocked or missing. Allow it in the address bar, or speak your answers and rate yourself.");
      }
    }

    begin();

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      cancelAnimationFrame(rafRef.current);
      setLevel(0);
      const rec = recRef.current;
      if (rec && rec.state !== "inactive") rec.stop();
      recRef.current = null;
    };
  }, [recording]);

  if (status === "denied" || status === "unsupported") {
    return <div className="micnote warn">{err}</div>;
  }

  return (
    <div className={`micbar ${recording ? "live" : ""}`}>
      <span className="micdot" />
      <span className="miclabel">{recording ? "Recording your answer" : "Microphone ready"}</span>
      <span className="meter" aria-hidden>
        {Array.from({ length: 14 }).map((_, i) => (
          <i key={i} style={{ height: `${8 + Math.round(level * 26 * (0.5 + ((i * 7) % 10) / 10))}px` }} />
        ))}
      </span>
      <span className="mictime">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</span>
    </div>
  );
}
