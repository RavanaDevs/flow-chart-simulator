"use client";

import React from "react";
import { FastForward, Pause, Play, RotateCcw, SkipForward, StepBack, StepForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { useSqlStore } from "@/stores/sql-store";
import { useSqlT } from "@/hooks/use-sql-t";
import { cn } from "@/lib/utils";

const SPEEDS = [
  { ms: 1200, key: "sql.speed.slow" },
  { ms: 700, key: "sql.speed.normal" },
  { ms: 250, key: "sql.speed.fast" },
] as const;

export const RunBar: React.FC<{ canRun: boolean }> = ({ canRun }) => {
  const { t } = useSqlT();
  const exec = useSqlStore((s) => s.exec);
  const isPlaying = useSqlStore((s) => s.isPlaying);
  const historyLength = useSqlStore((s) => s.history.length);
  const speedMs = useSqlStore((s) => s.speedMs);
  const { play, pause, stepRow, stepClause, stepBack, finish, reset, setSpeed } = useSqlStore.getState();

  const finished = exec?.status === "done" || exec?.status === "error";
  const inProgress = !!exec && !finished;
  const canStep = inProgress || (!exec && canRun);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {isPlaying ? (
        <Button onClick={pause} size="lg" className="min-w-24">
          <Pause />
          {t("sql.pause")}
        </Button>
      ) : (
        <Button onClick={play} size="lg" disabled={!canRun && !inProgress} className="min-w-24">
          <Play />
          {t("sql.run")}
          <Kbd className="ml-1 hidden bg-primary-foreground/20 text-primary-foreground lg:inline-flex">⌘↵</Kbd>
        </Button>
      )}
      <Button variant="outline" size="lg" onClick={stepRow} disabled={!canStep}>
        <StepForward />
        {t("sql.stepRow")}
      </Button>
      <Button variant="outline" size="lg" onClick={stepClause} disabled={!canStep}>
        <SkipForward />
        {t("sql.stepStage")}
      </Button>
      <Button variant="outline" size="lg" onClick={stepBack} disabled={historyLength === 0}>
        <StepBack />
        {t("sql.stepBack")}
      </Button>
      <Button variant="ghost" size="lg" onClick={finish} disabled={!canStep}>
        <FastForward />
        {t("sql.finish")}
      </Button>
      <Button variant="ghost" size="lg" onClick={reset} disabled={!exec}>
        <RotateCcw />
        {t("sql.reset")}
      </Button>

      <div className="ml-auto flex items-center gap-1 rounded-md border border-border bg-muted/40 p-0.5 text-xs">
        <span className="px-1.5 text-[11px] text-muted-foreground">{t("sql.speed")}</span>
        {SPEEDS.map((s) => (
          <button
            key={s.ms}
            type="button"
            onClick={() => setSpeed(s.ms)}
            className={cn(
              "rounded px-2 py-0.5 text-[11px] font-semibold transition-all",
              speedMs === s.ms ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t(s.key)}
          </button>
        ))}
      </div>
    </div>
  );
};
