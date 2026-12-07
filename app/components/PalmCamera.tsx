
'use client';


import {
  Camera,
  CameraOff,
  CircleHelp,
  LoaderCircle,
  ScanLine,
  ShieldCheck,
  Check,
  ScanSearch,
} from 'lucide-react';

import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { DetectionStatus, Point3D } from '../lib/types';

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  status: DetectionStatus;
  landmarks: Point3D[];
  simulated: boolean;
  onStart: () => void;
  onStop: () => void;
  onDemo: () => void;
  onPalmCaptured: (image: string) => void;
  onCaptureComplete?: () => void;
  error?: string;
  onExtractPalm: () => void;
  extracting: boolean;
  busy: boolean;
  count: number;
  stage: string;
  buttonLabel: string;
};

const EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [9, 13],
  [13, 14], [14, 15], [13, 17],
  [17, 18], [18, 19], [0, 17],
  [12, 13], [12, 16], [16, 17],
];

export function PalmCamera({
  videoRef,
  status,
  landmarks,
  simulated,
  onStart,
  onStop,
  onDemo,
  onPalmCaptured,
  onCaptureComplete,
  error,
  onExtractPalm,
  extracting,
  busy,
  count,
  stage,
  buttonLabel,
}: Props) {
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number | null>(null);
  const capturedRef = useRef(false);

  // Keep callbacks current without restarting the capture effect.
  const callbacksRef = useRef({
    onPalmCaptured,
    onStop,
    onCaptureComplete,
  });

  callbacksRef.current = {
    onPalmCaptured,
    onStop,
    onCaptureComplete,
  };

  // Capture once when a palm is detected, then stop the camera.
  useEffect(() => {
    if (status !== 'detected' || capturedRef.current) return;

    const captureTimer = window.setTimeout(() => {
      if (capturedRef.current) return;

      const video = videoRef.current;

      if (
        !video ||
        video.readyState < 2 ||
        !video.videoWidth ||
        !video.videoHeight
      ) {
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const image = canvas.toDataURL('image/png');

      // Mark captured before calling parent callbacks.
      capturedRef.current = true;

      callbacksRef.current.onPalmCaptured(image);

      // Stop all active camera tracks.
      const stream = video.srcObject as MediaStream | null;

      stream?.getTracks().forEach((track) => track.stop());

      streamRef.current?.getTracks().forEach((track) => track.stop());

      streamRef.current = null;
      video.srcObject = null;

      callbacksRef.current.onStop();

      // Ask page.tsx to scroll to Section 2.
     requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    callbacksRef.current.onCaptureComplete?.();
  });
});

    }, 1500);

    return () => window.clearTimeout(captureTimer);
  }, [status, videoRef]);


  // Clean up camera and animation when component unmounts.
  useEffect(() => {
    return () => {
      if (animRef.current !== null) {
        cancelAnimationFrame(animRef.current);
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  // Draw palm landmarks and guide overlay.
  useEffect(() => {
    let animationId: number;

    const draw = () => {
      const canvas = overlayRef.current;
      const video = videoRef.current;

      if (canvas && video) {
        const width = video.clientWidth || 640;
        const height = video.clientHeight || 480;

        const dpr = window.devicePixelRatio || 1;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;

        const ctx = canvas.getContext('2d');

        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, width, height);

          // Palm positioning guide.
          ctx.strokeStyle = 'rgba(180, 255, 225, .62)';
          ctx.lineWidth = 1.5;

          const boxW = width * 0.72;
          const boxH = height * 0.72;
          const x = (width - boxW) / 2;
          const y = (height - boxH) / 2;

          ctx.setLineDash([7, 8]);
          ctx.strokeRect(x, y, boxW, boxH);
          ctx.setLineDash([]);

          // Draw hand landmarks.
          if (landmarks.length) {
            ctx.strokeStyle = simulated
              ? 'rgba(255,255,255,.62)'
              : '#8ef1cf';

            ctx.lineWidth = 2;

            EDGES.forEach(([a, b]) => {
              const p = landmarks[a];
              const q = landmarks[b];

              if (!p || !q) return;

              ctx.beginPath();
              ctx.moveTo(p.x * width, p.y * height);
              ctx.lineTo(q.x * width, q.y * height);
              ctx.stroke();
            });

            landmarks.forEach((p, i) => {
              ctx.fillStyle = i === 0 ? '#fff' : '#9af3d4';

              ctx.beginPath();
              ctx.arc(
                p.x * width,
                p.y * height,
                i === 0 ? 4 : 2.7,
                0,
                Math.PI * 2
              );
              ctx.fill();
            });
          }
        }
      }

      animationId = requestAnimationFrame(draw);
      animRef.current = animationId;
    };

    animationId = requestAnimationFrame(draw);
    animRef.current = animationId;

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [landmarks, simulated, videoRef]);

  // Start camera.
  const start = async () => {
    capturedRef.current = false;

    try {
      const media = navigator.mediaDevices;

      if (!media?.getUserMedia) {
        throw new Error('Camera access is not supported by this browser.');
      }

      const stream = await media.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;

      const video = videoRef.current;

      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        return;
      }

      video.srcObject = stream;
      await video.play();

      onStart();
    } catch (e) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      onDemo();
    }
  };

  // Manually stop camera.
  const stop = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    const video = videoRef.current;

    if (video) {
      video.srcObject = null;
    }

    onStop();
  };

  const label = simulated
    ? 'Demo Mode — Simulated Palm Pattern'
    : status === 'detected'
      ? 'Palm aligned'
      : status === 'detecting'
        ? 'Looking for hand…'
        : status === 'initializing'
          ? 'Loading hand model…'
          : 'Camera ready';

  return (
    <div className="overflow-hidden rounded-[2rem] border border-emerald-950/10 bg-emerald-950 shadow-2xl shadow-emerald-950/10">
      <div className="relative aspect-[4/3] overflow-hidden bg-[#10241f]">
        <video
          ref={videoRef}
          muted
          playsInline
          data-palm-video
          className={`absolute inset-0 h-full w-full object-cover ${
            simulated ? 'opacity-20' : 'opacity-85'
          }`}
          aria-label="Live camera feed for palm detection"
        />

        <canvas
          ref={overlayRef}
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        />

        <div className="absolute left-4 right-4 top-4 flex items-start justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-black/35 px-3 py-2 text-xs font-medium text-white backdrop-blur">
            {status === 'initializing' ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <span
                className={`size-2 rounded-full ${
                  simulated ? 'bg-amber-300' : 'bg-emerald-300'
                }`}
              />
            )}
            {label}
          </span>

          <span className="rounded-full bg-black/35 px-3 py-2 text-xs text-white/80 backdrop-blur">
            On-device landmarks
          </span>
        </div>

        <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
          <div className="max-w-xs text-xs leading-5 text-white/70">
            <ShieldCheck size={14} className="mb-1 mr-1 inline" />
            No camera frames are stored by Palm Sign.
          </div>

          <CircleHelp
            size={18}
            className="text-white/65"
            aria-hidden="true"
          />
        </div>

        {status !== 'ready' &&
          status !== 'detecting' &&
          status !== 'detected' &&
          !simulated && (
            <div className="absolute inset-0 grid place-items-center p-8 text-center">
              <div className="max-w-xs">
                <ScanLine size={36} className="mx-auto text-emerald-200" />
                <p className="mt-3 font-semibold text-white">
                  Place your open palm inside the guide
                </p>
                <p className="mt-1 text-sm leading-6 text-white/60">
                  Keep your palm facing the camera with fingers comfortably separated.
                </p>
              </div>
            </div>
          )}

        {simulated && (
          <div className="absolute inset-0 grid place-items-center p-8 text-center">
            <div className="max-w-sm rounded-3xl border border-white/15 bg-black/30 p-6 backdrop-blur">
              <p className="text-xs font-semibold uppercase tracking-[.18em] text-amber-200">
                Demo Mode
              </p>
              <p className="mt-2 text-lg font-semibold text-white">
                Simulated Palm Pattern
              </p>
              <p className="mt-2 text-sm leading-6 text-white/65">
                Camera or model initialization was unavailable. The preview uses synthetic landmark geometry and is clearly marked as simulated.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between  border-t border-white/10 p-4">
        <button
          type="button"
          onClick={start}
          disabled={
            status === 'initializing' ||
            status === 'detecting' ||
            status === 'detected'
          }
          className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-950 disabled:opacity-50"
        >
          <Camera size={17} />
          Start camera
        </button>

        <button
          type="button"
          onClick={stop}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/5"
        >
          <CameraOff size={17} />
          Stop
        </button>

        <button
          type="button"
          onClick={onExtractPalm}
          disabled={
            simulated ||
            extracting ||
            busy ||
            count < 18 ||
            !videoRef.current
          }
          aria-busy={busy}
          className={`pp-btn ${
            stage === 'complete' ? 'pp-btn--success' : ''
          }`}
          key={stage === 'complete' ? 'done' : 'idle'}
        >
          {busy ? (
            <LoaderCircle
              size={18}
              className="pp-btn__icon pp-spin"
              aria-hidden="true"
            />
          ) : stage === 'complete' ? (
            <Check
              size={18}
              className="pp-btn__icon"
              aria-hidden="true"
            />
          ) : (
            <ScanSearch
              size={18}
              className="pp-btn__icon"
              aria-hidden="true"
            />
          )}

          {buttonLabel}
        </button>

        {error && (
          <p className="basis-full text-xs text-amber-200">{error}</p>
        )}
      </div>
    </div>
  );
}
