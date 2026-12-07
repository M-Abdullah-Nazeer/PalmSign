
import type {
  PalmFeature,
  PalmFeatures,
  NormalizedPoint,
} from "./feature-extraction";

export type FeatureSelectionResult = {
  selected: PalmFeature[];
  totalPaths: number;
  selectedPaths: number;
  rejectedPaths: number;
};

type RankedFeature = {
  feature: PalmFeature;
  score: number;
  center: NormalizedPoint;
  angle: number;
};

const MAX_FEATURES = 60;
const GRID_SIZE = 5;
const MAX_PER_CELL = 8;

function getCenter(points: NormalizedPoint[]): NormalizedPoint {
  let x = 0;
  let y = 0;

  for (const point of points) {
    x += point.x;
    y += point.y;
  }

  return {
    x: x / points.length,
    y: y / points.length,
  };
}

function getAngleDifference(a: number, b: number): number {
  const difference = Math.abs(a - b) % 180;
  return Math.min(difference, 180 - difference);
}

function getCell(center: NormalizedPoint): string {
  const x = Math.min(
    GRID_SIZE - 1,
    Math.floor(center.x * GRID_SIZE)
  );

  const y = Math.min(
    GRID_SIZE - 1,
    Math.floor(center.y * GRID_SIZE)
  );

  return `${x}-${y}`;
}

function calculateScore(feature: PalmFeature): number {
  const pointCount = feature.points.length;

  // Prefer longer paths with enough supporting points.
  return feature.length * Math.sqrt(pointCount);
}

export function selectPalmFeatures(
  palmFeatures: PalmFeatures
): FeatureSelectionResult {
  const diagonal = Math.hypot(
    palmFeatures.width,
    palmFeatures.height
  );

  // Ignore extremely short paths.
  const minimumLength = Math.max(24, diagonal * 0.025);

  const ranked: RankedFeature[] = palmFeatures.segments
    .filter(feature =>
      feature.length >= minimumLength &&
      feature.points.length >= 8
    )
    .map(feature => ({
      feature,
      score: calculateScore(feature),
      center: getCenter(feature.points),
      angle: feature.angle,
    }))
    .sort((a, b) => b.score - a.score);

  const selected: PalmFeature[] = [];
  const cellCounts = new Map<string, number>();

  for (const candidate of ranked) {
    if (selected.length >= MAX_FEATURES) break;

    const cell = getCell(candidate.center);
    const count = cellCounts.get(cell) ?? 0;

    // Avoid selecting too many paths from one small region.
    if (count >= MAX_PER_CELL) continue;

    // Avoid near-duplicate paths.
    const duplicate = selected.some(existing => {
      const center = getCenter(existing.points);

      const centerDistance = Math.hypot(
        center.x - candidate.center.x,
        center.y - candidate.center.y
      );

      const angleDifference = getAngleDifference(
        existing.angle,
        candidate.angle
      );

      return centerDistance < 0.025 &&
        angleDifference < 12;
    });

    if (duplicate) continue;

    selected.push(candidate.feature);
    cellCounts.set(cell, count + 1);
  }

  const result: FeatureSelectionResult = {
    selected,
    totalPaths: palmFeatures.segments.length,
    selectedPaths: selected.length,
    rejectedPaths: palmFeatures.segments.length - selected.length,
  };

  console.log("PALM FEATURE SELECTION:", {
    ...result,
    minimumLength,
    spatialCellsUsed: cellCounts.size,
  });

  return result;
}
