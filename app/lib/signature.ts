import type { Point3D, SignatureOptions, SignatureStyle } from './types';

const DEFAULT_POINTS: Point3D[] = [
  { x: .50, y: .72, z: 0 }, { x: .47, y: .60, z: -.02 }, { x: .42, y: .50, z: -.04 },
  { x: .35, y: .42, z: -.03 }, { x: .28, y: .34, z: -.01 }, { x: .24, y: .28, z: .02 },
  { x: .38, y: .37, z: 0 }, { x: .40, y: .24, z: -.02 }, { x: .42, y: .12, z: -.01 },
  { x: .50, y: .33, z: 0 }, { x: .52, y: .20, z: -.02 }, { x: .53, y: .08, z: 0 },
  { x: .60, y: .35, z: 0 }, { x: .64, y: .22, z: -.02 }, { x: .67, y: .11, z: .01 },
  { x: .70, y: .40, z: 0 }, { x: .76, y: .31, z: -.01 }, { x: .82, y: .23, z: .02 },
  { x: .66, y: .48, z: 0 }, { x: .76, y: .46, z: -.02 }, { x: .85, y: .43, z: 0 },
];

function center(points: Point3D[]): Point3D {
  return points.reduce((a, p) => ({ x: a.x + p.x / points.length, y: a.y + p.y / points.length, z: a.z + p.z / points.length }), { x: 0, y: 0, z: 0 });
}

function normalize(points: Point3D[]): Point3D[] {
  const c = center(points);
  let max = 0;
  points.forEach((p) => { max = Math.max(max, Math.hypot(p.x - c.x, p.y - c.y)); });
  const s = max || 1;
  return points.map((p) => ({ x: (p.x - c.x) / s, y: (p.y - c.y) / s, z: p.z }));
}

function smoothPath(points: Point3D[]): string {
  if (points.length < 2) return '';
  const p = points;
  let d = `M ${p[0].x.toFixed(2)} ${p[0].y.toFixed(2)}`;
  for (let i = 1; i < p.length - 1; i += 1) {
    const midX = (p[i].x + p[i + 1].x) / 2;
    const midY = (p[i].y + p[i + 1].y) / 2;
    d += ` Q ${p[i].x.toFixed(2)} ${p[i].y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }
  const last = p[p.length - 1];
  d += ` Q ${last.x.toFixed(2)} ${last.y.toFixed(2)} ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
  return d;
}

function transform(points: Point3D[], options: SignatureOptions): Point3D[] {
  const angle = (options.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map((p) => {
    const x = p.x * options.scale;
    const y = p.y * options.scale;
    return { x: x * cos - y * sin, y: x * sin + y * cos, z: p.z };
  });
}

function stylePaths(points: Point3D[], style: SignatureStyle): string[] {
  const by = (indices: number[]) => indices.filter((i) => i < points.length).map((i) => points[i]);
  const palm = by([0, 1, 2, 3, 4, 6, 7, 9, 10, 12, 15, 18, 19, 20]);
  const fingers = [
    by([4, 3, 2, 1, 0]),
    by([6, 7, 8, 9]),
    by([10, 11]),
    by([12, 13, 14]),
    by([15, 16, 17]),
    by([18, 19, 20]),
  ];

  if (style === 'minimal') return [smoothPath(palm), smoothPath(by([3, 6, 9, 12, 15, 18]))].filter(Boolean);
  if (style === 'orbit') {
    const ring: Point3D[] = [];
    for (let i = 0; i <= 28; i += 1) {
      const t = (i / 28) * Math.PI * 2;
      ring.push({ x: Math.cos(t) * .82, y: Math.sin(t) * .34, z: 0 });
    }
    return [smoothPath(palm), smoothPath(ring), smoothPath(by([4, 7, 10, 13, 16, 19]))].filter(Boolean);
  }
  if (style === 'contour') {
    const contours: string[] = [smoothPath(palm)];
    [0.92, 1.04, 1.16].forEach((factor) => {
      contours.push(smoothPath(palm.map((p) => ({ x: p.x * factor, y: p.y * factor, z: p.z }))));
    });
    return contours;
  }
  return [smoothPath(palm), ...fingers.map(smoothPath)].filter(Boolean);
}

export function createDemoPoints(): Point3D[] { return DEFAULT_POINTS; }

export function extractPalmPattern(raw: Point3D[]): Point3D[] {
  if (raw.length < 21) return createDemoPoints();
  return normalize(raw.map((p) => ({ x: p.x, y: p.y, z: p.z })));
}

export function generateSignatureSvg(raw: Point3D[], options: SignatureOptions): string {
  const normalized = extractPalmPattern(raw);
  const paths = stylePaths(transform(normalized, options), options.style);
  const stroke = options.color;
  const bg = options.transparent ? 'none' : '#ffffff';
  const dash = options.style === 'contour' ? '0' : undefined;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700" viewBox="-1.8 -1.1 3.6 2.2"><rect width="100%" height="100%" fill="${bg}"/><g fill="none" stroke="${stroke}" stroke-width="${options.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"${dash ? ` stroke-dasharray="${dash}"` : ''}>${paths.map((d, i) => `<path d="${d}" opacity="${Math.max(.35, 1 - i * .13)}"/>`).join('')}</g></svg>`;
}
