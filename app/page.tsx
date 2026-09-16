'use client';

import { useEffect, useMemo, useState } from 'react';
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

  // NEW: actual extracted crease image passed into SignatureGenerator.
  const [creaseImage, setCreaseImage] = useState<string | null>(null);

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
        <section className="relative overflow-hidden border-b border-emerald-950/5">
          <div className="decorative pointer-events-none absolute -right-40 -top-48 size-[34rem] rounded-full bg-emerald-100/60 blur-3xl" />
          <div className="mx-auto max-w-7xl px-4 pb-14 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pb-20">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-950/8 bg-white px-3 py-1.5 text-xs font-semibold text-teal shadow-sm">
                <Fingerprint size={14} /> Camera → pattern → signature
              </div>
              <h1 className="mt-6 text-4xl font-semibold tracking-[-.04em] text-emerald-950 sm:text-6xl">
                A signature inspired by the geometry of your palm.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-emerald-950/60 sm:text-lg">
                Palm Sign turns live hand landmarks into a refined, personal digital graphic — without saving raw camera video, frames, or palm photographs.
              </p>
              <div className="mt-7 flex flex-wrap gap-3 text-xs font-medium text-emerald-950/55">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-teal" /> On-device landmark processing
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <WandSparkles size={14} className="text-teal" /> Four visual styles
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
          <div className="grid gap-6 lg:grid-cols-[1.18fr_.82fr]">
            <div>
              <PalmCamera
                status={status}
                landmarks={landmarks}
                simulated={simulated}
                onStart={handleStart}
                onStop={handleStop}
                onDemo={handleDemo}
                error={error}
              />

              <PalmDetector
                onStatus={setStatus}
                onLandmarks={(p) => {
                  setLandmarks(p);
                  setSimulated(false);
                }}
                onError={(m) => {
                  setError(m);
                  handleDemo();
                }}
              />

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <PalmPatternExtractor
                  points={landmarks}
                  simulated={simulated}
                  onExtracted={setCreaseImage}
                />

                <SignatureGenerator
                  simulated={simulated}
                  creaseImage={creaseImage}
                  onGenerated={() => {
                    // Generation is intentionally handled by SignatureGenerator.
                    // Keep this callback available for the existing component API.
                  }}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-emerald-950/50">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 ring-1 ring-emerald-950/8">
                  <span
                    className={`size-1.5 rounded-full ${
                      detected ? 'bg-emerald-500' : 'bg-emerald-950/20'
                    }`}
                  />
                  {detected ? '21 hand landmarks detected' : 'Waiting for a detected hand'}
                </span>
                <span>Tip: keep your hand steady for a cleaner result.</span>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-[2rem] border border-emerald-950/10 bg-white p-5 shadow-soft sm:p-6">
                <div className="mb-5">
                  <p className="text-xs font-semibold uppercase tracking-[.18em] text-teal">Customize</p>
                  <h2 className="mt-1 text-xl font-semibold">Make it yours</h2>
                </div>

                <SignatureCustomizer options={options} setOptions={setOptions} />

                <button
                  onClick={handleSave}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-950 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900"
                >
                  <CheckCircle2 size={17} /> Save to history
                </button>
              </div>

              <Disclaimer />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-emerald-950/45">
            <ArrowDown size={14} /> Generated result
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.35fr_.65fr]">
            <SignaturePreview
              svg={svg}
              simulated={simulated}
              transparent={options.transparent}
            />
            <SignatureDownload svg={svg} />
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <PrivacyCard />
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
          <SignatureHistory items={history} onDelete={handleDelete} />
        </section>
      </main>

      <Footer />
    </div>
  );
}
