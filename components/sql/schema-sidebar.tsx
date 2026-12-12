"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { ChevronRight, Database as DatabaseIcon, KeyRound, RotateCcw, Table2, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSqlStore } from "@/stores/sql-store";
import { useSqlT } from "@/hooks/use-sql-t";
import { formatColumnType } from "@/lib/sql/types";
import { SQL_EXAMPLES } from "@/lib/sql/examples";
import { SqlUiKey } from "@/lib/sql/i18n";
import { DataTable } from "./data-table";
import { cn } from "@/lib/utils";

export const SchemaSidebar: React.FC = () => {
  const { t, count } = useSqlT();
  const db = useSqlStore((s) => s.db);
  const sql = useSqlStore((s) => s.sql);
  const running = useSqlStore((s) => s.exec !== null);
  const setSql = useSqlStore((s) => s.setSql);
  const loadExample = useSqlStore((s) => s.loadExample);
  const resetDatabase = useSqlStore((s) => s.resetDatabase);
  const [preview, setPreview] = useState<string | null>(null);

  const insertName = (name: string) => {
    if (running) return;
    const sep = sql.length === 0 || /\s$/.test(sql) ? "" : " ";
    setSql(sql + sep + name);
  };

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col overflow-y-auto border-r border-border bg-card">
      <section className="border-b border-border p-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
            <DatabaseIcon className="h-3.5 w-3.5" />
            {t("sql.db.title")}
          </h2>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              resetDatabase();
              toast.success(t("sql.db.resetDone"));
            }}
          >
            <RotateCcw />
            {t("sql.db.reset")}
          </Button>
        </div>

        <div className="space-y-2">
          {db.tables.map((table) => {
            const open = preview === table.name;
            return (
              <div key={table.name} className="rounded-lg border border-border bg-background">
                <div className="flex items-center gap-1 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => setPreview(open ? null : table.name)}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    title={t("sql.db.preview")}
                    aria-expanded={open}
                  >
                    <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-90")} />
                  </button>
                  <Table2 className="h-3.5 w-3.5 text-primary" />
                  <button
                    type="button"
                    onClick={() => insertName(table.name)}
                    className="font-mono text-sm font-semibold hover:text-primary"
                    title={t("sql.db.insertName")}
                  >
                    {table.name}
                  </button>
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    {count("sql.rowCount", table.rows.length)}
                  </span>
                </div>
                <ul className="border-t border-border/60 px-2 py-1.5">
                  {table.columns.map((c) => (
                    <li key={c.name} className="flex items-center gap-1.5 py-0.5 font-mono text-xs">
                      {c.primaryKey ? (
                        <KeyRound className="h-3 w-3 text-amber-500" aria-label={t("sql.db.primaryKey")} />
                      ) : (
                        <span className="w-3" />
                      )}
                      <button
                        type="button"
                        onClick={() => insertName(c.name)}
                        className="hover:text-primary"
                        title={t("sql.db.insertName")}
                      >
                        {c.name}
                      </button>
                      <span className="ml-auto text-[10px] text-muted-foreground">
                        {formatColumnType(c.type)}
                        {c.notNull && !c.primaryKey ? " NOT NULL" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                {open && (
                  <div className="border-t border-border/60 p-1.5">
                    <DataTable
                      compact
                      className="max-h-64"
                      columns={table.columns.map((c) => c.name)}
                      rows={table.rows.map((r) => ({ id: r.id, cells: r.cells }))}
                      emptyText={t("sql.empty")}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="p-3">
        <h2 className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
          <BookOpen className="h-3.5 w-3.5" />
          {t("sql.examples.title")}
        </h2>
        <ol className="space-y-0.5">
          {SQL_EXAMPLES.map((ex, i) => (
            <li key={ex.id}>
              <button
                type="button"
                onClick={() => loadExample(ex.sql)}
                className={cn(
                  "flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                  sql === ex.sql && "bg-primary/10 font-semibold text-primary"
                )}
              >
                <span className="w-4 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums">{i + 1}</span>
                {t(`sql.example.${ex.id}` as SqlUiKey)}
              </button>
            </li>
          ))}
        </ol>
      </section>
    </aside>
  );
};
