'use client';

import {
  CheckCircle2,
  Download,
  ScanSearch,
  LoaderCircle,
} from 'lucide-react';

import {
  useCallback,
  useState,
  type RefObject,
} from 'react';
import type { Point3D } from '../lib/types';

type PalmPatternExtractorProps = {
  points: Point3D[];
  simulated: boolean;
  videoRef?: RefObject<HTMLVideoElement | null>;
  onExtracted?: (image: string | null) => void;
};

type Bounds = { left: number; top: number; right: number; bottom: number };

type ProcessingStage =
  | 'idle'
  | 'capturing'
  | 'cropping'
  | 'enhancing'
  | 'extracting'
  | 'complete'
  | 'error';

const PROCESSING_STEPS: {
  id: ProcessingStage;
  label: string;
}[] = [
  { id: 'capturing', label: 'Capturing camera image' },
  { id: 'cropping', label: 'Isolating palm region' },
  { id: 'enhancing', label: 'Enhancing image contrast' },
  { id: 'extracting', label: 'Preparing crease pattern' },
  { id: 'complete', label: 'Palm pattern ready' },
];

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

/**
 * Crops the real camera pixels around the palm. MediaPipe landmarks are used
 * only to locate the palm; they are never rendered as palm lines.
 *
 * This is palm-region capture/enhancement, not biometric palmprint recognition.
 */
function capturePalmImage(
  video: HTMLVideoElement,
  points: Point3D[],
  enhance: boolean,
): string | null {
  if (
    video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
    video.videoWidth < 160 ||
    video.videoHeight < 160 ||
    points.length < 18
  ) return null;

  const width = video.videoWidth;
  const height = video.videoHeight;

  // Match a mirrored selfie preview, where normalized landmark X is mirrored.
  const mirrored = document.createElement('canvas');
  mirrored.width = width;
  mirrored.height = height;
  const mirroredContext = mirrored.getContext('2d', { willReadFrequently: true });
  if (!mirroredContext) return null;
  mirroredContext.translate(width, 0);
  mirroredContext.scale(-1, 1);
  mirroredContext.drawImage(video, 0, 0, width, height);

  // Wrist, thumb base, and metacarpophalangeal joints outline the palm.
  // Avoid fingertip landmarks so extended fingers do not dominate the crop.
  const palmIndices = [0, 1, 2, 5, 9, 13, 17];
  const palmPoints = palmIndices
    .map((index) => points[index])
    .filter((point): point is Point3D => Boolean(point))
    .map((point) => ({ x: (1 - point.x) * width, y: point.y * height }));
  if (palmPoints.length < 6) return null;

  const minX = Math.min(...palmPoints.map((p) => p.x));
  const maxX = Math.max(...palmPoints.map((p) => p.x));
  const minY = Math.min(...palmPoints.map((p) => p.y));
  const maxY = Math.max(...palmPoints.map((p) => p.y));
  const palmWidth = maxX - minX;
  const palmHeight = maxY - minY;
  if (palmWidth < 45 || palmHeight < 45) return null;

  // Include a little margin around the palm while limiting nearby background.
  const left = clamp(Math.floor(minX - palmWidth * 0.18), 0, width - 1);
  const right = clamp(Math.ceil(maxX + palmWidth * 0.18), left + 1, width);
  const top = clamp(Math.floor(minY - palmHeight * 0.18), 0, height - 1);
  const bottom = clamp(Math.ceil(maxY + palmHeight * 0.24), top + 1, height);
  const bounds: Bounds = { left, right, top, bottom };
  const cropWidth = bounds.right - bounds.left;
  const cropHeight = bounds.bottom - bounds.top;

  // Export at up to 2x the source crop size; upscaling does not add detail.
  const scale = Math.min(2, 1800 / Math.max(cropWidth, cropHeight));
  const output = document.createElement('canvas');
  output.width = Math.max(1, Math.round(cropWidth * scale));
  output.height = Math.max(1, Math.round(cropHeight * scale));
  const ctx = output.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    mirrored,
    bounds.left, bounds.top, cropWidth, cropHeight,
    0, 0, output.width, output.height,
  );

  if (enhance) {
    const frame = ctx.getImageData(0, 0, output.width, output.height);
    const data = frame.data;
    // Convert to grayscale and apply a gentle contrast stretch. This can make
    // visible creases easier to inspect, but cannot recover unseen details.
    let low = 255;
    let high = 0;
    const gray = new Uint8ClampedArray(output.width * output.height);
    for (let i = 0; i < gray.length; i++) {
      const p = i * 4;
      const value = Math.round(data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114);
      gray[i] = value;
      if (value < low) low = value;
      if (value > high) high = value;
    }
    const range = Math.max(1, high - low);
    for (let i = 0; i < gray.length; i++) {
      const p = i * 4;
      const value = clamp(Math.round(((gray[i] - low) / range) * 255), 0, 255);
      data[p] = value;
      data[p + 1] = value;
      data[p + 2] = value;
      data[p + 3] = 255;
    }
    ctx.putImageData(frame, 0, 0);
  }

  return output.toDataURL('image/png');
}


