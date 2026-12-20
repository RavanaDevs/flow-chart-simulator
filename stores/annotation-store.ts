import { create } from "zustand";
import { Stroke } from "@/lib/annotate/geometry";

/**
 * The teacher's board layer. Deliberately separate from the graph store:
 * drawings are classroom marks on top of a flowchart, not part of the
 * document, so they are never saved, exported or compiled.
 */
export type AnnotationTool =
  | "select"
  | "pen"
  | "highlighter"
  | "eraser"
  | "laser"
  | "spotlight";

export type AnnotationSize = "thin" | "medium" | "thick";

export const ANNOTATION_COLORS = [
  "#ef4444", // red
  "#2563eb", // blue
  "#16a34a", // green
  "#f59e0b", // amber
  "#9333ea", // purple
  "#111827", // ink
] as const;

/** Screen-pixel widths; converted to flow units at the zoom a stroke is drawn at. */
export const PEN_WIDTH: Record<AnnotationSize, number> = { thin: 3, medium: 5, thick: 9 };
export const HIGHLIGHTER_WIDTH: Record<AnnotationSize, number> = { thin: 14, medium: 22, thick: 32 };
export const ERASER_RADIUS: Record<AnnotationSize, number> = { thin: 8, medium: 16, thick: 28 };
export const SPOTLIGHT_RADIUS: Record<AnnotationSize, number> = { thin: 90, medium: 150, thick: 220 };

const MAX_HISTORY = 100;

type AnnotationState = {
  tool: AnnotationTool;
  color: string;
  size: AnnotationSize;
  strokes: Stroke[];
  /** Earlier versions of `strokes`, newest last — undo restores the last one. */
  past: Stroke[][];

  setTool: (tool: AnnotationTool) => void;
  setColor: (color: string) => void;
  setSize: (size: AnnotationSize) => void;
  addStroke: (stroke: Stroke) => void;
  eraseStrokes: (ids: string[]) => void;
  /**
   * Start of one eraser drag. Erasing removes strokes a few at a time as the
   * pointer moves; checkpointing once up front lets a single undo bring back
   * everything that drag removed.
   */
  checkpoint: () => void;
  undo: () => void;
  clear: () => void;
};

function pushPast(past: Stroke[][], strokes: Stroke[]): Stroke[][] {
  const next = [...past, strokes];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export const useAnnotationStore = create<AnnotationState>((set, get) => ({
  tool: "select",
  color: ANNOTATION_COLORS[0],
  size: "medium",
  strokes: [],
  past: [],

  setTool: (tool) => set({ tool }),
  setColor: (color) => set({ color }),
  setSize: (size) => set({ size }),

  addStroke: (stroke) =>
    set((s) => ({ strokes: [...s.strokes, stroke], past: pushPast(s.past, s.strokes) })),

  eraseStrokes: (ids) => {
    if (ids.length === 0) return;
    const remove = new Set(ids);
    set((s) => ({ strokes: s.strokes.filter((st) => !remove.has(st.id)) }));
  },

  checkpoint: () => set((s) => ({ past: pushPast(s.past, s.strokes) })),

  undo: () => {
    const { past } = get();
    if (past.length === 0) return;
    set({ strokes: past[past.length - 1], past: past.slice(0, -1) });
  },

  clear: () => {
    const { strokes } = get();
    if (strokes.length === 0) return;
    set((s) => ({ strokes: [], past: pushPast(s.past, s.strokes) }));
  },
}));
