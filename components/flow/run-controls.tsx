"use client";

import React from "react";
import { Play, Pause, StepForward, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRunStore } from "@/stores/run-store";
import { useRunActions } from "@/hooks/use-run-actions";
import { useT } from "@/hooks/use-t";

/**
 * Floating Run / Step / Step Back / Reset bar, docked to the bottom-right of
 * the canvas so the controls sit next to the flowchart they drive.
 */
export const RunControls: React.FC = () => {
  const { t } = useT();
  const status = useRunStore((s) => s.state.status);
  const historyLength = useRunStore((s) => s.history.length);
  const isPlaying = useRunStore((s) => s.isPlaying);
  const stepBack = useRunStore((s) => s.stepBack);
  const { run, step, reset } = useRunActions();

  const isFinished = status === "finished" || status === "error";

  return (
    <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-card/90 p-1.5 shadow-lg backdrop-blur">
      <Button
        size="sm"
        onClick={run}
        className="rounded-full bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90"
      >
        {isPlaying ? (
          <Pause className="mr-1.5 h-4 w-4 fill-current" />
        ) : (
          <Play className="mr-1.5 h-4 w-4 fill-current" />
        )}
        {isPlaying ? t("toolbar.pause") : t("toolbar.run")}
      </Button>

      <Button
        size="sm"
        variant="ghost"
        className="rounded-full"
        onClick={step}
        disabled={isPlaying || isFinished || status === "awaiting-input"}
      >
        <StepForward className="mr-1.5 h-4 w-4" />
        {t("toolbar.step")}
      </Button>

      <Button
        size="sm"
        variant="ghost"
        className="rounded-full"
        onClick={stepBack}
        disabled={historyLength === 0 || isPlaying}
        title={t("toolbar.stepBack")}
      >
        <Undo2 className="mr-1.5 h-4 w-4" />
        {t("toolbar.stepBack")}
      </Button>

      <div className="mx-0.5 h-5 w-px bg-border" />

      <Button
        size="sm"
        variant="ghost"
        className="rounded-full"
        onClick={reset}
        disabled={status === "idle" && historyLength === 0}
      >
        <RotateCcw className="mr-1.5 h-4 w-4" />
        {t("toolbar.reset")}
      </Button>
    </div>
  );
};
