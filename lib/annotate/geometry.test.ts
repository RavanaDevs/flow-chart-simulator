import { describe, it, expect } from "vitest";
import {
  appendPoint,
  smoothPath,
  distanceToSegment,
  strokeHit,
  strokesHitBy,
  pinchViewport,
  zoomAround,
  Stroke,
} from "./geometry";

const stroke = (id: string, points: number[], width = 4): Stroke => ({
  id,
  kind: "pen",
  color: "#000",
  width,
  points,
});

describe("appendPoint", () => {
  it("adds the first point", () => {
    expect(appendPoint([], 3, 4, 2)).toEqual([3, 4]);
  });

  it("drops a point closer than the minimum distance", () => {
    const pts = [0, 0];
    expect(appendPoint(pts, 1, 1, 2)).toBe(pts);
  });

  it("keeps a point at least the minimum distance away", () => {
    expect(appendPoint([0, 0], 2, 0, 2)).toEqual([0, 0, 2, 0]);
  });

  it("never mutates its input", () => {
    const pts = Object.freeze([0, 0]) as number[];
    expect(() => appendPoint(pts, 10, 10, 1)).not.toThrow();
  });
});

describe("smoothPath", () => {
  it("is empty for no points", () => {
    expect(smoothPath([])).toBe("");
  });

  it("draws a dot for a single point", () => {
    expect(smoothPath([5, 6])).toBe("M5 6L5 6");
  });

  it("draws a straight line for two points", () => {
    expect(smoothPath([0, 0, 10, 0])).toBe("M0 0L10 0");
  });

  it("curves through intermediate points and ends on the last one", () => {
    const d = smoothPath([0, 0, 10, 0, 10, 10]);
    expect(d.startsWith("M0 0Q10 0 10 5")).toBe(true);
    expect(d.endsWith("L10 10")).toBe(true);
  });
});

describe("distanceToSegment", () => {
  it("measures perpendicular distance inside the segment", () => {
    expect(distanceToSegment(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
  });

  it("measures to the nearest endpoint outside the segment", () => {
    expect(distanceToSegment(13, 4, 0, 0, 10, 0)).toBeCloseTo(5);
  });

  it("handles a zero-length segment", () => {
    expect(distanceToSegment(3, 4, 0, 0, 0, 0)).toBeCloseTo(5);
  });
});

describe("strokeHit", () => {
  it("hits a stroke within radius plus half its width", () => {
    const s = stroke("a", [0, 0, 100, 0], 10);
    expect(strokeHit(s, 50, 9, 4)).toBe(true);
    expect(strokeHit(s, 50, 10, 4)).toBe(false);
  });

  it("hits a single-point stroke by distance", () => {
    const s = stroke("dot", [10, 10], 2);
    expect(strokeHit(s, 12, 10, 1)).toBe(true);
    expect(strokeHit(s, 20, 10, 1)).toBe(false);
  });

  it("returns only the strokes under the eraser", () => {
    const strokes = [stroke("a", [0, 0, 10, 0]), stroke("b", [0, 50, 10, 50])];
    expect(strokesHitBy(strokes, 5, 1, 2)).toEqual(["a"]);
  });
});

describe("viewport gestures", () => {
  it("keeps the flow point under the fingers fixed while pinching", () => {
    const start = { x: 100, y: 50, zoom: 1 };
    const mid = { x: 300, y: 250 };
    const next = pinchViewport(start, mid, 100, mid, 200, 0.5, 4);
    expect(next.zoom).toBe(2);
    // Flow point (200, 200) was under the midpoint; it still is.
    expect((mid.x - next.x) / next.zoom).toBeCloseTo(200);
    expect((mid.y - next.y) / next.zoom).toBeCloseTo(200);
  });

  it("pans when the fingers move without spreading", () => {
    const start = { x: 0, y: 0, zoom: 1 };
    const next = pinchViewport(start, { x: 10, y: 10 }, 50, { x: 40, y: 30 }, 50, 0.5, 2);
    expect(next).toEqual({ x: 30, y: 20, zoom: 1 });
  });

  it("clamps zoom to the allowed range", () => {
    const start = { x: 0, y: 0, zoom: 1 };
    expect(pinchViewport(start, { x: 0, y: 0 }, 10, { x: 0, y: 0 }, 1000, 0.5, 2).zoom).toBe(2);
    expect(zoomAround(start, { x: 0, y: 0 }, 0.1, 0.5, 2).zoom).toBe(0.5);
  });

  it("zooms around the pointer", () => {
    const next = zoomAround({ x: 0, y: 0, zoom: 1 }, { x: 100, y: 100 }, 2, 0.5, 4);
    expect(next).toEqual({ x: -100, y: -100, zoom: 2 });
  });
});
