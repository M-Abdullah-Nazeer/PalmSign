'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, CheckCircle2, Fingerprint, ShieldCheck, WandSparkles } from 'lucide-react';
import { Header } from './components/Header';
import { AccessibilityControls } from './components/AccessibilityControls';
import { PalmCamera } from './components/PalmCamera';
import { PalmDetector } from './components/PalmDetector';
import { SignatureCustomizer } from './components/SignatureCustomizer';
import { SignaturePreview } from './components/SignaturePreview';
import { SignatureDownload } from './components/SignatureDownload';
import { SignatureHistory } from './components/SignatureHistory';
import { PrivacyCard } from './components/PrivacyCard';
import { Disclaimer } from './components/Disclaimer';
import { Footer } from './components/Footer';
import { PalmPatternExtractor } from './components/PalmPatternExtractor';
import { SignatureGenerator } from './components/SignatureGenerator';
import { createDemoPoints, generateSignatureSvg } from './lib/signature';
import { loadHistory, saveHistory } from './lib/storage';
import type { DetectionStatus, Point3D, SignatureGraphic, SignatureOptions } from './lib/types';

const demo = createDemoPoints();
const defaults: SignatureOptions = {
  style: 'flow',
  color: '#10241f',
  strokeWidth: 3,
  scale: 1,
  rotation: -4,
  transparent: true,
};

export default function Home() {
  const [status, setStatus] = useState<DetectionStatus>('idle');
  const [landmarks, setLandmarks] = useState<Point3D[]>(demo);
  const [simulated, setSimulated] = useState(true);
  const [error, setError] = useState('');
  const [options, setOptions] = useState<SignatureOptions>(defaults);
  const [history, setHistory] = useState<SignatureGraphic[]>([]);
  const [accessOpen, setAccessOpen] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [simplified, setSimplified] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // NEW: actual extracted crease image passed into SignatureGenerator.
  const [creaseImage, setCreaseImage] = useState<string | null>(null);
  const [palmImage, setPalmImage] = useState<string | null>(null);

const [extractPalm, setExtractPalm] = useState<() => void>(() => {});
const section2Ref = useRef<HTMLElement>(null);
const [extractionStatus, setExtractionStatus] = useState({
  extracting: false,
  busy: false,
  stage: "idle",
  buttonLabel: "Capture palm image",
});

  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText);
    document.documentElement.classList.toggle('high-contrast', highContrast);
    document.documentElement.classList.toggle('simplified', simplified);
  }, [largeText, highContrast, simplified]);

  useEffect(() => {
    if (reducedMotion) {
      document.documentElement.style.setProperty('scroll-behavior', 'auto');
    } else {
      document.documentElement.style.removeProperty('scroll-behavior');
    }
  }, [reducedMotion]);



  
  const svg = useMemo(
    () => generateSignatureSvg(landmarks.length ? landmarks : demo, options),
    [landmarks, options],
  );

  const detected = !simulated && landmarks.length >= 21;

  const set = (
    key: 'largeText' | 'highContrast' | 'reducedMotion' | 'simplified',
    value: boolean,
  ) =>
    ({
      largeText: setLargeText,
      highContrast: setHighContrast,
      reducedMotion: setReducedMotion,
      simplified: setSimplified,
    }[key])(value);

  const handleStart = () => {
    setSimulated(false);
    setCreaseImage(null);
    setError('');
    setStatus('detecting');
  };

  const handleStop = () => {
    setStatus('idle');
    setLandmarks(demo);
    setSimulated(true);
    setCreaseImage(null);
  };

  const handleDemo = () => {
    setSimulated(true);
    setStatus('demo');
    setLandmarks(demo);
    setCreaseImage(null);
    setError('');
  };

  const handleSave = () => {
    const item: SignatureGraphic = {
      id: Math.random().toString(36).slice(2, 10),
      createdAt: new Date().toISOString(),
      ...options,
      simulated,
      svg,
    };

    const next = [item, ...history].slice(0, 12);
    setHistory(next);
    saveHistory(next);
  };

  const handleDelete = (id: string) => {
    const next = history.filter((x) => x.id !== id);
    setHistory(next);
    saveHistory(next);
  };

  return (
    <div id="top" className="min-h-screen bg-[#f6faf8]">
      <Header onAccessibility={() => setAccessOpen(true)} />

      <AccessibilityControls
        open={accessOpen}
        onClose={() => setAccessOpen(false)}
        largeText={largeText}
        highContrast={highContrast}
        reducedMotion={reducedMotion}
        simplified={simplified}
        set={set}
      />

<main>
        {/* ───────── Hero ───────── */}
       
{/* ───────── Hero ───────── */}
<section className="relative overflow-hidden border-b border-emerald-950/5">
  <div className="decorative pointer-events-none absolute -right-40 -top-48 size-[34rem] rounded-full bg-emerald-100/60 blur-3xl" />

  <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.18fr_.82fr] lg:gap-14 lg:px-8 lg:pb-20">
    <div className="max-w-3xl">
      <div className="inline-flex items-center gap-2 rounded-full border border-emerald-950/8 bg-white px-3 py-1.5 text-xs font-semibold text-teal shadow-sm">
        <Fingerprint size={14} /> Camera → pattern → signature
      </div>

      <h1 className="mt-6 text-4xl font-semibold tracking-[-.04em] text-emerald-950 sm:text-5xl lg:text-6xl">
        A signature inspired by the geometry of your palm.
      </h1>

      <p className="mt-5 max-w-2xl text-base leading-7 text-emerald-950/60 sm:text-lg">
        Palm Sign turns live hand landmarks into a refined, personal digital graphic — without saving raw camera video, frames, or palm photographs.
      </p>

      <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-xs font-medium text-emerald-950/55">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck size={14} className="text-teal" /> On-device landmark processing
        </span>
        <span className="inline-flex items-center gap-1.5">
          <WandSparkles size={14} className="text-teal" /> Four visual styles
        </span>
      </div>
    </div>

    <div className="w-full min-w-0">
      <PalmCamera
        videoRef={videoRef}
        status={status}
        landmarks={landmarks}
        simulated={simulated}
        onStart={handleStart}
        onStop={handleStop}
        onDemo={handleDemo}
        onPalmCaptured={(image) => setPalmImage(image)}
         onCaptureComplete={() => {
    section2Ref.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }}
        onExtractPalm={extractPalm}
        extracting={extractionStatus.extracting}
        busy={extractionStatus.busy}
        count={landmarks.length}
        stage={extractionStatus.stage}
        buttonLabel={extractionStatus.buttonLabel}
      />

      <PalmDetector
        videoRef={videoRef}
        onStatus={setStatus}
        onLandmarks={(points) => {
          setLandmarks(points);
          setSimulated(false);
        }}
        onError={(message) => {
          setError(message);
          setStatus("error");
        }}
      />

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-emerald-950/50 pt-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 ring-1 ring-emerald-950/8">
          <span
            className={`size-1.5 rounded-full ${
              detected ? "bg-emerald-500" : "bg-emerald-950/20"
            }`}
          />
          {detected ? "21 hand landmarks detected" : "Waiting for a hand"}
        </span>
        <span>Tip: keep your hand steady for a cleaner result.</span>
      </div>
    </div>
  </div>
