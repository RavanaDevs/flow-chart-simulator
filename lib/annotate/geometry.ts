/**
 * Pure geometry for the teacher's drawing layer. Strokes live in flow
 * coordinates (the same space as the blocks), so they stay pinned to the
 * diagram when the board is panned or zoomed.
 *
 * Points are a flat array — [x0, y0, x1, y1, …] — which keeps a long stroke
 * cheap to copy and to serialise.
 */

export type StrokeKind = "pen" | "highlighter";

export type Stroke = {
  id: string;
  kind: StrokeKind;
  color: string;
  /** Line width in flow units. */
  width: number;
  points: number[];
};

/**
 * Append a point unless it is closer than `minDistance` to the last one.
 * Pointer events fire far faster than a hand moves; dropping near-duplicates
 * keeps paths small without visibly changing them.
 */
export function appendPoint(
  points: number[],
  x: number,
  y: number,
  minDistance: number
): number[] {
  const n = points.length;
  if (n >= 2) {
    const dx = x - points[n - 2];
    const dy = y - points[n - 1];
    if (dx * dx + dy * dy < minDistance * minDistance) return points;
  }
  return [...points, x, y];
}

function round(v: number): string {
  return (Math.round(v * 100) / 100).toString();
}

/**
 * A smooth SVG path through the points: straight to the first midpoint, then
 * quadratic curves using each recorded point as the control and the midpoint
 * to the next as the end. A single point becomes a zero-length line, which a
 * round line cap draws as a dot.
 */
export function smoothPath(points: number[]): string {
  const n = points.length / 2;
  if (n === 0) return "";

  const x0 = points[0];
  const y0 = points[1];
  if (n === 1) return `M${round(x0)} ${round(y0)}L${round(x0)} ${round(y0)}`;
  if (n === 2) {
    return `M${round(x0)} ${round(y0)}L${round(points[2])} ${round(points[3])}`;
  }

  let d = `M${round(x0)} ${round(y0)}`;
  for (let i = 1; i < n - 1; i++) {
    const cx = points[i * 2];
    const cy = points[i * 2 + 1];
    const mx = (cx + points[i * 2 + 2]) / 2;
    const my = (cy + points[i * 2 + 3]) / 2;
    d += `Q${round(cx)} ${round(cy)} ${round(mx)} ${round(my)}`;
  }
  d += `L${round(points[(n - 1) * 2])} ${round(points[(n - 1) * 2 + 1])}`;
  return d;
}

/** Shortest distance from point P to the segment AB. */
export function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/**
 * Whether an eraser of the given radius, centred at (x, y), touches the
 * stroke. The stroke's own half-width counts, so a thick highlighter is as
 * easy to erase as it is to see.
 */
export function strokeHit(stroke: Stroke, x: number, y: number, radius: number): boolean {
  const reach = radius + stroke.width / 2;
  const p = stroke.points;
  if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= reach;
  for (let i = 0; i + 3 < p.length; i += 2) {
    if (distanceToSegment(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= reach) {
      return true;
    }
  }
  return false;
}

/** Ids of every stroke the eraser touches. */
export function strokesHitBy(
  strokes: readonly Stroke[],
  x: number,
  y: number,
  radius: number
): string[] {
  return strokes.filter((s) => strokeHit(s, x, y, radius)).map((s) => s.id);
}

export type Viewport = { x: number; y: number; zoom: number };

/**
 * The viewport after a two-finger gesture: zoom by the change in finger
 * distance, and translate so the flow point that sat under the starting
 * midpoint now sits under the current one. Zoom is clamped to [min, max].
 */
export function pinchViewport(
  start: Viewport,
  startMid: { x: number; y: number },
  startDistance: number,
  mid: { x: number; y: number },
  distance: number,
  minZoom: number,
  maxZoom: number
): Viewport {
  const ratio = startDistance > 0 ? distance / startDistance : 1;
  const zoom = Math.min(maxZoom, Math.max(minZoom, start.zoom * ratio));
  const fx = (startMid.x - start.x) / start.zoom;
  const fy = (startMid.y - start.y) / start.zoom;
  return { x: mid.x - fx * zoom, y: mid.y - fy * zoom, zoom };
}

/** Zoom around a fixed screen point, as a mouse wheel does. */
export function zoomAround(
  start: Viewport,
  point: { x: number; y: number },
  nextZoom: number,
  minZoom: number,
  maxZoom: number
): Viewport {
  const zoom = Math.min(maxZoom, Math.max(minZoom, nextZoom));
  const fx = (point.x - start.x) / start.zoom;
  const fy = (point.y - start.y) / start.zoom;
  return { x: point.x - fx * zoom, y: point.y - fy * zoom, zoom };
}
