"use client";

import React from "react";
import { ArrowRight, Check, Info } from "lucide-react";
import { Plan } from "@/lib/sql/compile";
import { ExecState, StageRecord } from "@/lib/sql/step";
import { useSqlStore } from "@/stores/sql-store";
import { useSqlT } from "@/hooks/use-sql-t";
import { cn } from "@/lib/utils";
import { stageDetail, stageKeyword } from "./stage-meta";

/** What flowed into a stage: groups for HAVING and a grouped SELECT, else rows. */
function inputLabel(rec: StageRecord, count: (base: "sql.rowCount" | "sql.groupCount", n: number) => string): string {
  return rec.input.groups
    ? count("sql.groupCount", rec.input.groups.length)
    : count("sql.rowCount", rec.input.rows.length);
}

export const Pipeline: React.FC<{ plan: Plan; exec: ExecState | null; sql: string; shown: number }> = ({
  plan,
  exec,
  sql,
  shown,
}) => {
  const { t, count } = useSqlT();
  const selectStage = useSqlStore((s) => s.selectStage);
  const current = exec ? exec.records.length - 1 : -1;
  const showNote = plan.statement === "select" && plan.stages.length > 2 && plan.stages[0].kind === "from";

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{t("sql.pipeline.title")}</h2>
        {showNote && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Info className="h-3.5 w-3.5 shrink-0" />
            {t("sql.pipeline.note")}
          </span>
        )}
      </div>
      <ol className="flex items-stretch gap-1 overflow-x-auto pb-1">
        {plan.stages.map((stage, i) => {
          const rec = exec?.records[i];
          const state = !rec ? "pending" : rec.done ? "done" : "active";
          const isCurrent = i === current && exec?.status !== "done";
          const failed = exec?.status === "error" && i === current;
          const detail = stageDetail(stage, plan, sql);
          let counts: string | null = null;
          if (rec?.done && rec.output) {
            const out = rec.output.groups && stage.kind !== "select" ? rec.output.groups.length : rec.output.rows.length;
            const outLabel =
              rec.output.groups && stage.kind !== "select"
                ? count("sql.groupCount", out)
                : count("sql.rowCount", out);
            counts = stage.kind === "from" || stage.kind === "values" ? outLabel : `${inputLabel(rec, count)} → ${outLabel}`;
          } else if (rec && rec.units > 1) {
            counts = t("sql.inspect.progress", { cursor: rec.cursor, units: rec.units });
          }

          return (
            <React.Fragment key={i}>
              {i > 0 && (
                <li aria-hidden className="flex items-center">
                  <ArrowRight
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      rec ? "text-primary" : "text-muted-foreground/40"
                    )}
                  />
                </li>
              )}
              <li>
                <button
                  type="button"
                  disabled={!rec}
                  onClick={() => selectStage(i)}
                  className={cn(
                    "flex h-full min-w-28 max-w-60 flex-col gap-0.5 rounded-lg border-2 px-3 py-2 text-left transition-all",
                    state === "pending" && "border-dashed border-border bg-muted/30 text-muted-foreground",
                    state === "done" && "border-border bg-card hover:border-primary/50",
                    state === "active" && "border-primary bg-primary/5",
                    isCurrent && !failed && "shadow-[0_0_0_4px] shadow-primary/15",
                    failed && "border-destructive bg-destructive/5",
                    i === shown && rec && "ring-2 ring-primary ring-offset-2 ring-offset-background"
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                        state === "done" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      )}
                    >
                      {state === "done" ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className="font-mono text-sm font-bold text-sky-700 dark:text-sky-400">
                      {stageKeyword(stage)}
                    </span>
                  </span>
                  <span className="truncate font-mono text-xs" title={detail ?? undefined}>
                    {detail ?? (stage.kind === "group" ? t("sql.pipeline.allRows") : " ")}
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">{counts ?? " "}</span>
                </button>
              </li>
            </React.Fragment>
          );
        })}
      </ol>
    </div>
  );
};