</section>


        {/* ───────── Capture + generate ─────────
            Was: a 2-col grid holding one child (empty right column) with a
            nested grid that also swallowed the status pill. Now: one
            container, two equal cards, status row spanning both. */}
        <section    ref={section2Ref}
  id="capture-section" className="scroll-mt-6 mx-auto w-full max-w-7xl px-4 py-0 sm:px-6 lg:px-8 lg:py-0">
          <div className="grid w-full items-start gap-6 lg:grid-cols-1">
            <div className="min-w-0">
             
<PalmPatternExtractor
  points={landmarks}
  simulated={simulated}
  videoRef={videoRef}
  onExtracted={setCreaseImage}
  onExtractionReady={setExtractPalm}
  onExtractionStatus={setExtractionStatus}
/>

            </div>

            <div className="min-w-0">
              <SignatureGenerator
                simulated={simulated}
                creaseImage={creaseImage}
                onGenerated={() => {
                  // Existing callback
                }}
              />
            </div>
          </div>


        </section>

        {/* ───────── Generated result ───────── */}
        {/* <section className="mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-emerald-950/45">
            <ArrowDown size={14} /> Generated result
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[1.35fr_.65fr]">
            <div className="min-w-0">
              <SignaturePreview
                svg={svg}
                simulated={simulated}
                transparent={options.transparent}
              />
            </div>
            <div className="min-w-0">
              <SignatureDownload svg={svg} />
            </div>
          </div>
        </section> */}

        {/* ───────── Privacy ───────── */}
        {/* <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <PrivacyCard />
        </section> */}

        {/* ───────── History ───────── */}
        {/* <section className="mx-auto w-full max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
          <SignatureHistory items={history} onDelete={handleDelete} />
        </section> */}
      </main>

      <Footer />
    </div>
  );
}
