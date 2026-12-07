
import { loadOpenCV } from "./opencv";

export type CreaseExtractionResult = {
  cleaned: HTMLCanvasElement;
  skeleton: HTMLCanvasElement;
  retainedComponents: number;
};

function matToCanvas(cv: any, mat: any): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = mat.cols;
  canvas.height = mat.rows;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Could not create canvas context.");
  }

  const imageData = context.createImageData(mat.cols, mat.rows);
  const source = mat.data;
  const target = imageData.data;

  for (let i = 0; i < source.length; i++) {
    const offset = i * 4;
    const value = source[i];

    target[offset] = value;
    target[offset + 1] = value;
    target[offset + 2] = value;
    target[offset + 3] = 255;
  }

  context.putImageData(imageData, 0, 0);

  return canvas;
}

export async function extractCreaseLines(
  thresholdCanvas: HTMLCanvasElement
): Promise<CreaseExtractionResult> {
  const cv = await loadOpenCV();

  let source: any;
  let gray: any;
  let binary: any;
  let labels: any;
  let stats: any;
  let centroids: any;
  let cleaned: any;
  let skeleton: any;
  let eroded: any;
  let opened: any;
  let difference: any;
  let element: any;

  try {
    console.log("Starting crease component filtering...");

    // 1. Read the threshold image.
    source = cv.imread(thresholdCanvas);
    gray = new cv.Mat();

    cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);

    // 2. Ensure a binary image.
    binary = new cv.Mat();

    cv.threshold(
      gray,
      binary,
      127,
      255,
      cv.THRESH_BINARY
    );

    const originalPixels = cv.countNonZero(binary);

    if (originalPixels === 0) {
      throw new Error("No foreground structures detected.");
    }

    console.log("Original foreground pixels:", originalPixels);

    // 3. Find connected components.
    labels = new cv.Mat();
    stats = new cv.Mat();
    centroids = new cv.Mat();

    const componentCount = cv.connectedComponentsWithStats(
      binary,
      labels,
      stats,
      centroids,
      8,
      cv.CV_32S
    );

    // 4. Decide which components to preserve.
    const keepComponent = new Uint8Array(componentCount);
    let retainedComponents = 0;

    for (let i = 1; i < componentCount; i++) {
      const area = stats.intAt(i, cv.CC_STAT_AREA);
      const width = stats.intAt(i, cv.CC_STAT_WIDTH);
      const height = stats.intAt(i, cv.CC_STAT_HEIGHT);

      const longestSide = Math.max(width, height);
      const shortestSide = Math.max(1, Math.min(width, height));
      const aspectRatio = longestSide / shortestSide;

      // Keep larger structures or sufficiently long,
      // elongated structures that may represent creases.
      const keep =
        (area >= 80) ||
        (
          area >= 18 &&
          longestSide >= 12 &&
          aspectRatio >= 1.4
        );

      if (keep) {
        keepComponent[i] = 1;
        retainedComponents++;
      }
    }

    console.log("Component filtering:", {
      detected: componentCount - 1,
      retained: retainedComponents,
      removed: componentCount - 1 - retainedComponents,
    });

    // 5. Rebuild the filtered binary image.
    cleaned = cv.Mat.zeros(
      binary.rows,
      binary.cols,
      cv.CV_8UC1
    );

    const labelData = labels.data32S;
    const outputData = cleaned.data;

    for (let i = 0; i < labelData.length; i++) {
      const componentId = labelData[i];

      if (keepComponent[componentId]) {
        outputData[i] = 255;
      }
    }

    console.log("Filtered foreground pixels:", cv.countNonZero(cleaned));

    // 6. Skeletonize the filtered structures.
    element = cv.getStructuringElement(
      cv.MORPH_CROSS,
      new cv.Size(3, 3)
    );

    skeleton = cv.Mat.zeros(
      cleaned.rows,
      cleaned.cols,
      cv.CV_8UC1
    );

    eroded = cleaned.clone();
    opened = new cv.Mat();
    difference = new cv.Mat();

    let iterations = 0;
    const maxIterations = 150;

    while (
      cv.countNonZero(eroded) > 0 &&
      iterations < maxIterations
    ) {
      cv.morphologyEx(
        eroded,
        opened,
        cv.MORPH_OPEN,
        element
      );

      cv.subtract(eroded, opened, difference);

      cv.bitwise_or(
        skeleton,
        difference,
        skeleton
      );

      cv.erode(eroded, eroded, element);

      iterations++;
    }

    console.log("Skeletonization completed:", {
      iterations,
      skeletonPixels: cv.countNonZero(skeleton),
    });

    // 7. Convert outputs into browser canvases.
    const cleanedCanvas = matToCanvas(cv, cleaned);
    const skeletonCanvas = matToCanvas(cv, skeleton);

    return {
      cleaned: cleanedCanvas,
      skeleton: skeletonCanvas,
      retainedComponents,
    };

  } catch (error) {
    console.error("Crease extraction failed:", error);
    throw error;

  } finally {
    source?.delete();
    gray?.delete();
    binary?.delete();
    labels?.delete();
    stats?.delete();
    centroids?.delete();
    cleaned?.delete();
    skeleton?.delete();
    eroded?.delete();
    opened?.delete();
    difference?.delete();
    element?.delete();
  }
}
