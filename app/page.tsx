"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import {
  angularDistanceDeg,
  outlineToSvgPath,
  projectToScreen,
  screenToWorld,
} from "@/lib/tracing";
import type {
  CloseUpStroke,
  Emotion,
  GenerateResponse,
  OutlinePoint,
} from "@/lib/types";

type Stage =
  | "intro"
  | "outline"
  | "offering"
  | "closeup"
  | "reveal";

const EMOTIONS: Emotion[] = [
  "calm",
  "awe",
  "gratitude",
  "curiosity",
  "longing",
  "joy",
  "sadness",
  "peace",
];

// Stub palette for v1 (close-up color extraction is a stretch feature).
const STUB_PALETTE: [string, string, string] = ["#5b3a1e", "#7a8b3a", "#d9c89a"];

// Minimum number of points before we'll consider a trace "closed".
const MIN_OUTLINE_POINTS = 24;
// Player must return within this many degrees of the start point to close.
const CLOSE_THRESHOLD_DEG = 8;

export default function Home() {
  const [stage, setStage] = useState<Stage>("intro");
  const [needsOrientationPermission, setNeedsOrientationPermission] =
    useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  // Stage data — kept in refs where re-renders would cost frames.
  const outlineRef = useRef<OutlinePoint[]>([]);
  const [outlineClosed, setOutlineClosed] = useState(false);
  const [offeringText, setOfferingText] = useState("");
  const [emotion, setEmotion] = useState<Emotion | null>(null);
  const [closeUp, setCloseUp] = useState<CloseUpStroke[]>([]);
  const [activeColor, setActiveColor] = useState(STUB_PALETTE[0]);
  const [generating, setGenerating] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  return (
    <main className="fixed inset-0 overflow-hidden bg-black text-white">
      {stage === "intro" && (
        <Intro
          permissionError={permissionError}
          onBegin={async () => {
            setPermissionError(null);

            // iOS Safari requires the orientation permission request to be
            // initiated synchronously from a user gesture — i.e. before any
            // `await`. So we kick off that promise *first*, then handle camera.
            const Cls = DeviceOrientationEvent as IOSDeviceOrientationEvent;
            const orientPromise =
              typeof Cls.requestPermission === "function"
                ? Cls.requestPermission()
                : null;

            try {
              // Now camera (also gesture-bound, but more lenient).
              await requestCameraPermission();

              // Settle the orientation permission result.
              if (orientPromise) {
                const result = await orientPromise;
                if (result !== "granted") {
                  throw new Error(
                    "Motion access denied — the trace can't stay anchored without it."
                  );
                }
                setNeedsOrientationPermission(true);
              }

              setStage("outline");
            } catch (e) {
              setPermissionError(
                e instanceof Error ? e.message : "permission denied"
              );
            }
          }}
        />
      )}

      {stage === "outline" && (
        <OutlineStage
          needsOrientationPermission={needsOrientationPermission}
          outlineRef={outlineRef}
          outlineClosed={outlineClosed}
          setOutlineClosed={setOutlineClosed}
          onDone={() => setStage("offering")}
        />
      )}

      {stage === "offering" && (
        <OfferingStage
          offeringText={offeringText}
          setOfferingText={setOfferingText}
          emotion={emotion}
          setEmotion={setEmotion}
          onDone={() => setStage("closeup")}
        />
      )}

      {stage === "closeup" && (
        <CloseUpStage
          activeColor={activeColor}
          setActiveColor={setActiveColor}
          closeUp={closeUp}
          setCloseUp={setCloseUp}
          onDone={async () => {
            setStage("reveal");
            setGenerating(true);
            setGenerateError(null);
            try {
              const res = await fetch("/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  outlineSvgPath: outlineToSvgPath(outlineRef.current),
                  paletteHex: STUB_PALETTE,
                  closeUpSvg: closeUpToSvg(closeUp),
                  offeringText,
                  emotion,
                }),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error ?? `HTTP ${res.status}`);
              }
              const data = (await res.json()) as GenerateResponse;
              setGeneratedImage(`data:image/png;base64,${data.imageBase64}`);
            } catch (e) {
              setGenerateError(
                e instanceof Error ? e.message : "generation failed"
              );
            } finally {
              setGenerating(false);
            }
          }}
        />
      )}

      {stage === "reveal" && (
        <RevealStage
          generating={generating}
          image={generatedImage}
          error={generateError}
          onRestart={() => {
            outlineRef.current = [];
            setOutlineClosed(false);
            setOfferingText("");
            setEmotion(null);
            setCloseUp([]);
            setActiveColor(STUB_PALETTE[0]);
            setGeneratedImage(null);
            setGenerateError(null);
            setStage("intro");
          }}
        />
      )}
    </main>
  );
}