async function extractCreaseLines(
  source: string,
): Promise<string> {
  const image = new Image();

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () =>
      reject(new Error('Could not load enhanced palm image.'));
    image.src = source;
  });

  const width = image.naturalWidth;
  const height = image.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', {
    willReadFrequently: true,
  });

  if (!ctx) {
    throw new Error('Canvas is not available.');
  }

  // Create a grayscale copy of the palm image.
  ctx.drawImage(image, 0, 0);
  const original = ctx.getImageData(0, 0, width, height);

  const grayCanvas = document.createElement('canvas');
  grayCanvas.width = width;
  grayCanvas.height = height;

  const grayCtx = grayCanvas.getContext('2d', {
    willReadFrequently: true,
  });

  if (!grayCtx) {
    throw new Error('Could not initialize grayscale processing.');
  }

  const grayFrame = grayCtx.createImageData(width, height);
  const pixels = original.data;
  const grayPixels = grayFrame.data;

  for (let i = 0; i < pixels.length; i += 4) {
    const gray = Math.round(
      pixels[i] * 0.299 +
      pixels[i + 1] * 0.587 +
      pixels[i + 2] * 0.114,
    );

    grayPixels[i] = gray;
    grayPixels[i + 1] = gray;
    grayPixels[i + 2] = gray;
    grayPixels[i + 3] = 255;
  }

  grayCtx.putImageData(grayFrame, 0, 0);

  // Estimate the local skin brightness using a blurred copy.
  const backgroundCanvas = document.createElement('canvas');
  backgroundCanvas.width = width;
  backgroundCanvas.height = height;

  const backgroundCtx = backgroundCanvas.getContext('2d', {
    willReadFrequently: true,
  });

  if (!backgroundCtx) {
    throw new Error('Could not initialize crease enhancement.');
  }

  backgroundCtx.filter = 'blur(7px)';
  backgroundCtx.drawImage(grayCanvas, 0, 0);
  backgroundCtx.filter = 'none';

  const background = backgroundCtx.getImageData(
    0, 0, width, height,
  ).data;

  const output = ctx.createImageData(width, height);
  const result = output.data;

  // Adjust these values if the output is too noisy or too faint.
  const threshold = 7;
  const strength = 4;

  for (let i = 0; i < pixels.length; i += 4) {
    const localBrightness = background[i];
    const localGray = grayPixels[i];

    // Dark structures that differ from their local surroundings
    // become visible. This is an enhancement filter, not
    // anatomical crease recognition.
    const darkness = localBrightness - localGray;
    const intensity = Math.max(
      0,
      Math.min(255, (darkness - threshold) * strength),
    );

    result[i] = 15;
    result[i + 1] = 23;
    result[i + 2] = 42;
    result[i + 3] = intensity;
  }

  ctx.putImageData(output, 0, 0);

  return canvas.toDataURL('image/png');
}

export function PalmPatternExtractor({
  points,
  simulated,
  videoRef,
  onExtracted,
}: PalmPatternExtractorProps) {
  const [palmImage, setPalmImage] = useState<string | null>(null);
  const [enhanced, setEnhanced] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = points.length;
  const [stage, setStage] = useState<ProcessingStage>('idle');

 
const waitForPaint = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });

