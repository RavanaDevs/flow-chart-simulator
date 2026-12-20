"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useReactFlow, useStore, useStoreApi } from "@xyflow/react";
import {
  useAnnotationStore,
  PEN_WIDTH,
  HIGHLIGHTER_WIDTH,
  ERASER_RADIUS,
  SPOTLIGHT_RADIUS,
} from "@/stores/annotation-store";
import {
  Stroke,
  appendPoint,
  smoothPath,
  strokesHitBy,
  pinchViewport,
  zoomAround,
  Viewport,
} from "@/lib/annotate/geometry";

type Point = { x: number; y: number };
type LaserPoint = Point & { t: number; brk: boolean };

const LASER_FADE_MS = 700;
const LASER_COLOR = "239, 68, 68";

const StrokePath = React.memo(function StrokePath({ stroke }: { stroke: Stroke }) {
  return (
    <path
      d={smoothPath(stroke.points)}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={stroke.kind === "highlighter" ? 0.35 : 1}
    />
  );
});

/** Draws one frame of the laser: the fading trail and the dot. Returns the points still alive. */
function paintLaser(
  canvas: HTMLCanvasElement,
  points: LaserPoint[],
  head: Point | null,
  now: number
): LaserPoint[] {
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const pts = points.filter((p) => now - p.t < LASER_FADE_MS);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = `rgba(${LASER_COLOR}, 0.9)`;
  ctx.shadowBlur = 12;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (b.brk) continue;
    const life = 1 - (now - b.t) / LASER_FADE_MS;
    ctx.strokeStyle = `rgba(${LASER_COLOR}, ${life})`;
    ctx.lineWidth = 2 + 5 * life;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  if (head) {
    ctx.fillStyle = `rgba(${LASER_COLOR}, 1)`;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.beginPath();
    ctx.arc(head.x, head.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return pts;
}

/** Capture can throw if the pointer already lifted (a very fast tap); drawing still works without it. */
function capture(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // ignore
  }
}

function newId() {
  return `stroke-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * The teacher's board layer, rendered inside <ReactFlow> so it sits above the
 * blocks (renderer z-index 4, later in the DOM) and below React Flow panels
 * (z-index 5) — the tool bar and zoom controls stay usable over a drawing.
 *
 * With the Select tool it is inert (pointer-events: none) and only shows the
 * strokes. Any other tool captures the pointer: one finger draws, two fingers
 * pan and zoom the board, the mouse wheel zooms.
 */
export function AnnotationLayer() {
  const tool = useAnnotationStore((s) => s.tool);
  const color = useAnnotationStore((s) => s.color);
  const size = useAnnotationStore((s) => s.size);
  const strokes = useAnnotationStore((s) => s.strokes);

  const transform = useStore((s) => s.transform);
  const storeApi = useStoreApi();
  const { setViewport } = useReactFlow();

  const rootRef = useRef<HTMLDivElement>(null);
  const laserRef = useRef<HTMLCanvasElement>(null);

  const [draft, setDraft] = useState<Stroke | null>(null);
  const draftRef = useRef<Stroke | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);

  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ start: Viewport; mid: Point; dist: number } | null>(null);
  /** After a two-finger gesture, the finger left behind must not start drawing. */
  const gestureLock = useRef(false);
  const erase = useRef<{ checkpointed: boolean; forced: boolean } | null>(null);
  const pan = useRef<{ start: Viewport; from: Point } | null>(null);

  const laserPts = useRef<LaserPoint[]>([]);
  const laserHead = useRef<Point | null>(null);
  const laserRaf = useRef<number | null>(null);

  const active = tool !== "select";
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const [tx, ty, zoom] = transform;

  // ---- helpers -----------------------------------------------------------

  const local = (e: { clientX: number; clientY: number }): Point => {
    const rect = rootRef.current?.getBoundingClientRect();
    return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) };
  };

  const viewport = (): Viewport => {
    const [x, y, z] = storeApi.getState().transform;
    return { x, y, zoom: z };
  };

  const toFlow = (p: Point): Point => {
    const v = viewport();
    return { x: (p.x - v.x) / v.zoom, y: (p.y - v.y) / v.zoom };
  };

  const setDraftBoth = (s: Stroke | null) => {
    draftRef.current = s;
    setDraft(s);
  };

  const commitDraft = () => {
    const d = draftRef.current;
    if (d) useAnnotationStore.getState().addStroke(d);
    setDraftBoth(null);
  };

  const eraseAt = (p: Point) => {
    const e = erase.current;
    if (!e) return;
    const { strokes: all, checkpoint, eraseStrokes } = useAnnotationStore.getState();
    const f = toFlow(p);
    const radius = ERASER_RADIUS[useAnnotationStore.getState().size] / viewport().zoom;
    const hit = strokesHitBy(all, f.x, f.y, radius);
    if (hit.length === 0) return;
    // One undo should restore everything a single eraser drag removed.
    if (!e.checkpointed) {
      checkpoint();
      e.checkpointed = true;
    }
    eraseStrokes(hit);
  };

  // ---- laser -------------------------------------------------------------

  const kickLaser = useCallback(() => {
    if (laserRaf.current !== null) return;
    function loop() {
      const canvas = laserRef.current;
      if (!canvas) {
        laserRaf.current = null;
        return;
      }
      laserPts.current = paintLaser(canvas, laserPts.current, laserHead.current, performance.now());
      // Keep animating only while a trail is fading; a resting dot is drawn once.
      laserRaf.current = laserPts.current.length > 0 ? requestAnimationFrame(loop) : null;
    }
    laserRaf.current = requestAnimationFrame(loop);
  }, []);

  const pushLaser = (p: Point, brk: boolean) => {
    laserPts.current.push({ ...p, t: performance.now(), brk });
    laserHead.current = p;
    kickLaser();
  };

  // Size the laser canvas to the board, at device resolution.
  useEffect(() => {
    if (tool !== "laser") return;
    const root = rootRef.current;
    const canvas = laserRef.current;
    if (!root || !canvas) return;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(root.clientWidth * dpr);
      canvas.height = Math.round(root.clientHeight * dpr);
      canvas.style.width = `${root.clientWidth}px`;
      canvas.style.height = `${root.clientHeight}px`;
      kickLaser();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(root);
    return () => {
      ro.disconnect();
      if (laserRaf.current !== null) cancelAnimationFrame(laserRaf.current);
      laserRaf.current = null;
      laserPts.current = [];
      laserHead.current = null;
    };
  }, [tool, kickLaser]);

  // Switching tools mid-stroke keeps what was drawn and resets the gesture.
  useEffect(() => {
    const down = pointers.current;
    return () => {
      if (draftRef.current) useAnnotationStore.getState().addStroke(draftRef.current);
      draftRef.current = null;
      down.clear();
      gesture.current = null;
      gestureLock.current = false;
      erase.current = null;
      pan.current = null;
    };
  }, [tool]);

  // ---- wheel: zoom around the pointer (needs a non-passive listener) ----

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (e: WheelEvent) => {
      if (!activeRef.current) return;
      e.preventDefault();
      const { minZoom, maxZoom } = storeApi.getState();
      const v = viewport();
      const speed = e.ctrlKey ? 0.01 : 0.002;
      const factor = Math.pow(2, -e.deltaY * speed * (e.deltaMode === 1 ? 20 : 1));
      setViewport(zoomAround(v, local(e), v.zoom * factor, minZoom, maxZoom));
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setViewport, storeApi]);

  // ---- pointer handling --------------------------------------------------

  const startGesture = () => {
    const [a, b] = Array.from(pointers.current.values());
    gesture.current = {
      start: viewport(),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      dist: Math.hypot(a.x - b.x, a.y - b.y),
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!active) return;
    const p = local(e);

    // Middle or right mouse button drags the board instead of drawing.
    if (e.pointerType === "mouse" && e.button !== 0) {
      capture(e.currentTarget, e.pointerId);
      pan.current = { start: viewport(), from: p };
      return;
    }

    capture(e.currentTarget, e.pointerId);
    pointers.current.set(e.pointerId, p);

    if (pointers.current.size === 2) {
      // A second finger means "move the board": drop the stroke the first
      // finger had just begun rather than leave a stray dot behind.
      setDraftBoth(null);
      erase.current = null;
      startGesture();
      return;
    }
    if (pointers.current.size > 2 || gestureLock.current) return;

    // A smart-board pen's eraser end, or its barrel button, erases.
    const penEraser = e.pointerType === "pen" && (e.button === 5 || (e.buttons & 32) !== 0);

    if (tool === "eraser" || penEraser) {
      erase.current = { checkpointed: false, forced: penEraser };
      setCursor(p);
      eraseAt(p);
    } else if (tool === "pen" || tool === "highlighter") {
      const f = toFlow(p);
      const px = tool === "pen" ? PEN_WIDTH[size] : HIGHLIGHTER_WIDTH[size];
      setDraftBoth({
        id: newId(),
        kind: tool,
        color,
        width: px / viewport().zoom,
        points: [f.x, f.y],
      });
    } else if (tool === "laser") {
      pushLaser(p, true);
    } else if (tool === "spotlight") {
      setCursor(p);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!active) return;
    const p = local(e);

    if (pan.current) {
      const { start, from } = pan.current;
      setViewport({ x: start.x + p.x - from.x, y: start.y + p.y - from.y, zoom: start.zoom });
      return;
    }

    const down = pointers.current.has(e.pointerId);

    // Hover feedback for mouse and pen: the eraser ring, the spotlight and
    // the laser dot follow the pointer even with no button pressed.
    if (tool === "eraser" || tool === "spotlight") setCursor(p);
    if (tool === "laser" && (down || e.pointerType !== "touch")) {
      if (!gesture.current && !gestureLock.current) pushLaser(p, false);
    }

    if (!down) return;
    pointers.current.set(e.pointerId, p);

    if (gesture.current) {
      if (pointers.current.size < 2) return;
      const [a, b] = Array.from(pointers.current.values());
      const { minZoom, maxZoom } = storeApi.getState();
      setViewport(
        pinchViewport(
          gesture.current.start,
          gesture.current.mid,
          gesture.current.dist,
          { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          Math.hypot(a.x - b.x, a.y - b.y),
          minZoom,
          maxZoom
        )
      );
      return;
    }
    if (gestureLock.current) return;

    if (erase.current) {
      eraseAt(p);
      return;
    }

    const d = draftRef.current;
    if (d) {
      // Coalesced events recover the samples a fast pen produces between frames.
      const native = e.nativeEvent;
      const samples =
        typeof native.getCoalescedEvents === "function" && native.getCoalescedEvents().length > 0
          ? native.getCoalescedEvents()
          : [native];
      const minDist = 1.5 / viewport().zoom;
      let pts = d.points;
      for (const s of samples) {
        const f = toFlow(local(s));
        pts = appendPoint(pts, f.x, f.y, minDist);
      }
      if (pts !== d.points) setDraftBoth({ ...d, points: pts });
    }
  };

  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pan.current) {
      pan.current = null;
      return;
    }
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);

    if (gesture.current && pointers.current.size < 2) {
      gesture.current = null;
      gestureLock.current = pointers.current.size > 0;
    }

    if (pointers.current.size === 0) {
      gestureLock.current = false;
      commitDraft();
      if (erase.current?.forced || e.pointerType === "touch") setCursor(null);
      erase.current = null;
      if (e.pointerType === "touch") {
        laserHead.current = null;
        kickLaser();
      }
    }
  };

  const onPointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointers.current.has(e.pointerId)) return;
    if (tool === "eraser") setCursor(null);
    if (tool === "laser") {
      laserHead.current = null;
      kickLaser();
    }
  };

  // ---- render ------------------------------------------------------------

  const cursorStyle =
    tool === "pen" || tool === "highlighter" || tool === "spotlight"
      ? "crosshair"
      : tool === "eraser" || tool === "laser"
        ? "none"
        : undefined;

  const spotR = SPOTLIGHT_RADIUS[size];
  const eraserR = ERASER_RADIUS[size];

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 z-[4] select-none"
      style={{
        pointerEvents: active ? "auto" : "none",
        touchAction: "none",
        cursor: cursorStyle,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onPointerLeave={onPointerLeave}
      onContextMenu={(e) => active && e.preventDefault()}
    >
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
          {strokes.map((s) => (
            <StrokePath key={s.id} stroke={s} />
          ))}
          {draft && <StrokePath stroke={draft} />}
        </g>
      </svg>

      {tool === "laser" && (
        <canvas ref={laserRef} className="pointer-events-none absolute inset-0" aria-hidden />
      )}

      {tool === "spotlight" && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 transition-[background] duration-75"
          style={{
            background: `radial-gradient(circle at ${cursor ? `${cursor.x}px ${cursor.y}px` : "50% 50%"}, transparent ${spotR}px, rgba(2, 6, 23, 0.62) ${spotR + 2}px)`,
          }}
        />
      )}

      {tool === "eraser" && cursor && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-full border-2 border-foreground/70 bg-background/30"
          style={{
            left: cursor.x - eraserR,
            top: cursor.y - eraserR,
            width: eraserR * 2,
            height: eraserR * 2,
          }}
        />
      )}
    </div>
  );
}
