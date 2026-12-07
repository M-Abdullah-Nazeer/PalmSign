'use client';
import '@/app/design-tokens.css';
import '@/app/palm-pattern.css';

import { capturePalmROI } from "@/app/lib/vision/palm-roi";
import { preprocessPalm } from "@/app/lib/vision/preprocess";
import { extractPalmFeatures } from "@/app/lib/vision/feature-extraction";
import { generateFeatureSignatureSvg } from "@/app/lib/vision/feature-signature";
import { selectPalmFeatures } from "@/app/lib/vision/feature-selection";

import {
  extractCreaseLines as extractPalmCreaseStructures,
} from "@/app/lib/vision/crease-extraction";
import {
  AlertCircle,
  Check,
  Download,
  ScanSearch,
  LoaderCircle,
} from 'lucide-react';

import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type RefObject,
} from 'react';
import type { Point3D } from '../lib/types';

type PalmPatternExtractorProps = {
  points: Point3D[];
  simulated: boolean;
  videoRef?: RefObject<HTMLVideoElement | null>;
  onExtracted?: (image: string | null) => void;
    onExtractionReady?: (handler: () => void) => void;
  onExtractionStatus?: (status: {
    extracting: boolean;
    busy: boolean;
    stage: string;
    buttonLabel: string;
  }) => void;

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
  onExtractionReady,
  onExtractionStatus,
}: PalmPatternExtractorProps) {
  const [palmImage, setPalmImage] = useState<string | null>(null);
  const [enhanced, setEnhanced] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = points.length;
  const [stage, setStage] = useState<ProcessingStage>('idle');
  const [signatureSvg, setSignatureSvg] = useState<string | null>(null);
  const [selectedPathCount, setSelectedPathCount] = useState(0);
  const [extractionImages, setExtractionImages] = useState<{
    cleaned: string;
    skeleton: string;
  } | null>(null);

  const [processingImages, setProcessingImages] =
    useState<{
      grayscale: string;
      enhanced: string;
      denoised: string;
      threshold: string;
    } | null>(null);

  const waitForPaint = () =>
    new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });


  const extractPalm = useCallback(async () => {
    const video = videoRef?.current;
    setExtractionImages(null);
    if (!video) {
      setError("Camera element is not available.");
      return;
    }

    if (simulated) {
      setError("Please start the real camera before capturing.");
      return;
    }

    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      setError("Camera is not ready. Please try again.");
      return;
    }

    if (points.length < 21) {
      setError("Hand not detected. Keep your palm visible.");
      return;
    }

    try {
      setError("");
      setProcessingImages(null);
      setStage("capturing");

      // Capture and crop the palm.
      const result = capturePalmROI(video, points, {
        mirror: true,
        outputSize: 1024,
      });

      const originalImage = result.original.toDataURL("image/png");
      const croppedImage = result.roi.canvas.toDataURL("image/png");

      // Update previews immediately, before OpenCV processing.
      setPalmImage(originalImage);
      onExtracted?.(croppedImage);

      setStage("enhancing");

      // Process the already captured image.
      const processed = await preprocessPalm(result.roi.canvas);


      setProcessingImages({
        grayscale: processed.grayscale.toDataURL("image/png"),
        enhanced: processed.enhanced.toDataURL("image/png"),
        denoised: processed.denoised.toDataURL("image/png"),
        threshold: processed.threshold.toDataURL("image/png"),
      });


      const extracted = await extractPalmCreaseStructures(processed.threshold);

      // Extract geometric features from the skeleton.
      const features = extractPalmFeatures(extracted.skeleton);
      const selection = selectPalmFeatures(features);

      setSelectedPathCount(selection.selected.length);

      const signatureSvg = generateFeatureSignatureSvg(
        selection.selected,
        {
          color: "#172554",
          strokeWidth: 4,
          scale: 1,
          rotation: 0,
          transparent: true,
        }
      );

      setSignatureSvg(signatureSvg);



      console.log("GENERATED SIGNATURE SVG:", signatureSvg);

      console.log("SELECTED PALM PATHS:", selection.selected);

      console.log("PALM PATH FEATURES:", {
        endpoints: features.endpoints.length,
        junctionClusters: features.junctions.length,
        tracedPaths: features.segments.length,
        samplePaths: features.segments.slice(0, 3),
      });



      console.log("EXTRACTED CANVASES:", {
        cleaned: extracted.cleaned.width,
        skeleton: extracted.skeleton.width,
      });


      setExtractionImages({
        cleaned: extracted.cleaned.toDataURL("image/png"),
        skeleton: extracted.skeleton.toDataURL("image/png"),
      });

      const cleanedURL = extracted.cleaned.toDataURL("image/png");
      const skeletonURL = extracted.skeleton.toDataURL("image/png");

      console.log("CLEANED URL LENGTH:", cleanedURL.length);
      console.log("SKELETON URL LENGTH:", skeletonURL.length);

      setExtractionImages({
        cleaned: cleanedURL,
        skeleton: skeletonURL,
      });

      console.log(
        "Retained components:",
        extracted.retainedComponents
      );


      setStage("complete");
    } catch (error) {
      console.error("Palm extraction error:", error);

      setError(
        error instanceof Error
          ? error.message
          : "Palm capture failed."
      );

      setStage("error");
    }
  }, [
    videoRef,
    simulated,
    points,
    onExtracted,
  ]);
  
