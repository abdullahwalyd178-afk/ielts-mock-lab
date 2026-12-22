import { useEffect, useRef, useState } from "react";

type Status = "idle" | "starting" | "live" | "denied" | "unsupported";

/**
 * Browser camera proctoring. It can see whether the camera is on and whether
 * the frame is usable, and it uses the browser's FaceDetector when the browser
 * provides one. It cannot see other screens, other people off camera, or stop a
 * screenshot, and the UI says so rather than pretending otherwise.
 */
export default function Proctor({ onViolation, onStatusChange }: { onViolation: (type: string) => void; onStatusChange?: (s: Status) => void }) {
  const [status, setStatus] = useState<Status>("idle");
  const [face, setFace] = useState<"unknown" | "present" | "absent">("unknown");
  const [note, setNote] = useState<string>("");

  useEffect(() => { onStatusChange?.(status); }, [status]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const misses = useRef(0);
  const reported = useRef<Set<string>>(new Set());

  const once = (type: string) => {
    if (reported.current.has(type)) return;
    reported.current.add(type);
    onViolation(type);
  };

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("unsupported");
      setNote("This browser cannot open a camera.");
      return;
    }
    setStatus("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: "user" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setStatus("live");
      stream.getVideoTracks()[0].addEventListener("ended", () => {
        setStatus("denied");
        once("camera stopped");
      });
    } catch {
      setStatus("denied");
      setNote("Camera permission was refused, so this session is not camera-proctored.");
      once("camera permission refused");
    }
  }

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  useEffect(() => {
    if (status !== "live") return;
    const timer = setInterval(async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) {
        once("camera stopped");
        return;
      }
      const canvas = canvasRef.current ?? (canvasRef.current = document.createElement("canvas"));
      canvas.width = 160;
      canvas.height = 120;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
      const mean = sum / (data.length / 4);
      if (mean < 12) {
        once("camera covered or too dark");
        setFace("absent");
        return;
      }
      const FD = (window as unknown as { FaceDetector?: new (o?: unknown) => { detect: (s: CanvasImageSource) => Promise<unknown[]> } }).FaceDetector;
      if (FD) {
        try {
          const faces = await new FD({ fastMode: true }).detect(video);
          if (faces.length > 0) {
            misses.current = 0;
            setFace("present");
          } else {
            misses.current += 1;
            setFace("absent");
            if (misses.current >= 3) once("no face in frame");
          }
        } catch {
          setFace("unknown");
        }
      } else {
        setFace("unknown");
        setNote("This browser does not offer face detection, so the camera is on and watched but faces are not counted.");
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [status]);

  if (status === "idle" || status === "starting") {
    return (
      <div className="proctor idle">
        <div>
          <b>Camera proctoring</b>
          <span>The paper records tab switches and blocked copy attempts already. With the camera on it also records if the camera stops or, where the browser supports it, if no face is in frame.</span>
        </div>
        <button className="primary" onClick={start} disabled={status === "starting"}>
          {status === "starting" ? "Starting…" : "Turn on the camera"}
        </button>
      </div>
    );
  }

  return (
    <div className={`proctor live ${status === "live" ? "" : "off"}`}>
      <video ref={videoRef} muted playsInline autoPlay className="procvideo" />
      <div className="procinfo">
        <b>{status === "live" ? "Camera on" : "Camera off"}</b>
        <span>{status === "live" ? (face === "present" ? "Face detected" : face === "absent" ? "No face in frame" : "Watching") : "Not proctored by camera"}</span>
        {note && <em>{note}</em>}
      </div>
    </div>
  );
}