// --- Permissions -----------------------------------------------------------

type IOSDeviceOrientationEvent = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

async function requestCameraPermission(): Promise<void> {
  // Just a permission probe — actual stream is acquired in CameraView.
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" } },
    audio: false,
  });
  // Release immediately; CameraView will request again.
  stream.getTracks().forEach((t) => t.stop());
}

// --- Intro ----------------------------------------------------------------

function Intro({
  onBegin,
  permissionError,
}: {
  onBegin: () => void;
  permissionError: string | null;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-between p-8 pt-16 pb-12">
      <div className="space-y-4 text-center">
        <h1 className="text-3xl font-light tracking-wide">Tree Tracer</h1>
        <p className="text-sm text-white/70 leading-relaxed">
          Find a tree in a quiet place.
          <br />
          Stand where you can see it whole.
          <br />
          We&rsquo;ll trace it together.
        </p>
      </div>
      <div className="flex flex-col items-center gap-4">
        {permissionError && (
          <p className="text-sm text-red-300 max-w-xs text-center">
            {permissionError}
          </p>
        )}
        <button
          onClick={onBegin}
          className="rounded-full bg-white/90 px-8 py-4 text-black text-sm font-medium tracking-wide active:scale-95 transition"
        >
          Begin
        </button>
        <p className="text-xs text-white/40 text-center max-w-[14rem]">
          We&rsquo;ll ask to use your camera and motion sensors.
        </p>
      </div>
    </div>
  );
}

// --- Outline stage --------------------------------------------------------

function OutlineStage({
  outlineRef,
  outlineClosed,
  setOutlineClosed,
  onDone,
}: {
  needsOrientationPermission: boolean;
  outlineRef: RefObject<OutlinePoint[]>;
  outlineClosed: boolean;
  setOutlineClosed: (v: boolean) => void;
  onDone: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orientationRef = useRef({ yaw: 0, pitch: 0 });
  const drawingRef = useRef(false);
  const [pointCount, setPointCount] = useState(0);

  // Acquire camera.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled || !videoRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      } catch (e) {
        console.error("camera error", e);
      }
    })();
    return () => {
      cancelled = true;
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Listen for device orientation.
  useEffect(() => {
    const handler = (e: DeviceOrientationEvent) => {
      if (e.alpha != null) orientationRef.current.yaw = e.alpha;
      if (e.beta != null) orientationRef.current.pitch = e.beta;
    };
    window.addEventListener("deviceorientation", handler);
    return () => window.removeEventListener("deviceorientation", handler);
  }, []);

  // Render loop.
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Vignette + monochrome wash overlay (the GDD's "screen flattens").
          ctx.fillStyle = "rgba(20, 25, 30, 0.35)";
          ctx.fillRect(0, 0, w, h);

          // Trace line.
          const { yaw, pitch } = orientationRef.current;
          const points = outlineRef.current;
          if (points.length > 1) {
            ctx.lineWidth = 3;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.strokeStyle = "rgba(163, 230, 53, 0.95)";
            ctx.shadowColor = "rgba(163, 230, 53, 0.6)";
            ctx.shadowBlur = 8;
            ctx.beginPath();
            for (let i = 0; i < points.length; i++) {
              const proj = projectToScreen(points[i], yaw, pitch, w, h);
              if (i === 0) ctx.moveTo(proj.x, proj.y);
              else ctx.lineTo(proj.x, proj.y);
            }
            ctx.stroke();
            ctx.shadowBlur = 0;
          }

          // Trace point glow at the active drawing reticle (screen center).
          ctx.fillStyle = "rgba(163, 230, 53, 0.9)";
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, 6, 0, Math.PI * 2);
          ctx.fill();

          // Start-point marker if we have one.
          if (points.length > 0) {
            const startProj = projectToScreen(points[0], yaw, pitch, w, h);
            ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(startProj.x, startProj.y, 12, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [outlineRef]);

  // Resize canvas to viewport.
  useEffect(() => {
    const resize = () => {
      const c = canvasRef.current;
      if (!c) return;
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      drawingRef.current = true;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const { yaw, pitch } = orientationRef.current;
      const pt = screenToWorld(e.clientX, e.clientY, yaw, pitch, w, h);
      outlineRef.current.push(pt);
      setPointCount(outlineRef.current.length);
    },
    [outlineRef]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!drawingRef.current) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const { yaw, pitch } = orientationRef.current;
      const pt = screenToWorld(e.clientX, e.clientY, yaw, pitch, w, h);
      outlineRef.current.push(pt);
      setPointCount(outlineRef.current.length);

      // Detect closure.
      if (outlineRef.current.length > MIN_OUTLINE_POINTS) {
        const start = outlineRef.current[0];
        if (angularDistanceDeg(start, pt) < CLOSE_THRESHOLD_DEG) {
          setOutlineClosed(true);
        }
      }
    },
    [outlineRef, setOutlineClosed]
  );

  const onPointerUp = useCallback(() => {
    drawingRef.current = false;
  }, []);

  return (
    <div className="relative h-full w-full">
      <video
        ref={videoRef}
        playsInline
        muted
        className="absolute inset-0 h-full w-full object-cover grayscale contrast-110"
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <div className="pointer-events-none absolute top-6 inset-x-0 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-white/70">
          Trace the outline
        </p>
        <p className="text-xs text-white/40 mt-1">
          {pointCount === 0
            ? "Touch where you want to start"
            : outlineClosed
              ? "Trace closed"
              : "Pan back to your starting point"}
        </p>
      </div>
      {outlineClosed && (
        <div className="absolute bottom-10 inset-x-0 flex justify-center">
          <button
            onClick={onDone}
            className="rounded-full bg-lime-300 px-8 py-3 text-black text-sm font-medium active:scale-95 transition"
          >
            Continue
          </button>
        </div>
      )}
      {!outlineClosed && pointCount > 4 && (
        <div className="absolute bottom-10 inset-x-0 flex justify-center">
          <button
            onClick={() => {
              outlineRef.current = [];
              setOutlineClosed(false);
              setPointCount(0);
            }}
            className="rounded-full border border-white/30 px-5 py-2 text-white/80 text-xs"
          >
            Restart trace
          </button>
        </div>
      )}
    </div>
  );
}

