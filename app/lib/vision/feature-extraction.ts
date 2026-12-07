
export type NormalizedPoint = {
  x: number;
  y: number;
};

export type PalmFeature = {
  id: number;
  points: NormalizedPoint[];
  start: NormalizedPoint;
  end: NormalizedPoint;
  length: number;
  angle: number;
};

export type PalmFeatures = {
  width: number;
  height: number;
  endpoints: NormalizedPoint[];
  junctions: NormalizedPoint[];
  segments: PalmFeature[];
};

type PixelPoint = {
  x: number;
  y: number;
};

const DIRECTIONS = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0],           [1, 0],
  [-1, 1],  [0, 1],  [1, 1],
];

const MIN_PATH_LENGTH = 12;

function pixelIndex(point: PixelPoint, width: number): number {
  return point.y * width + point.x;
}

function edgeKey(a: PixelPoint, b: PixelPoint, width: number): string {
  const first = pixelIndex(a, width);
  const second = pixelIndex(b, width);

  return first < second
    ? `${first}-${second}`
    : `${second}-${first}`;
}

function getNeighbors(
  pixels: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number
): PixelPoint[] {
  const result: PixelPoint[] = [];

  for (const [dx, dy] of DIRECTIONS) {
    const nx = x + dx;
    const ny = y + dy;

    if (nx < 0 || nx >= width || ny < 0 || ny >= height) {
      continue;
    }

    if (!pixels[ny * width + nx]) continue;

    // Prevent redundant diagonal connections.
    if (dx !== 0 && dy !== 0) {
      const horizontal = pixels[y * width + nx] > 0;
      const vertical = pixels[ny * width + x] > 0;

      if (horizontal || vertical) continue;
    }

    result.push({ x: nx, y: ny });
  }

  return result;
}

function normalize(
  point: PixelPoint,
  width: number,
  height: number
): NormalizedPoint {
  return {
    x: point.x / Math.max(1, width - 1),
    y: point.y / Math.max(1, height - 1),
  };
}

function distance(a: PixelPoint, b: PixelPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function extractPalmFeatures(
  skeletonCanvas: HTMLCanvasElement
): PalmFeatures {
  const context = skeletonCanvas.getContext("2d");

  if (!context) {
    throw new Error("Could not read skeleton canvas.");
  }

  const width = skeletonCanvas.width;
  const height = skeletonCanvas.height;

  const image = context.getImageData(0, 0, width, height);
  const pixels = new Uint8Array(width * height);

  // 1. Convert skeleton image into binary pixels.
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = image.data[i * 4] > 127 ? 1 : 0;
  }

  // 2. Calculate pixel degrees.
  const degree = new Uint8Array(pixels.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;

      if (!pixels[index]) continue;

      degree[index] = getNeighbors(
        pixels,
        width,
        height,
        x,
        y
      ).length;
    }
  }

  // 3. Identify endpoints and junction pixels.
  const endpointPixels: PixelPoint[] = [];
  const junctionMask = new Uint8Array(pixels.length);

  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i]) continue;

    const point = {
      x: i % width,
      y: Math.floor(i / width),
    };

    if (degree[i] === 1) {
      endpointPixels.push(point);
    } else if (degree[i] >= 3) {
      junctionMask[i] = 1;
    }
  }

  // 4. Merge neighboring junction pixels into logical nodes.
  const visitedJunctions = new Uint8Array(pixels.length);
  const nodeMask = new Uint8Array(pixels.length);
  const junctions: NormalizedPoint[] = [];

  for (const point of endpointPixels) {
    nodeMask[pixelIndex(point, width)] = 1;
  }

  for (let i = 0; i < junctionMask.length; i++) {
    if (!junctionMask[i] || visitedJunctions[i]) continue;

    const queue = [i];
    visitedJunctions[i] = 1;

    let sumX = 0;
    let sumY = 0;
    let count = 0;

    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      const x = current % width;
      const y = Math.floor(current / width);

      nodeMask[current] = 1;
      sumX += x;
      sumY += y;
      count++;

      for (const neighbor of getNeighbors(
        junctionMask,
        width,
        height,
        x,
        y
      )) {
        const next = pixelIndex(neighbor, width);

        if (!visitedJunctions[next]) {
          visitedJunctions[next] = 1;
          queue.push(next);
        }
      }
    }

    junctions.push(
      normalize({
        x: Math.round(sumX / count),
        y: Math.round(sumY / count),
      }, width, height)
    );
  }

  // 5. Trace paths between logical nodes.
  const visitedEdges = new Set<string>();
  const segments: PalmFeature[] = [];

  function addPath(path: PixelPoint[]) {
    if (path.length < 2) return;

    let length = 0;

    for (let i = 1; i < path.length; i++) {
      length += distance(path[i - 1], path[i]);
    }

    if (length < MIN_PATH_LENGTH) return;

    const start = path[0];
    const end = path[path.length - 1];

    segments.push({
      id: segments.length,
      points: path.map(point =>
        normalize(point, width, height)
      ),
      start: normalize(start, width, height),
      end: normalize(end, width, height),
      length,
      angle:
        Math.atan2(end.y - start.y, end.x - start.x) *
        (180 / Math.PI),
    });
  }

  function trace(start: PixelPoint, first: PixelPoint) {
    const path = [start];

    let previous = start;
    let current = first;

    visitedEdges.add(edgeKey(previous, current, width));

    for (let step = 0; step < pixels.length; step++) {
      path.push(current);

      const currentIndex = pixelIndex(current, width);

      // Stop when another logical node is reached.
      if (nodeMask[currentIndex]) break;

      const neighbors = getNeighbors(
        pixels,
        width,
        height,
        current.x,
        current.y
      );

      const next = neighbors.find(point =>
        !(point.x === previous.x && point.y === previous.y) &&
        !visitedEdges.has(edgeKey(current, point, width))
      );

      if (!next) break;

      visitedEdges.add(edgeKey(current, next, width));

      previous = current;
      current = next;
    }

    addPath(path);
  }

  // Trace outward from endpoints and junction clusters.
  for (let i = 0; i < nodeMask.length; i++) {
    if (!nodeMask[i]) continue;

    const start = {
      x: i % width,
      y: Math.floor(i / width),
    };

    for (const next of getNeighbors(
      pixels,
      width,
      height,
      start.x,
      start.y
    )) {
      const nextIndex = pixelIndex(next, width);

      if (nodeMask[nextIndex]) continue;

      const key = edgeKey(start, next, width);

      if (!visitedEdges.has(key)) {
        trace(start, next);
      }
    }
  }

  // 6. Handle closed loops without endpoints or junctions.
  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i] || nodeMask[i]) continue;

    const start = {
      x: i % width,
      y: Math.floor(i / width),
    };

    for (const next of getNeighbors(
      pixels,
      width,
      height,
      start.x,
      start.y
    )) {
      const key = edgeKey(start, next, width);

      if (!visitedEdges.has(key)) {
        trace(start, next);
      }
    }
  }

  console.log("PALM FEATURES EXTRACTED:", {
    endpoints: endpointPixels.length,
    junctionClusters: junctions.length,
    retainedPaths: segments.length,
  });

  return {
    width,
    height,
    endpoints: endpointPixels.map(point =>
      normalize(point, width, height)
    ),
    junctions,
    segments,
  };
}
