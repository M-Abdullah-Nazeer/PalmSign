'use client';

import { Download, GitBranch, ScanSearch } from 'lucide-react';
import {
  useCallback,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { Point3D } from '../lib/types';

const PALM_LANDMARKS: readonly number[] = [0, 5, 9, 13, 17];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

type PalmPatternExtractorProps = {
  points: Point3D[];
  simulated: boolean;
  videoRef?: RefObject<HTMLVideoElement | null>;
  onExtracted?: (image: string | null) => void;
};

type Bounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type XY = {
  x: number;
  y: number;
};

function createPalmBounds(
  points: Point3D[],
  width: number,
  height: number,
): Bounds | null {
  const palmPoints = PALM_LANDMARKS
    .map((index: number) => points[index])
    .filter((point): point is Point3D => Boolean(point));

  if (palmPoints.length < 4) return null;

  const xs = palmPoints.map((point) => point.x * width);
  const ys = palmPoints.map((point) => point.y * height);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const palmWidth = Math.max(1, maxX - minX);
  const palmHeight = Math.max(1, maxY - minY);

  // Keep the crop focused on the palm. Too much background makes
  // edge/texture detection look like "creases".
  const paddingX = palmWidth * 0.28;
  const paddingY = palmHeight * 0.32;

  return {
    left: clamp(Math.floor(minX - paddingX), 0, width - 1),
    top: clamp(Math.floor(minY - paddingY), 0, height - 1),
    right: clamp(Math.ceil(maxX + paddingX), 1, width),
    bottom: clamp(Math.ceil(maxY + paddingY), 1, height),
  };
}

function sample(
  gray: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  const xx = clamp(Math.round(x), 0, width - 1);
  const yy = clamp(Math.round(y), 0, height - 1);
  return gray[yy * width + xx];
}

function createCreaseImage(
  video: HTMLVideoElement,
  points: Point3D[],
): string | null {
  if (
    video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
    video.videoWidth < 160 ||
    video.videoHeight < 160 ||
    points.length < 18
  ) {
    return null;
  }

  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;

  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = sourceWidth;
  sourceCanvas.height = sourceHeight;

  const sourceContext = sourceCanvas.getContext('2d', {
    willReadFrequently: true,
  });

  if (!sourceContext) return null;

  /*
   * The detector is displayed as a selfie/mirrored view. Mirror the frame
   * and the landmarks into the same coordinate system before cropping.
   */
  sourceContext.save();
  sourceContext.translate(sourceWidth, 0);
  sourceContext.scale(-1, 1);
  sourceContext.drawImage(video, 0, 0, sourceWidth, sourceHeight);
  sourceContext.restore();

  const mirroredPoints = points.map((point) => ({
    ...point,
    x: 1 - point.x,
  }));

  const bounds = createPalmBounds(
    mirroredPoints,
    sourceWidth,
    sourceHeight,
  );

  if (!bounds) return null;

  const cropWidth = bounds.right - bounds.left;
  const cropHeight = bounds.bottom - bounds.top;

  if (cropWidth < 100 || cropHeight < 100) return null;

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cropWidth;
  cropCanvas.height = cropHeight;

  const cropContext = cropCanvas.getContext('2d', {
    willReadFrequently: true,
  });

  if (!cropContext) return null;

  cropContext.drawImage(
    sourceCanvas,
    bounds.left,
    bounds.top,
    cropWidth,
    cropHeight,
    0,
    0,
    cropWidth,
    cropHeight,
  );

  const image = cropContext.getImageData(
    0,
    0,
    cropWidth,
    cropHeight,
  );

  const gray = new Float32Array(cropWidth * cropHeight);

  for (let i = 0; i < gray.length; i += 1) {
    const p = i * 4;

    /*
     * Slight green-channel emphasis is useful for typical indoor camera
     * images because it preserves subtle skin crease contrast without
     * turning the whole palm into a dark silhouette.
     */
    gray[i] =
      image.data[p] * 0.28 +
      image.data[p + 1] * 0.50 +
      image.data[p + 2] * 0.22;
  }

  /*
   * Small Gaussian-like blur. This suppresses pores and JPEG/camera noise
   * while keeping the larger crease structures.
   */
  const blurred = new Float32Array(gray.length);

  for (let y = 1; y < cropHeight - 1; y += 1) {
    for (let x = 1; x < cropWidth - 1; x += 1) {
      let sum = 0;

      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const weight = dx === 0 && dy === 0 ? 4 : 1;
          sum +=
            gray[(y + dy) * cropWidth + (x + dx)] * weight;
        }
      }

      blurred[y * cropWidth + x] = sum / 12;
    }
  }

  /*
   * IMPORTANT:
   * The landmarks are used only to define where the palm is.
   * They are never drawn as the signature.
   *
   * The previous implementation also mixed crop coordinates with source
   * coordinates. Here the ROI is built directly in crop coordinates from
   * normalized landmarks and the source dimensions.
   */
  const roi = new Uint8Array(cropWidth * cropHeight);

  const roiPoints = PALM_LANDMARKS
    .map((index: number) => mirroredPoints[index])
    .filter((point): point is Point3D => Boolean(point))
    .map((point) => ({
      x: point.x * sourceWidth - bounds.left,
      y: point.y * sourceHeight - bounds.top,
    }));

  const minX = Math.min(...roiPoints.map((p) => p.x));
  const maxX = Math.max(...roiPoints.map((p) => p.x));
  const minY = Math.min(...roiPoints.map((p) => p.y));
  const maxY = Math.max(...roiPoints.map((p) => p.y));

  const cx = (minX + maxX) / 2;
  const padX = (maxX - minX) * 0.46;
  const padTop = (maxY - minY) * 0.10;
  const padBottom = (maxY - minY) * 0.46;

  const polygon: XY[] = [
    { x: minX - padX, y: minY - padTop },
    { x: maxX + padX, y: minY - padTop },
    { x: maxX + padX, y: maxY + padBottom },
    { x: cx, y: maxY + padBottom * 1.04 },
    { x: minX - padX, y: maxY + padBottom },
  ];

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      let inside = false;

      for (
        let i = 0, j = polygon.length - 1;
        i < polygon.length;
        j = i, i += 1
      ) {
        const a = polygon[i];
        const b = polygon[j];

        if (
          (a.y > y) !== (b.y > y) &&
          x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
        ) {
          inside = !inside;
        }
      }

      if (inside) roi[y * cropWidth + x] = 1;
    }
  }

  /*
   * Crease detector:
   *
   * A crease is treated as a dark elongated valley. For each possible line
   * direction, compare the centre pixel with pixels on BOTH SIDES,
   * perpendicular to that line.
   *
   * This fixes the main weakness of the old detector, which compared pixels
   * along the line direction and therefore responded strongly to blobs,
   * texture and broad illumination changes.
   */
  const response = new Float32Array(gray.length);
  const directions = [
    [1, 0],
    [0, 1],
    [0.7071, 0.7071],
    [0.7071, -0.7071],
  ] as const;

  for (let y = 3; y < cropHeight - 3; y += 1) {
    for (let x = 3; x < cropWidth - 3; x += 1) {
      const index = y * cropWidth + x;

      if (!roi[index]) continue;

      const centre = blurred[index];
      let best = 0;

      for (const [dx, dy] of directions) {
        /*
         * Perpendicular vector to the candidate crease direction.
         */
        const px = -dy;
        const py = dx;

        const sideNearA = sample(
          blurred,
          cropWidth,
          cropHeight,
          x + px * 1.5,
          y + py * 1.5,
        );
        const sideNearB = sample(
          blurred,
          cropWidth,
          cropHeight,
          x - px * 1.5,
          y - py * 1.5,
        );

        const sideFarA = sample(
          blurred,
          cropWidth,
          cropHeight,
          x + px * 3,
          y + py * 3,
        );
        const sideFarB = sample(
          blurred,
          cropWidth,
          cropHeight,
          x - px * 3,
          y - py * 3,
        );

        const sides =
          (sideNearA + sideNearB + sideFarA + sideFarB) / 4;

        /*
         * Local darkness plus a mild local-contrast term. Broad dark areas
         * are suppressed because their sides are also dark.
         */
        const contrast = Math.max(0, sides - centre);
        const localAverage =
          (sample(blurred, cropWidth, cropHeight, x - 5, y) +
            sample(blurred, cropWidth, cropHeight, x + 5, y) +
            sample(blurred, cropWidth, cropHeight, x, y - 5) +
            sample(blurred, cropWidth, cropHeight, x, y + 5)) /
          4;

        const localContrast = Math.max(
          0,
          (localAverage - centre) * 0.55,
        );

        best = Math.max(best, contrast + localContrast);
      }

      response[index] = best;
    }
  }

  /*
   * Non-maximum suppression keeps the centre of a detected crease instead
   * of filling the entire dark band.
   */
  const thinned = new Uint8Array(response.length);

  for (let y = 3; y < cropHeight - 3; y += 1) {
    for (let x = 3; x < cropWidth - 3; x += 1) {
      const index = y * cropWidth + x;
      const value = response[index];

      if (!roi[index] || value <= 0) continue;

      let strongerNeighbour = false;

      for (let dy = -1; dy <= 1 && !strongerNeighbour; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;

          if (response[(y + dy) * cropWidth + x + dx] > value) {
            strongerNeighbour = true;
            break;
          }
        }
      }

      if (!strongerNeighbour) thinned[index] = 1;
    }
  }

  const values: number[] = [];

  for (let i = 0; i < response.length; i += 1) {
    if (roi[i] && thinned[i] && response[i] > 0) {
      values.push(response[i]);
    }
  }

  if (values.length < 20) return null;

  values.sort((a, b) => a - b);

  /*
   * Keep a relatively small fraction of the strongest responses.
   * This is intentionally stricter than the old 86th-percentile threshold,
   * which could turn a large portion of the palm into one dark region.
   */
  const percentileIndex = Math.floor(values.length * 0.91);
  const threshold = Math.max(
    4.0,
    values[Math.min(values.length - 1, percentileIndex)] ?? 4.0,
  );

  const mask = new Uint8Array(response.length);

  for (let i = 0; i < response.length; i += 1) {
    if (roi[i] && thinned[i] && response[i] >= threshold) {
      mask[i] = 1;
    }
  }

  /*
   * Remove isolated detections. A real crease should continue for several
   * neighbouring pixels; this also removes small pores/specular noise.
   */
  const cleaned = new Uint8Array(mask.length);

  for (let y = 1; y < cropHeight - 1; y += 1) {
    for (let x = 1; x < cropWidth - 1; x += 1) {
      const index = y * cropWidth + x;

      if (!mask[index]) continue;

      let neighbours = 0;

      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;

          if (mask[(y + dy) * cropWidth + x + dx]) {
            neighbours += 1;
          }
        }
      }

      if (neighbours >= 1) cleaned[index] = 1;
    }
  }

  let detectedPixels = 0;

  for (let i = 0; i < cleaned.length; i += 1) {
    detectedPixels += cleaned[i];
  }

  /*
   * If almost the entire ROI is detected, extraction has failed rather than
   * found a meaningful crease structure. Returning null lets the UI ask for
   * better lighting instead of presenting a blob as a signature.
   */
  const roiPixels = roi.reduce(
    (sum, value) => sum + value,
    0,
  );

  if (
    roiPixels === 0 ||
    detectedPixels < 18 ||
    detectedPixels > roiPixels * 0.075
  ) {
    return null;
  }

  const outputCanvas = document.createElement('canvas');
  const scale = Math.min(
    3,
    Math.max(1, 1400 / Math.max(cropWidth, cropHeight)),
  );

  outputCanvas.width = Math.round(cropWidth * scale);
  outputCanvas.height = Math.round(cropHeight * scale);

  const outputContext = outputCanvas.getContext('2d');

  if (!outputContext) return null;

  /*
   * Draw a transparent background. The exported image contains only the
   * extracted crease-like lines.
   */
  const output = outputContext.createImageData(
    outputCanvas.width,
    outputCanvas.height,
  );

  const maxResponse =
    values[Math.floor(values.length * 0.995)] ??
    threshold;

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      const sourceIndex = y * cropWidth + x;

      if (!cleaned[sourceIndex]) continue;

      const normalized = clamp(
        (response[sourceIndex] - threshold) /
          Math.max(1, maxResponse - threshold),
        0,
        1,
      );

      const alpha = Math.round(150 + normalized * 105);

      const startX = Math.floor(x * scale);
      const startY = Math.floor(y * scale);
      const endX = Math.max(
        startX + 1,
        Math.ceil((x + 1) * scale),
      );
      const endY = Math.max(
        startY + 1,
        Math.ceil((y + 1) * scale),
      );

      for (let yy = startY; yy < endY; yy += 1) {
        for (let xx = startX; xx < endX; xx += 1) {
          const p =
            (yy * outputCanvas.width + xx) * 4;

          output.data[p] = 10;
          output.data[p + 1] = 38;
          output.data[p + 2] = 35;
          output.data[p + 3] = Math.max(
            output.data[p + 3],
            alpha,
          );
        }
      }
    }
  }

  outputContext.putImageData(output, 0, 0);

  return outputCanvas.toDataURL('image/png');
}