// --- Offering stage -------------------------------------------------------

function OfferingStage({
  offeringText,
  setOfferingText,
  emotion,
  setEmotion,
  onDone,
}: {
  offeringText: string;
  setOfferingText: (v: string) => void;
  emotion: Emotion | null;
  setEmotion: (e: Emotion) => void;
  onDone: () => void;
}) {
  const canContinue = offeringText.trim().length > 0 || emotion !== null;
  return (
    <div className="flex h-full w-full flex-col items-center justify-between p-6 pt-12 pb-10 gap-6 overflow-y-auto">
      <div className="text-center space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-white/60">
          Make an offering
        </p>
        <p className="text-sm text-white/50 mt-2">
          Words, a feeling, or both.
        </p>
      </div>

      <textarea
        value={offeringText}
        onChange={(e) => setOfferingText(e.target.value)}
        placeholder="Anything you want to say to the tree…"
        rows={4}
        className="w-full max-w-sm rounded-2xl bg-white/5 border border-white/10 p-4 text-sm placeholder:text-white/30 focus:outline-none focus:border-white/30"
      />

      <div className="grid grid-cols-4 gap-3 w-full max-w-sm">
        {EMOTIONS.map((emo) => (
          <button
            key={emo}
            onClick={() => setEmotion(emo)}
            className={`aspect-square rounded-full text-xs capitalize transition ${
              emotion === emo
                ? "bg-lime-300 text-black"
                : "bg-white/5 text-white/70 active:bg-white/10"
            }`}
          >
            {emo}
          </button>
        ))}
      </div>

      <button
        onClick={onDone}
        disabled={!canContinue}
        className="rounded-full bg-white/90 disabled:bg-white/20 disabled:text-white/40 px-8 py-3 text-black text-sm font-medium active:scale-95 transition"
      >
        Continue
      </button>
    </div>
  );
}

// --- Close-up stage -------------------------------------------------------

