
import type { PalmFeature } from "./feature-extraction";

export type FeatureSignatureOptions = {
  color?: string;
  strokeWidth?: number;
  scale?: number;
  rotation?: number;
  transparent?: boolean;
};

const SVG_SIZE = 1000;

function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return "";

  const coordinates = points.map(point => ({
    x: point.x * SVG_SIZE,
    y: point.y * SVG_SIZE,
  }));

  let path = `M ${coordinates[0].x.toFixed(2)} ${coordinates[0].y.toFixed(2)}`;

  for (let i = 1; i < coordinates.length - 1; i++) {
    const current = coordinates[i];
    const next = coordinates[i + 1];

    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;

    path += ` Q ${current.x.toFixed(2)} ${current.y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }

  const last = coordinates[coordinates.length - 1];

  path += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;

  return path;
}

export function generateFeatureSignatureSvg(
  features: PalmFeature[],
  options: FeatureSignatureOptions = {}
): string {
  const {
    color = "#172554",
    strokeWidth = 4,
    scale = 1,
    rotation = 0,
    transparent = true,
  } = options;

  if (!features.length) {
    throw new Error("No palm features available for signature generation.");
  }

  const paths = features
    .filter(feature => feature.points.length >= 2)
    .map(feature => smoothPath(feature.points))
    .filter(Boolean);

  if (!paths.length) {
    throw new Error("No valid paths available for signature generation.");
  }

  const background = transparent
    ? ""
    : `<rect width="${SVG_SIZE}" height="${SVG_SIZE}" fill="#ffffff"/>`;

  const pathElements = paths
    .map(path => `
      <path
        d="${path}"
        fill="none"
        stroke="${color}"
        stroke-width="${strokeWidth}"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    `)
    .join("");

  return `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="${SVG_SIZE}"
      height="${SVG_SIZE}"
      viewBox="0 0 ${SVG_SIZE} ${SVG_SIZE}"
    >
      ${background}
      <g transform="translate(500 500) rotate(${rotation}) scale(${scale}) translate(-500 -500)">
        ${pathElements}
      </g>
    </svg>
  `.trim();
}