useEffect(() => {
  onExtractionReady?.(extractPalm);
}, [onExtractionReady, extractPalm]);


  const downloadPalm = useCallback(() => {
    if (!palmImage) return;
    const link = document.createElement('a');
    link.href = palmImage;
    link.download = `palm-sign-palm-image-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, [palmImage]);

  // ---- Presentation-only derivations (no change to capture logic) ----
  // `extracting` is never set to true by the capture flow, so loading visuals
  // are derived from `stage` instead.
  const busy = extracting || stage === 'capturing' || stage === 'cropping' || stage === 'enhancing' || stage === 'extracting';
  const statusKind = simulated ? 'demo' : count ? 'ready' : 'idle';
  const buttonLabel = busy
    ? 'Capturing palm image…'
    : stage === 'complete'
      ? 'Capture again'
      : stage === 'error'
        ? 'Try again'
        : 'Capture palm image';

  // Optional haptic confirmation on supported devices.
  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (stage === 'complete') navigator.vibrate(18);
    if (stage === 'error') navigator.vibrate([30, 40, 30]);
  }, [stage]);


useEffect(() => {
  onExtractionStatus?.({
    extracting,
    busy,
    stage,
    buttonLabel,
  });
}, [
  extracting,
  busy,
  stage,
  buttonLabel,
  onExtractionStatus,
]);

  return (
    <section aria-labelledby="palm-pattern-heading" className="pp grid w-full items-start gap-6 lg:grid-cols-2">

      <div>
      <header className="pp-head">
        <span aria-hidden="true" className="pp-head__icon">
          <ScanSearch size={20} />
        </span>
        <div className="pp-head__text">
          <h2 id="palm-pattern-heading" className="pp-title">Palm image capture</h2>
          <p className="pp-status">
            <span aria-hidden="true" className={`pp-dot ${statusKind === 'ready' ? 'pp-dot--ready' : statusKind === 'demo' ? 'pp-dot--demo' : ''}`} />
            {simulated ? 'Demo mode — simulated palm pattern' : count ? `${count} hand landmarks detected` : 'Waiting for hand detection'}
          </p>
        </div>
      </header>

      <p className="pp-note p-4 my-4">
        Captures the actual camera pixels in the estimated palm region. Optional grayscale contrast enhancement can make visible creases easier to inspect. This is not biometric palmprint recognition.
      </p>

      <div className="pp-panel" aria-live="polite">
        <p className="pp-panel__title">Palm processing pipeline</p>

        <ol className="pp-steps">
          {PROCESSING_STEPS.map((step, index) => {
            const currentIndex = PROCESSING_STEPS.findIndex(
              (item) => item.id === stage,
            );

            const completed =
              stage === 'complete' ||
              (currentIndex >= 0 && index < currentIndex);

            const active =
              step.id === stage && busy;


            return (
              <li
                key={step.id}
                className={`pp-step ${completed ? 'pp-step--done' : ''} ${active ? 'pp-step--active' : ''}`}
              >
                <span className="pp-step__mark" aria-hidden="true">
                  {completed ? (
                    <Check size={13} strokeWidth={3} />
                  ) : active ? (
                    <LoaderCircle size={14} className="pp-spin" />
                  ) : (
                    index + 1
                  )}
                </span>

                <span>{step.label}</span>

                {active && <span className="pp-step__tag">In progress</span>}
              </li>
            );
          })}
        </ol>

        {stage === 'error' && (
          <p className="pp-panel__error">
            Processing stopped. Resolve the issue above and try again.
          </p>
        )}
      </div>

      <label className="pp-switch">
        <input type="checkbox" checked={enhanced} onChange={(event) => setEnhanced(event.target.checked)} disabled={extracting} />
        <span className="pp-switch__track" aria-hidden="true" />
        Enhance contrast and save as grayscale
      </label>

         {palmImage && (
            <div className="pp-group pb-5">
              <h3 className="pp-group__title">Captured region</h3>
              <div className="pp-fig__frame">
                <img src={palmImage} alt="Captured palm region from the camera" className="pp-fig__img" />
              </div>
              <p className="pp-meta">Palm region image • PNG</p>
              <button type="button" onClick={downloadPalm} className="pp-btn pp-btn--secondary">
                <Download size={18} className="pp-btn__icon" aria-hidden="true" />
                Download palm image PNG
              </button>
            </div>
          )}

      {error && (
        <p key={error} role="alert" className="pp-alert pt-5">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
</div>

<div>
      {(palmImage || processingImages || extractionImages || signatureSvg || busy) && (
        <div className="pp-results">
       

          {(processingImages || busy) && (
            <div className="pp-group">
              <h3 className="pp-group__title">Processing stages</h3>
              <div className="pp-grid">
                {processingImages
                  ? Object.entries(processingImages).map(([name, image]) => (
                      <figure key={name} className="pp-fig">
                        <figcaption className="pp-fig__cap">{name}</figcaption>
                        <div className="pp-fig__frame">
                          <img src={image} alt={`${name} palm processing`} className="pp-fig__img" />
                        </div>
                      </figure>
                    ))
                  : ['grayscale', 'enhanced', 'denoised', 'threshold'].map((name) => (
                      <figure key={name} className="pp-fig" aria-hidden="true">
                        <figcaption className="pp-fig__cap">{name}</figcaption>
                        <div className="pp-skel" />
                      </figure>
                    ))}
              </div>
            </div>
          )}

          {extractionImages && (
            <div className="pp-group">
              <h3 className="pp-group__title">Crease extraction</h3>
              <div className="pp-grid">
                <figure className="pp-fig">
                  <figcaption className="pp-fig__cap">Cleaned structures (CPS)</figcaption>
                  <div className="pp-fig__frame">
                    <img
                      src={extractionImages.cleaned}
                      alt="Cleaned palm structures"
                      className="pp-fig__img pp-fig__img--cleaned"
                    />
                  </div>
                </figure>
                <figure className="pp-fig">
                  <figcaption className="pp-fig__cap">Crease skeleton (PCSkeleton)</figcaption>
                  <div className="pp-fig__frame">
                    <img
                      src={extractionImages.skeleton}
                      alt="Palm crease skeleton"
                      className="pp-fig__img"
                    />
                  </div>
                </figure>
              </div>
            </div>
          )}

          {signatureSvg && (
            <div className="pp-group">
              <h3 className="pp-group__title">Generated palm signature</h3>
              <div className="pp-signature">
                <img
                  src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(signatureSvg)}`}
                  alt="Generated palm signature"
                />
              </div>
              <p className="pp-caption">
                Generated from {selectedPathCount} selected palm paths.
              </p>
            </div>
          )}
        </div>
      )}
      </div>
    </section>
  );
}