function CloseUpStage({
  activeColor,
  setActiveColor,
  closeUp,
  setCloseUp,
  onDone,
}: {
  activeColor: string;
  setActiveColor: (c: string) => void;
  closeUp: CloseUpStroke[];
  setCloseUp: Dispatch<SetStateAction<CloseUpStroke[]>>;
  onDone: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<CloseUpStroke | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled || !videoRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      } catch (e) {
        console.error("camera error", e);
      }
    })();
    return () => {
      cancelled = true;
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const resize = () => {
      const c = canvasRef.current;
      if (!c) return;
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  // Draw all strokes whenever they change.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const strokes = drawingRef.current
      ? [...closeUp, drawingRef.current]
      : closeUp;
    for (const s of strokes) {
      if (s.points.length < 2) continue;
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = s.color;
      ctx.beginPath();
      for (let i = 0; i < s.points.length; i++) {
        const x = s.points[i].x * c.width;
        const y = s.points[i].y * c.height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, [closeUp]);

  const onPointerDown = (e: React.PointerEvent) => {
    drawingRef.current = {
      color: activeColor,
      points: [
        { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight },
      ],
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drawingRef.current) return;
    drawingRef.current.points.push({
      x: e.clientX / window.innerWidth,
      y: e.clientY / window.innerHeight,
    });
    // Force redraw via state bump.
    setCloseUp((prev) => [...prev]);
  };
  const onPointerUp = () => {
    if (drawingRef.current && drawingRef.current.points.length > 1) {
      const stroke = drawingRef.current;
      setCloseUp((prev) => [...prev, stroke]);
    }
    drawingRef.current = null;
  };

  return (
    <div className="relative h-full w-full">
      <video
        ref={videoRef}
        playsInline
        muted
        className="absolute inset-0 h-full w-full object-cover"
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <div className="pointer-events-none absolute top-6 inset-x-0 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-white/80 [text-shadow:0_1px_4px_rgba(0,0,0,0.7)]">
          Find a detail you like
        </p>
      </div>

      <div className="absolute bottom-10 inset-x-0 flex flex-col items-center gap-4">
        <div className="flex gap-3">
          {STUB_PALETTE.map((color) => (
            <button
              key={color}
              onClick={() => setActiveColor(color)}
              style={{ backgroundColor: color }}
              className={`h-12 w-12 rounded-full border-2 transition ${
                activeColor === color
                  ? "border-white scale-110"
                  : "border-white/30"
              }`}
              aria-label={`Color ${color}`}
            />
          ))}
        </div>
        <button
          onClick={onDone}
          disabled={closeUp.length === 0}
          className="rounded-full bg-white/90 disabled:bg-white/20 disabled:text-white/40 px-8 py-3 text-black text-sm font-medium active:scale-95 transition"
        >
          Receive your trace
        </button>
      </div>
    </div>
  );
}

// --- Reveal stage ---------------------------------------------------------

function RevealStage({
  generating,
  image,
  error,
  onRestart,
}: {
  generating: boolean;
  image: string | null;
  error: string | null;
  onRestart: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center p-6 gap-6">
      {generating && (
        <div className="flex flex-col items-center gap-4">
          <div className="h-32 w-32 rounded-full bg-gradient-to-br from-lime-200/30 to-emerald-700/30 blur-2xl animate-pulse" />
          <p className="text-sm text-white/60">Receiving your trace…</p>
        </div>
      )}

      {!generating && image && (
        <div className="flex flex-col items-center gap-6 w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image}
            alt="Your tree"
            className="max-h-[70vh] w-auto rounded-2xl shadow-2xl reveal-fade"
          />
          <button
            onClick={onRestart}
            className="rounded-full border border-white/30 px-6 py-2 text-white/80 text-xs"
          >
            Trace another tree
          </button>
        </div>
      )}

      {!generating && error && (
        <div className="flex flex-col items-center gap-4 max-w-sm text-center">
          <p className="text-sm text-red-300">{error}</p>
          <button
            onClick={onRestart}
            className="rounded-full border border-white/30 px-6 py-2 text-white/80 text-xs"
          >
            Start over
          </button>
        </div>
      )}

      <style>{`
        @keyframes revealFade {
          from { filter: blur(40px); opacity: 0; }
          to { filter: blur(0px); opacity: 1; }
        }
        .reveal-fade {
          animation: revealFade 2.5s ease-out forwards;
        }
      `}</style>
    </div>
  );
}

// --- Helpers --------------------------------------------------------------

function closeUpToSvg(strokes: CloseUpStroke[]): string {
  const paths = strokes
    .map((s) => {
      const d = s.points
        .map(
          (p, i) =>
            `${i === 0 ? "M" : "L"}${p.x.toFixed(3)},${p.y.toFixed(3)}`
        )
        .join(" ");
      return `<path d="${d}" stroke="${s.color}" stroke-width="0.02" fill="none"/>`;
    })
    .join("");
  return `<svg viewBox="0 0 1 1" xmlns="http://www.w3.org/2000/svg">${paths}</svg>`;
}
