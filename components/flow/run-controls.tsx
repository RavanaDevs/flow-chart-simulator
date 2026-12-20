"use client";

import React from "react";
import { Play, Pause, StepForward, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/hint";
import { useRunStore } from "@/stores/run-store";
import { useUiStore } from "@/stores/ui-store";
import { useRunActions } from "@/hooks/use-run-actions";
import { useT } from "@/hooks/use-t";
import { cn } from "@/lib/utils";

/**
 * Floating Run / Step / Step Back / Reset bar, docked to the bottom-right of
 * the canvas so the controls sit next to the flowchart they drive. Secondary
 * buttons drop their labels on phones; teacher mode makes everything
 * board-sized.
 */
export const RunControls: React.FC = () => {
  const { t } = useT();
  const status = useRunStore((s) => s.state.status);
  const historyLength = useRunStore((s) => s.history.length);
  const isPlaying = useRunStore((s) => s.isPlaying);
  const stepBack = useRunStore((s) => s.stepBack);
  const big = useUiStore((s) => s.mode === "teacher");
  const { run, step, reset } = useRunActions();

  const isFinished = status === "finished" || status === "error";

  const secondary = cn(
    "rounded-full px-2.5 sm:px-3",
    big ? "h-10 px-3 text-sm [&_svg]:size-5" : "h-8 pointer-coarse:h-10"
  );
  const label = "hidden sm:inline";

  return (
    <div className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-full border border-border/80 bg-card/90 p-1.5 shadow-lg backdrop-blur">
      <Hint label={isPlaying ? t("toolbar.pause") : t("toolbar.run")} description={isPlaying ? t("toolbar.pauseHint") : t("toolbar.runHint")} side="top">
        <Button
          onClick={run}
          className={cn(
            "rounded-full bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90",
            big ? "h-10 px-5 text-sm [&_svg]:size-5" : "h-8 pointer-coarse:h-10"
          )}
        >
          {isPlaying ? <Pause className="fill-current" /> : <Play className="fill-current" />}
          {isPlaying ? t("toolbar.pause") : t("toolbar.run")}
        </Button>
      </Hint>

      <Hint label={t("toolbar.step")} description={t("toolbar.stepHint")} side="top">
        <Button
          variant="ghost"
          className={secondary}
          onClick={step}
          disabled={isPlaying || isFinished || status === "awaiting-input"}
          aria-label={t("toolbar.step")}
        >
          <StepForward />
          <span className={label}>{t("toolbar.step")}</span>
        </Button>
      </Hint>

      <Hint label={t("toolbar.stepBack")} description={t("toolbar.stepBackHint")} side="top">
        <Button
          variant="ghost"
          className={secondary}
          onClick={stepBack}
          disabled={historyLength === 0 || isPlaying}
          aria-label={t("toolbar.stepBack")}
        >
          <Undo2 />
          <span className={label}>{t("toolbar.stepBack")}</span>
        </Button>
      </Hint>

      <div className="mx-0.5 h-5 w-px bg-border" />

      <Hint label={t("toolbar.reset")} description={t("toolbar.resetHint")} side="top">
        <Button
          variant="ghost"
          className={secondary}
          onClick={reset}
          disabled={status === "idle" && historyLength === 0}
          aria-label={t("toolbar.reset")}
        >
          <RotateCcw />
          <span className={label}>{t("toolbar.reset")}</span>
        </Button>
      </Hint>
    </div>
  );
};
