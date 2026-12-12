"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Database as DatabaseIcon, Lock } from "lucide-react";
import { compile } from "@/lib/sql/compile";
import { useSqlStore } from "@/stores/sql-store";
import { useSqlPersistence, useSqlRunner } from "@/hooks/use-sql-runner";
import { useSqlT } from "@/hooks/use-sql-t";
import { LocaleToggle } from "@/components/editor/locale-toggle";
import { ThemeToggle } from "@/components/editor/theme-toggle";
import { cn } from "@/lib/utils";
import { SchemaSidebar } from "./schema-sidebar";
import { SqlEditor } from "./sql-editor";
import { RunBar } from "./run-bar";
import { Pipeline } from "./pipeline";
import { StageInspector } from "./stage-inspector";
import { ResultPanel } from "./result-panel";

export const SqlShell: React.FC = () => {
  const { t, msg } = useSqlT();
  useSqlRunner();
  useSqlPersistence();

  const sql = useSqlStore((s) => s.sql);
  const db = useSqlStore((s) => s.db);
  const exec = useSqlStore((s) => s.exec);
  const runPlan = useSqlStore((s) => s.plan);
  const selectedStage = useSqlStore((s) => s.selectedStage);
  const setSql = useSqlStore((s) => s.setSql);
  const play = useSqlStore((s) => s.play);

  // Live checks while editing, before anything runs.
  const compiled = useMemo(() => compile(sql, db), [sql, db]);
  const plan = exec ? runPlan : compiled.ok ? compiled.plan : null;

  const current = exec ? exec.records.length - 1 : -1;
  const shown = selectedStage ?? current;
  const activeSpan = exec && plan && shown >= 0 ? (plan.stages[shown]?.span ?? null) : null;
  const errorSpan = !exec && !compiled.ok ? (compiled.error.span ?? null) : null;

  let status: React.ReactNode;
  if (exec) {
    status = (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5" />
        {t("sql.editor.locked")}
      </p>
    );
  } else if (!compiled.ok) {
    const m = msg(compiled.error);
    status = (
      <div className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
        <p>
          <span className="font-semibold text-destructive">{m.message}</span>{" "}
          <span className="text-foreground/80">{m.hint}</span>
        </p>
      </div>
    );
  } else if (compiled.plan.warnings.length > 0) {
    const m = msg(compiled.plan.warnings[0]);
    status = (
      <div className="flex gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p>
          <span className="font-semibold text-amber-700 dark:text-amber-400">
            {t("sql.warning.title")}: {m.message}
          </span>{" "}
          <span className="text-foreground/80">{m.hint}</span>
        </p>
      </div>
    );
  } else {
    status = (
      <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {t("sql.editor.ok")}
      </p>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
        <DatabaseIcon className="h-5 w-5 text-primary" />
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="text-sm font-bold">{t("sql.title")}</h1>
          <span className="hidden truncate text-xs text-muted-foreground md:inline">{t("sql.subtitle")}</span>
        </div>
        <nav className="ml-4 flex items-center gap-0.5 rounded-md border border-border bg-muted/40 p-0.5 text-xs">
          <Link
            href="/"
            className="rounded px-2.5 py-0.5 font-semibold text-muted-foreground transition-all hover:text-foreground"
          >
            {t("sql.nav.flowchart")}
          </Link>
          <span className={cn("rounded bg-card px-2.5 py-0.5 font-semibold text-foreground shadow-sm")} aria-current="page">
            {t("sql.nav.sql")}
          </span>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LocaleToggle />
          <ThemeToggle />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <SchemaSidebar />

        <main className="flex min-w-0 flex-1 flex-col">
          <div className="shrink-0 space-y-2 border-b border-border bg-card/50 p-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{t("sql.editor.title")}</h2>
            </div>
            <div className="h-36">
              <SqlEditor
                value={sql}
                onChange={setSql}
                readOnly={!!exec}
                activeSpan={activeSpan}
                errorSpan={errorSpan}
                placeholder={t("sql.editor.placeholder")}
                onRun={play}
              />
            </div>
            {status}
            <RunBar canRun={compiled.ok} />
          </div>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
            {plan && <Pipeline plan={plan} exec={exec} sql={sql} shown={shown} />}
            {plan && <StageInspector plan={plan} exec={exec} index={shown} />}
            <ResultPanel plan={plan} exec={exec} />
          </div>
        </main>
      </div>
    </div>
  );
};