const extractPalm = useCallback(async () => {
  if (simulated) {
    setStage('error');
    setError(
      'Demo mode uses simulated landmarks. Enable the camera to process a real palm image.',
    );
    return;
  }

  const video = videoRef?.current;

  if (
    !video ||
    video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
  ) {
    setStage('error');
    setError('The camera image is not ready yet.');
    return;
  }

  if (count < 18) {
    setStage('error');
    setError(
      'Place your open palm inside the camera guide and wait for detection.',
    );
    return;
  }

  setExtracting(true);
  setError(null);
  setStage('capturing');

  try {
    await waitForPaint();

    // Stage 1: Capture and crop the actual camera pixels.
    const croppedImage = capturePalmImage(
      video,
      points,
      false,
    );

    if (!croppedImage) {
      throw new Error(
        'Could not capture the palm. Improve lighting and reposition your hand.',
      );
    }

    setPalmImage(croppedImage);
    await waitForPaint();

    // Stage 2: Enhance grayscale contrast.
    setStage('enhancing');
    await waitForPaint();

    const enhancedImage = enhanced
      ? capturePalmImage(video, points, true)
      : croppedImage;

    if (!enhancedImage) {
      throw new Error('Could not enhance the palm image.');
    }

    setPalmImage(enhancedImage);
    await waitForPaint();

    // Stage 3: Extract dark lines relative to the local background.
    setStage('extracting');
    await waitForPaint();

    const creaseImage = await extractCreaseLines(enhancedImage);

    setPalmImage(creaseImage);
    onExtracted?.(creaseImage);
    setStage('complete');
  } catch (err) {
    console.error('Palm processing failed:', err);

    setStage('error');
    setError(
      err instanceof Error
        ? err.message
        : 'Palm processing failed. Please try again.',
    );
  } finally {
    setExtracting(false);
  }
}, [
  count,
  enhanced,
  onExtracted,
  points,
  simulated,
  videoRef,
]);

  const downloadPalm = useCallback(() => {
    if (!palmImage) return;
    const link = document.createElement('a');
    link.href = palmImage;
    link.download = `palm-sign-palm-image-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, [palmImage]);

  return (
    <section aria-labelledby="palm-pattern-heading" className="rounded-2xl border border-emerald-950/10 bg-white px-4 py-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-teal-700">
          <ScanSearch size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="palm-pattern-heading" className="text-sm font-semibold text-emerald-950">Palm image capture</h2>
          <p className="mt-1 text-xs text-emerald-950/55">
            {simulated ? 'Demo Mode — Simulated Palm Pattern' : count ? `${count} hand landmarks detected` : 'Waiting for hand detection'}
          </p>
        </div>
      </div>

      <p className="mt-4 rounded-xl bg-emerald-50/70 p-3 text-xs leading-5 text-emerald-950/70">
        Captures the actual camera pixels in the estimated palm region. Optional grayscale contrast enhancement can make visible creases easier to inspect. This is not biometric palmprint recognition.
      </p>

      
<div
  className="mt-4 rounded-xl border border-emerald-950/10 p-3"
  aria-live="polite"
>
  <p className="mb-3 text-xs font-semibold text-emerald-950">
    Palm processing pipeline
  </p>

  <div className="space-y-3">
    {PROCESSING_STEPS.map((step, index) => {
      const currentIndex = PROCESSING_STEPS.findIndex(
        (item) => item.id === stage,
      );

      const completed =
        stage === 'complete' ||
        (currentIndex >= 0 && index < currentIndex);

      const active =
        step.id === stage && extracting;

      return (
        <div key={step.id} className="flex items-center gap-2.5">
          {completed ? (
            <CheckCircle2
              size={17}
              className="shrink-0 text-emerald-700"
              aria-hidden="true"
            />
          ) : active ? (
            <LoaderCircle
              size={17}
              className="shrink-0 animate-spin text-emerald-700"
              aria-hidden="true"
            />
          ) : (
            <span className="grid size-[17px] shrink-0 place-items-center rounded-full border border-emerald-950/20 text-[10px] text-emerald-950/50">
              {index + 1}
            </span>
          )}

          <span
            className={`text-xs ${
              active || completed
                ? 'font-medium text-emerald-950'
                : 'text-emerald-950/45'
            }`}
          >
            {step.label}
          </span>

          {active && (
            <span className="ml-auto text-[10px] text-emerald-700">
              In progress
            </span>
          )}
        </div>
      );
    })}
  </div>

  {stage === 'error' && (
    <p className="mt-3 text-xs text-red-700">
      Processing stopped. Resolve the issue above and try again.
    </p>
  )}
</div>

      <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-emerald-950">
        <input type="checkbox" checked={enhanced} onChange={(event) => setEnhanced(event.target.checked)} disabled={extracting} className="accent-emerald-900" />
        Enhance contrast and save as grayscale
      </label>

      <button
        type="button"
        onClick={extractPalm}
        disabled={simulated || extracting || count < 18 || !videoRef?.current}
        aria-label="Capture palm image"
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-950 px-4 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ScanSearch size={17} aria-hidden="true" />
        {extracting ? 'Capturing palm image…' : 'Capture palm image'}
      </button>

      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs leading-5 text-red-800">{error}</p>}

      {palmImage && (
        <div className="mt-4">
          <div className="overflow-hidden rounded-2xl border border-emerald-950/10 bg-slate-100 p-3">
            <img src={palmImage} alt="Captured palm region from the camera" className="mx-auto max-h-80 w-full object-contain" />
          </div>
          <p className="mt-2 text-center text-[11px] text-emerald-950/50">Palm region image • PNG</p>
          <button type="button" onClick={downloadPalm} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-950/10 bg-white px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50">
            <Download size={17} aria-hidden="true" />
            Download palm image PNG
          </button>
        </div>
      )}
    </section>
  );
}
