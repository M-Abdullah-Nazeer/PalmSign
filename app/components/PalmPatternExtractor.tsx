'use client';

import { Download, GitBranch, ScanSearch } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Point3D } from '../lib/types';

type PalmPatternExtractorProps = {
  points: Point3D[];
  simulated: boolean;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  onExtracted?: (image: string | null) => void;
};

function distance(a: Point3D, b: Point3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function createPalmBounds(
  points: Point3D[],
  width: number,
  height: number,
): { left: number; top: number; right: number; bottom: number } | null {
  const palmPoints = PALM_LANDMARKS
    .map((index) => points[index])
    .filter((point): point is Point3D => Boolean(point));

  if (palmPoints.length < 4) {
    return null;
  }

  const xs = palmPoints.map((point) => point.x * width);
  const ys = palmPoints.map((point) => point.y * height);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const palmWidth = Math.max(1, maxX - minX);
  const palmHeight = Math.max(1, maxY - minY);

  // Extra room around the palm so the major creases are not clipped.
  const paddingX = palmWidth * 0.32;
  const paddingY = palmHeight * 0.38;

  return {
    left: clamp(Math.floor(minX - paddingX), 0, width - 1),
    top: clamp(Math.floor(minY - paddingY), 0, height - 1),
    right: clamp(Math.ceil(maxX + paddingX), 1, width),
    bottom: clamp(Math.ceil(maxY + paddingY), 1, height),
  };
}

function grayscale(
  data: Uint8ClampedArray,
  index: number,
): number {
  return (
    data[index] * 0.299 +
    data[index + 1] * 0.587 +
    data[index + 2] * 0.114
  );
}

function getLocalMean(
  gray: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number,
): number {
  let sum = 0;
  let count = 0;

  const startX = Math.max(0, x - radius);
  const endX = Math.min(width - 1, x + radius);
  const startY = Math.max(0, y - radius);
  const endY = Math.min(height - 1, y + radius);

  for (let yy = startY; yy <= endY; yy += 1) {
    for (let xx = startX; xx <= endX; xx += 1) {
      sum += gray[yy * width + xx];
      count += 1;
    }
  }

  return count > 0 ? sum / count : gray[y * width + x];
}

function createCreaseImage(
  video: HTMLVideoElement,
  points: Point3D[],
): string | null {
  if (
    video.videoWidth === 0 ||
    video.videoHeight === 0 ||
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

  sourceContext.save();
  sourceContext.translate(sourceWidth, 0);
  sourceContext.scale(-1, 1);
  sourceContext.drawImage(video, 0, 0, sourceWidth, sourceHeight);
  sourceContext.restore();

  // MediaPipe coordinates are mirrored to match the displayed selfie view.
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
  if (cropWidth < 80 || cropHeight < 80) return null;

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

  const image = cropContext.getImageData(0, 0, cropWidth, cropHeight);
  const gray = new Float32Array(cropWidth * cropHeight);

  for (let i = 0; i < gray.length; i += 1) {
    const p = i * 4;
    gray[i] =
      image.data[p] * 0.299 +
      image.data[p + 1] * 0.587 +
      image.data[p + 2] * 0.114;
  }

  // Blur first so individual skin texture and camera noise are suppressed.
  const blurred = new Float32Array(gray.length);
  for (let y = 1; y < cropHeight - 1; y += 1) {
    for (let x = 1; x < cropWidth - 1; x += 1) {
      let sum = 0;
      let weight = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const w = dx === 0 && dy === 0 ? 4 : 1;
          sum += gray[(y + dy) * cropWidth + x + dx] * w;
          weight += w;
        }
      }
      blurred[y * cropWidth + x] = sum / weight;
    }
  }

  // Palm ROI: use MCP/wrist landmarks only to prevent background detection.
  const roi = new Uint8Array(cropWidth * cropHeight);
  const roiPoints = [0, 5, 9, 13, 17].map((index) => {
    const point = mirroredPoints[index];
    return {
      x: point.x * sourceWidth - bounds.left,
      y: point.y * sourceHeight - bounds.top,
    };
  });

  const minX = Math.min(...roiPoints.map((p) => p.x));
  const maxX = Math.max(...roiPoints.map((p) => p.x));
  const minY = Math.min(...roiPoints.map((p) => p.y));
  const maxY = Math.max(...roiPoints.map((p) => p.y));
  const cx = (minX + maxX) / 2;
  const padX = (maxX - minX) * 0.38;
  const padTop = (maxY - minY) * 0.10;
  const padBottom = (maxY - minY) * 0.48;

  const polygon = [
    { x: minX - padX, y: minY - padTop },
    { x: maxX + padX, y: minY - padTop },
    { x: maxX + padX, y: maxY + padBottom },
    { x: cx, y: maxY + padBottom * 1.05 },
    { x: minX - padX, y: maxY + padBottom },
  ];

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      let inside = false;
      for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const a = polygon[i];
        const b = polygon[j];
        if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
          inside = !inside;
        }
      }
      if (inside) roi[y * cropWidth + x] = 1;
    }
  }

  // Multi-direction dark-line response. We do NOT connect arbitrary component pixels.
  const response = new Float32Array(gray.length);
  const directions = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

  for (let y = 2; y < cropHeight - 2; y += 1) {
    for (let x = 2; x < cropWidth - 2; x += 1) {
      const index = y * cropWidth + x;
      if (!roi[index]) continue;
      let best = 0;
      for (const [dx, dy] of directions) {
        const sideA = blurred[(y + dy) * cropWidth + x + dx];
        const sideB = blurred[(y - dy) * cropWidth + x - dx];
        const center = blurred[index];
        best = Math.max(best, (sideA + sideB) / 2 - center);
      }
      response[index] = Math.max(0, best);
    }
  }

  const values: number[] = [];
  for (let i = 0; i < response.length; i += 1) {
    if (roi[i] && response[i] > 0) values.push(response[i]);
  }
  values.sort((a, b) => a - b);
  if (values.length === 0) return null;

  // Keep only the strongest ~14% of line responses.
  const threshold = Math.max(3.5, values[Math.floor(values.length * 0.86)] ?? 3.5);
  const mask = new Uint8Array(response.length);

  for (let i = 0; i < response.length; i += 1) {
    if (roi[i] && response[i] >= threshold) mask[i] = 1;
  }

  // Remove isolated noise without ever joining pixels into incorrect paths.
  const cleaned = new Uint8Array(mask.length);
  for (let y = 1; y < cropHeight - 1; y += 1) {
    for (let x = 1; x < cropWidth - 1; x += 1) {
      const index = y * cropWidth + x;
      if (!mask[index]) continue;
      let neighbours = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx !== 0 || dy !== 0) neighbours += mask[(y + dy) * cropWidth + x + dx];
        }
      }
      if (neighbours >= 2) cleaned[index] = 1;
    }
  }

  const outputCanvas = document.createElement('canvas');
  const scale = Math.min(3, Math.max(1, 1400 / Math.max(cropWidth, cropHeight)));
  outputCanvas.width = Math.round(cropWidth * scale);
  outputCanvas.height = Math.round(cropHeight * scale);
  const outputContext = outputCanvas.getContext('2d');
  if (!outputContext) return null;

  const output = outputContext.createImageData(outputCanvas.width, outputCanvas.height);
  const maxResponse = Math.max(1, values[Math.floor(values.length * 0.995)] ?? 1);

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      const sourceIndex = y * cropWidth + x;
      if (!cleaned[sourceIndex]) continue;
      const alpha = Math.round(100 + Math.min(1, response[sourceIndex] / maxResponse) * 155);
      const startX = Math.floor(x * scale);
      const startY = Math.floor(y * scale);
      const endX = Math.max(startX + 1, Math.ceil((x + 1) * scale));
      const endY = Math.max(startY + 1, Math.ceil((y + 1) * scale));
      for (let yy = startY; yy < endY; yy += 1) {
        for (let xx = startX; xx < endX; xx += 1) {
          const p = (yy * outputCanvas.width + xx) * 4;
          output.data[p] = 10;
          output.data[p + 1] = 38;
          output.data[p + 2] = 35;
          output.data[p + 3] = alpha;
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

  const downloadLinkRef = useRef<HTMLAnchorElement | null>(null);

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

    if (points.length < 18) {
      setError('Keep your palm inside the alignment guide first.');
      return;
    }

    setExtracting(true);
    setError(null);

    // Keep image processing off the React render path.
    window.requestAnimationFrame(() => {
      try {
        const image = createCreaseImage(video, points);

        if (!image) {
          setError(
            'Could not extract the palm pattern. Try better lighting and reposition your hand.',
          );
          setCreaseImage(null);
          onExtracted?.(null);
          return;
        }

        setCreaseImage(image);
        onExtracted?.(image);
      } catch {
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

  useEffect(() => {
    return () => {
      /* Camera pixels are never persisted to storage. */
    };
  }, []);

  const downloadCreaseImage = () => {
    if (!creaseImage) {
      return;
    }

    const link = downloadLinkRef.current;

    if (!link) {
      return;
    }

    link.href = creaseImage;
    link.download = `palm-crease-pattern-${Date.now()}.png`;
    link.click();
  };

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
          This extracts visible crease-like structures from the current
          camera frame inside the detected palm region. The original
          camera frame is not saved.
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