export function PalmPatternExtractor({
  points,
  simulated,
  videoRef,
  onExtracted,
}: PalmPatternExtractorProps) {
  const [creaseImage, setCreaseImage] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const downloadLinkRef =
    useRef<HTMLAnchorElement | null>(null);

  const count = points.length;

  const extractPalmCreases = useCallback(() => {
    if (simulated) {
      setError(
        'Simulated mode does not contain a real camera image, so a real crease pattern cannot be extracted.',
      );
      return;
    }

    const video = videoRef?.current;

    if (!video) {
      setError('Camera video is not available yet.');
      return;
    }

    if (
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      video.videoWidth <= 0 ||
      video.videoHeight <= 0
    ) {
      setError(
        'Camera is still starting. Please wait for the live image.',
      );
      return;
    }

    if (points.length < 18) {
      setError(
        'Keep your palm inside the alignment guide first.',
      );
      return;
    }

    setExtracting(true);
    setError(null);

    /*
     * Capture the current frame, not a delayed React-rendered image.
     */
    window.requestAnimationFrame(() => {
      try {
        const image = createCreaseImage(video, points);

        if (!image) {
          setError(
            'No clean crease structure was found. Try brighter, even lighting, keep your palm flat, and move slightly closer.',
          );
          setCreaseImage(null);
          onExtracted?.(null);
          return;
        }

        setCreaseImage(image);
        onExtracted?.(image);
      } catch (captureError) {
        console.warn(
          'Palm crease extraction failed:',
          captureError,
        );

        setError(
          'Palm crease extraction failed. Please try again.',
        );
        setCreaseImage(null);
        onExtracted?.(null);
      } finally {
        setExtracting(false);
      }
    });
  }, [onExtracted, points, simulated, videoRef]);

  const downloadCreaseImage = useCallback(() => {
    if (!creaseImage) return;

    const link = downloadLinkRef.current;

    if (!link) return;

    link.href = creaseImage;
    link.download = `palm-crease-pattern-${Date.now()}.png`;
    link.click();
  }, [creaseImage]);

  return (
    <section
      aria-labelledby="palm-pattern-heading"
      className="rounded-2xl border border-emerald-950/8 bg-white px-4 py-4"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-teal-700"
        >
          <ScanSearch size={17} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2
              id="palm-pattern-heading"
              className="text-sm font-semibold text-emerald-950"
            >
              Palm crease extraction
            </h2>

            <GitBranch
              size={16}
              aria-hidden="true"
              className="ml-auto text-emerald-950/30"
            />
          </div>

          <p className="mt-1 text-xs text-emerald-950/50">
            {simulated
              ? 'Demo Mode — Simulated Palm Pattern'
              : count
                ? `${count} detected hand landmarks • camera image used only during extraction`
                : 'Waiting for landmarks'}
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-emerald-50/70 p-3">
        <p className="text-xs leading-5 text-emerald-950/65">
          This extracts visible crease-like structures from the
          current camera frame inside the detected palm region.
          Hand landmarks define the region only; they are not drawn
          as the signature. The original camera frame is not saved.
        </p>
      </div>

      <button
        type="button"
        onClick={extractPalmCreases}
        disabled={
          simulated ||
          extracting ||
          count < 18 ||
          !videoRef?.current
        }
        aria-label="Extract palm crease pattern"
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-950 px-4 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ScanSearch size={17} aria-hidden="true" />

        {extracting
          ? 'Extracting crease pattern…'
          : 'Extract palm crease pattern'}
      </button>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs leading-5 text-red-800"
        >
          {error}
        </p>
      )}

      {creaseImage && (
        <div className="mt-4">
          <div className="overflow-hidden rounded-2xl border border-emerald-950/10 bg-slate-100 p-3">
            <img
              src={creaseImage}
              alt="Extracted palm crease pattern"
              className="mx-auto max-h-72 w-full object-contain"
            />
          </div>

          <p className="mt-2 text-center text-[11px] text-emerald-950/45">
            Extracted crease structure • transparent PNG
          </p>

          <button
            type="button"
            onClick={downloadCreaseImage}
            aria-label="Download extracted palm crease pattern as PNG"
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-950/10 bg-white px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
          >
            <Download size={17} aria-hidden="true" />
            Download crease pattern PNG
          </button>

          <a
            ref={downloadLinkRef}
            className="hidden"
            aria-hidden="true"
          />
        </div>
      )}
    </section>
  );
}
