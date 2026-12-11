"use client";

import { useReactFlow } from "@xyflow/react";
import { toast } from "sonner";
import { useGraphStore } from "@/stores/graph-store";
import { useRunStore } from "@/stores/run-store";
import { compile } from "@/lib/graph/compile";
import { useT } from "@/hooks/use-t";

/**
 * Run / Step / Reset handlers shared by the floating run bar and the Start
 * block's own Run button, so both drive the same execution the same way.
 */
export function useRunActions() {
  const { resolveMessage } = useT();
  const status = useRunStore((s) => s.state.status);
  const isPlaying = useRunStore((s) => s.isPlaying);
  const { loadProgram, play, pause, tick, resetRun } = useRunStore.getState();
  const { fitView } = useReactFlow();

  const isMidRun = status === "running" || status === "awaiting-input";

  /**
   * Compile and load, unless a run is already part-way through — Run and Step
   * share one execution, so pressing Run after stepping by hand must continue
   * from where the student stopped rather than start over.
   */
  const ensureProgram = (): boolean => {
    if (isMidRun) return true;

    const { nodes, edges } = useGraphStore.getState();
    const cRes = compile({ nodes, edges });
    if (!cRes.ok) {
      toast.error(resolveMessage(cRes.diagnostics[0]).message);
      return false;
    }
    loadProgram(cRes.program);
    return true;
  };

  const run = () => {
    if (isPlaying) {
      pause();
      return;
    }
    if (!ensureProgram()) return;
    play();
  };

  const step = () => {
    if (!ensureProgram()) return;
    tick();
  };

  const reset = () => {
    resetRun();
    fitView({ duration: 400, padding: 0.2 });
  };

  return { run, step, reset };
}
