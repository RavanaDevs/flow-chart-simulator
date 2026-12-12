"use client";

import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Plan } from "@/lib/sql/compile";
import { ExecState } from "@/lib/sql/step";
import { useSqlT } from "@/hooks/use-sql-t";
import { DataTable } from "./data-table";

export const ResultPanel: React.FC<{ plan: Plan | null; exec: ExecState | null }> = ({ plan, exec }) => {
  const { t, msg, count } = useSqlT();

  let body: React.ReactNode;
  if (!exec || !plan || exec.status === "ready" || exec.status === "running") {
    body = <p className="py-3 text-sm text-muted-foreground">{t("sql.result.empty")}</p>;
  } else if (exec.status === "error" && exec.error) {
    const m = msg(exec.error);
    body = (
      <div className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
        <div>
          <p className="font-semibold text-destructive">
            {t("sql.error.title")}: {m.message}
          </p>
          <p className="text-foreground/80">{m.hint}</p>
        </div>
      </div>
    );
  } else if (exec.result) {
    const isSelect = plan.statement === "select";
    body = (
      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4" />
          {isSelect
            ? count("sql.result.rowsInSet", exec.result.rows.length)
            : count("sql.result.affected", exec.affected ?? 0)}
          {exec.matched !== null && (
            <span className="font-normal text-muted-foreground">
              {t("sql.result.matched", { matched: exec.matched, changed: exec.affected ?? 0 })}
            </span>
          )}
        </p>
        {!isSelect && <p className="text-xs text-muted-foreground">{t("sql.result.saved")}</p>}
        <DataTable
          columns={exec.result.columns.map((c) => c.name)}
          rows={exec.result.rows.map((r) => ({ id: r.id, cells: r.cells, className: "animate-in fade-in-0" }))}
          emptyText={t("sql.empty")}
        />
      </div>
    );
  }

  return (
    <section className="space-y-1.5">
      <h2 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{t("sql.result.title")}</h2>
      {body}
    </section>
  );
};
