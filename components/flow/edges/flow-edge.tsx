import React from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  EdgeProps,
  getSmoothStepPath,
} from "@xyflow/react";
import { useRunStore } from "@/stores/run-store";
import { EDGE_COLORS } from "../constants";
import { branchOf } from "@/lib/graph/handles";
import { cn } from "@/lib/utils";
import { useGraphStore } from "@/stores/graph-store";
import { useT } from "@/hooks/use-t";
import { X } from "lucide-react";

export const FlowEdge: React.FC<EdgeProps> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  sourceHandleId,
  markerEnd,
  selected,
  interactionWidth,
}) => {
  const { t } = useT();
  const removeEdge = useGraphStore((s) => s.removeEdge);
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const lastEdgeId = useRunStore((s) => s.state.lastEdgeId);
  const isTravelling = lastEdgeId === id;

  // "false-left" and "false-right" are internal port ids; a student only
  // ever sees the branch name.
  const branch = branchOf(sourceHandleId);
  const isTrueBranch = branch === "true";
  const isFalseBranch = branch === "false";

  // The stroke reads from the same constant the arrowhead marker was built
  // from, so a line and its head can never end up different colours.
  const baseColor = isTrueBranch
    ? EDGE_COLORS.true
    : isFalseBranch
      ? EDGE_COLORS.false
      : EDGE_COLORS.default;

  const stroke = isTravelling || selected ? EDGE_COLORS.active : baseColor;

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        interactionWidth={interactionWidth}
        style={{
          stroke,
          strokeWidth: isTravelling || selected ? 3 : 2,
        }}
      />

      {/* Marching-ants execution travel path */}
      {isTravelling && (
        <path
          d={edgePath}
          fill="none"
          strokeWidth={3}
          stroke={EDGE_COLORS.active}
          className="animate-marching-ants [stroke-dasharray:6_6]"
        />
      )}

      {/* Branch pill, plus a delete button once the arrow is selected —
          touch screens have no Delete key. */}
      {(branch || selected) && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: "all",
              // Labels render beneath blocks. A selected arrow's midpoint can
              // fall under one (a loop drawn around a block), which would bury
              // its delete button, so lift it above a selected block (1000)
              // but below the run-time bubbles (1100+, see globals.css).
              zIndex: selected ? 1050 : undefined,
            }}
            className="nodrag nopan flex items-center gap-1"
          >
            {branch && (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-bold shadow-sm ring-1",
                  isTrueBranch &&
                    "bg-emerald-100 text-emerald-800 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800",
                  isFalseBranch &&
                    "bg-amber-100 text-amber-800 ring-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800"
                )}
              >
                {branch}
              </span>
            )}
            {selected && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeEdge(id);
                }}
                title={t("canvas.deleteArrow")}
                aria-label={t("canvas.deleteArrow")}
                className="flex size-6 cursor-pointer items-center justify-center rounded-full bg-destructive text-white shadow-md transition-transform animate-in zoom-in-50 hover:scale-110 pointer-coarse:size-8"
              >
                <X className="size-3.5 pointer-coarse:size-4" />
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
};
