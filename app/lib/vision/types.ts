
import type { Point3D } from "../types";

export type PalmROI = {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
};

export type PalmCaptureOptions = {
  marginX?: number;
  marginTop?: number;
  marginBottom?: number;
  outputSize?: number;
  mirror?: boolean;
};

export type PalmCaptureResult = {
  original: HTMLCanvasElement;
  roi: PalmROI;
  landmarks: Point3D[];
};
