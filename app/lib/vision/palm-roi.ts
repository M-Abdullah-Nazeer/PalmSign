
import type { Point3D } from "../types";
import type {
  PalmCaptureOptions,
  PalmCaptureResult,
  PalmROI,
} from "./types";

const DEFAULT_OPTIONS: Required<PalmCaptureOptions> = {
  marginX: 0.22,
  marginTop: 0.20,
  marginBottom: 0.28,
  outputSize: 1024,
  mirror: true,
};

export function capturePalmROI(
  video: HTMLVideoElement,
  landmarks: Point3D[],
  options: PalmCaptureOptions = {}
): PalmCaptureResult {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    throw new Error("Video is not ready for capture.");
  }

  if (video.videoWidth === 0 || video.videoHeight === 0) {
    throw new Error("Invalid video dimensions.");
  }

  if (landmarks.length < 21) {
    throw new Error("At least 21 hand landmarks are required.");
  }

  const config = { ...DEFAULT_OPTIONS, ...options };

  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;

  // Capture the source frame exactly once.
  const original = document.createElement("canvas");
  original.width = sourceWidth;
  original.height = sourceHeight;

  const originalContext = original.getContext("2d");

  if (!originalContext) {
    throw new Error("Could not create capture canvas.");
  }

  originalContext.drawImage(video, 0, 0, sourceWidth, sourceHeight);

  // Wrist and MCP landmarks define the palm region.
  const palmIndices = [0, 1, 2, 5, 9, 13, 17];
  const palmPoints = palmIndices.map((index) => landmarks[index]);

  const xs = palmPoints.map((point) => point.x * sourceWidth);
  const ys = palmPoints.map((point) => point.y * sourceHeight);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const palmWidth = maxX - minX;
  const palmHeight = maxY - minY;

  if (palmWidth < 20 || palmHeight < 20) {
    throw new Error("Palm region is too small.");
  }

  const cropX = Math.max(
    0,
    minX - palmWidth * config.marginX
  );

  const cropY = Math.max(
    0,
    minY - palmHeight * config.marginTop
  );

  const cropRight = Math.min(
    sourceWidth,
    maxX + palmWidth * config.marginX
  );

  const cropBottom = Math.min(
    sourceHeight,
    maxY + palmHeight * config.marginBottom
  );

  const cropWidth = cropRight - cropX;
  const cropHeight = cropBottom - cropY;

  if (cropWidth <= 0 || cropHeight <= 0) {
    throw new Error("Invalid palm crop dimensions.");
  }

  const scale = config.outputSize / Math.max(cropWidth, cropHeight);

  const outputWidth = Math.round(cropWidth * scale);
  const outputHeight = Math.round(cropHeight * scale);

  const roiCanvas = document.createElement("canvas");
  roiCanvas.width = outputWidth;
  roiCanvas.height = outputHeight;

  const roiContext = roiCanvas.getContext("2d");

  if (!roiContext) {
    throw new Error("Could not create palm ROI canvas.");
  }

  if (config.mirror) {
    roiContext.translate(outputWidth, 0);
    roiContext.scale(-1, 1);
  }

  roiContext.drawImage(
    original,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    0,
    0,
    outputWidth,
    outputHeight
  );

  const roi: PalmROI = {
    canvas: roiCanvas,
    x: cropX,
    y: cropY,
    width: cropWidth,
    height: cropHeight,
    sourceWidth,
    sourceHeight,
  };

  return {
    original,
    roi,
    landmarks,
  };
}
