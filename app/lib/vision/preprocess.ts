
import { loadOpenCV } from "./opencv";

export type PalmPreprocessingResult = {
  grayscale: HTMLCanvasElement;
  enhanced: HTMLCanvasElement;
  denoised: HTMLCanvasElement;
  threshold: HTMLCanvasElement;
};

function createOutputCanvas(cv: any, mat: any): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  cv.imshow(canvas, mat);
  return canvas;
}

export async function preprocessPalm(
  input: HTMLCanvasElement
): Promise<PalmPreprocessingResult> {
  console.log("1. Starting OpenCV preprocessing");

  const cv = await loadOpenCV();

  console.log("2. OpenCV loaded:", !!cv.Mat);

  let source: any;
  let gray: any;
  let enhanced: any;
  let denoised: any;
  let creaseResponse: any;
  let threshold: any;
  let kernel: any;

  try {
    // 1. Read palm image.
    source = cv.imread(input);

    console.log(
      "3. Palm image loaded:",
      source.cols,
      source.rows
    );

    // 2. Convert to grayscale.
    gray = new cv.Mat();
    cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);

    console.log("4. Grayscale completed");

    // 3. Improve global contrast.
    enhanced = new cv.Mat();
    cv.equalizeHist(gray, enhanced);

    console.log("5. Contrast enhancement completed");

    // 4. Reduce noise while preserving edges.
    denoised = new cv.Mat();

    cv.bilateralFilter(
      enhanced,
      denoised,
      7,
      50,
      50,
      cv.BORDER_DEFAULT
    );

    console.log("6. Denoising completed");

    // 5. Highlight darker structures using black-hat.
    kernel = cv.getStructuringElement(
      cv.MORPH_ELLIPSE,
      new cv.Size(17, 17)
    );

    creaseResponse = new cv.Mat();

    cv.morphologyEx(
      denoised,
      creaseResponse,
      cv.MORPH_BLACKHAT,
      kernel
    );

    console.log("7. Dark crease enhancement completed");

    // 6. Convert enhanced crease responses into binary lines.
    threshold = new cv.Mat();

    cv.threshold(
      creaseResponse,
      threshold,
      0,
      255,
      cv.THRESH_BINARY | cv.THRESH_OTSU
    );

    console.log("8. Thresholding completed:", {
      foregroundPixels: cv.countNonZero(threshold),
      imageWidth: threshold.cols,
      imageHeight: threshold.rows,
    });

    return {
      grayscale: createOutputCanvas(cv, gray),
      enhanced: createOutputCanvas(cv, enhanced),
      denoised: createOutputCanvas(cv, denoised),
      threshold: createOutputCanvas(cv, threshold),
    };

  } catch (error) {
    console.error("OpenCV preprocessing failed:", error);
    throw error;

  } finally {
    source?.delete();
    gray?.delete();
    enhanced?.delete();
    denoised?.delete();
    creaseResponse?.delete();
    threshold?.delete();
    kernel?.delete();
  }
}
