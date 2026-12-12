"use client";

import React from "react";
import { AlertTriangle, Check, CircleHelp, Pencil, Plus, Trash2, X } from "lucide-react";
import { Plan, Stage } from "@/lib/sql/compile";
import { formatLiteral, Group, printExpr, TriBool } from "@/lib/sql/eval";
import { ExecState, StageRecord } from "@/lib/sql/step";
import { SqlValue } from "@/lib/sql/types";
import { useSqlT } from "@/hooks/use-sql-t";
import { cn } from "@/lib/utils";
import { Cell, DataTable, TableRowView } from "./data-table";
import { groupColor, referencedColumns, stageDescriptionKey, stageKeyword } from "./stage-meta";

type ViewProps = {
  plan: Plan;
  exec: ExecState;
  stage: Stage;
  rec: StageRecord;
  errorRowId: string | null;
};

// ── Small building blocks ───────────────────────────────────────────────

const Panel: React.FC<{ title: string; extra?: React.ReactNode; children: React.ReactNode; className?: string }> = ({
  title,
  extra,
  children,
  className,
}) => (
  <section className={cn("flex min-w-0 flex-col gap-1.5", className)}>
    <header className="flex items-baseline gap-2">
      <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {extra && <span className="text-xs text-muted-foreground">{extra}</span>}
    </header>
    {children}
  </section>
);

const VerdictIcon: React.FC<{ v: TriBool | undefined; inline?: boolean }> = ({ v, inline }) => {
  if (v === undefined) return null;
  const cls = cn("h-4 w-4 shrink-0", !inline && "mx-auto");
  if (v === true) return <Check className={cn(cls, "text-emerald-600")} strokeWidth={3} />;
  if (v === false) return <X className={cn(cls, "text-destructive")} strokeWidth={3} />;
  return <CircleHelp className={cn(cls, "text-muted-foreground")} />;
};

function verdictClass(v: TriBool | undefined): string | undefined {
  if (v === true) return "bg-emerald-500/10";
  if (v === false) return "opacity-40 [&_td]:line-through [&_td]:decoration-destructive/50";
  if (v === null) return "opacity-40 bg-muted/60";
  return undefined;
}

const Working: React.FC<{ lines: string[] | undefined; verdict: TriBool | undefined }> = ({ lines, verdict }) => {
  const { t } = useSqlT();
  if (!lines) return null;
  const label = verdict === true ? "sql.verdict.true" : verdict === false ? "sql.verdict.false" : "sql.verdict.null";
  return (
    <div
      className={cn(
        "rounded-lg border-2 p-3 animate-in fade-in-0 slide-in-from-top-1",
        verdict === true && "border-emerald-500/50 bg-emerald-500/5",
        verdict === false && "border-destructive/40 bg-destructive/5",
        verdict === null && "border-border bg-muted/40"
      )}
    >
      <div className="mb-1.5 text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
        {t("sql.inspect.working")}
      </div>
      <ol className="space-y-1 font-mono text-sm">
        {lines.map((line, i) => (
          <li key={i} className={cn("flex gap-2", i === lines.length - 1 && "font-bold")}>
            <span className="w-4 shrink-0 text-muted-foreground">{i === 0 ? "" : "→"}</span>
            <span className="break-all">{line}</span>
          </li>
        ))}
      </ol>
      <div
        className={cn(
          "mt-2 flex items-center gap-1.5 text-sm font-semibold",
          verdict === true && "text-emerald-700 dark:text-emerald-400",
          verdict === false && "text-destructive",
          verdict === null && "text-muted-foreground"
        )}
      >
        <VerdictIcon v={verdict} inline />
        {t(label)}
      </div>
    </div>
  );
};

function groupHeading(stage: Stage | undefined, group: Group, allRows: string): string {
  if (!stage || stage.kind !== "group" || stage.implicit || group.key.length === 0) return allRows;
  return stage.keys.map((k, i) => `${printExpr(k)} = ${formatLiteral(group.key[i])}`).join(", ");
}

const GroupCard: React.FC<{
  group: Group;
  heading: string;
  columns: string[];
  verdict?: TriBool;
  focused?: boolean;
  showRows?: boolean;
}> = ({ group, heading, columns, verdict, focused, showRows = true }) => {
  const { count } = useSqlT();
  const color = groupColor(group.id);
  return (
    <div
      className={cn(
        "rounded-lg border-2 p-2 transition-all duration-300",
        color.border,
        color.soft,
        focused && "shadow-[0_0_0_3px] shadow-primary/40",
        verdict === false && "opacity-40",
        verdict === null && "opacity-40 grayscale"
      )}
    >
      <div className="flex items-center gap-2">
        <span className={cn("h-2.5 w-2.5 rounded-full", color.dot)} />
        <span className={cn("font-mono text-sm font-bold", color.text)}>{heading}</span>
        <span className="ml-auto text-xs text-muted-foreground">{count("sql.rowCount", group.rows.length)}</span>
        {verdict !== undefined && <VerdictIcon v={verdict} inline />}
      </div>
      {showRows && group.rows.length > 0 && (
        <DataTable
          compact
          className="mt-1.5 max-h-40"
          columns={columns}
          rows={group.rows.map((r) => ({ id: r.id, cells: r.cells, className: "animate-in fade-in-0 slide-in-from-left-2" }))}
        />
      )}
    </div>
  );
};

const groupStageOf = (plan: Plan) => plan.stages.find((s) => s.kind === "group");

// ── One view per stage kind ─────────────────────────────────────────────

const FilterView: React.FC<ViewProps> = ({ rec, errorRowId }) => {
  const { t, count } = useSqlT();
  const columns = rec.input.columns.map((c) => c.name);
  const kept = rec.output?.rows ?? rec.input.rows.filter((r) => rec.verdicts[r.id] === true);
  const focus = rec.focusId;
  const rows: TableRowView[] = rec.input.rows.map((r) => ({
    id: r.id,
    cells: r.cells,
    lead: <VerdictIcon v={rec.verdicts[r.id]} />,
    focused: r.id === focus || r.id === errorRowId,
    className: r.id === errorRowId ? "bg-destructive/10" : verdictClass(rec.verdicts[r.id]),
  }));

  return (
    <div className="grid content-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {focus && (
        <div className="min-w-0 xl:col-start-2 xl:row-start-1">
          <Working lines={rec.explanations[focus]} verdict={rec.verdicts[focus]} />
        </div>
      )}
      <Panel
        className="xl:col-start-1 xl:row-span-2 xl:row-start-1"
        title={t("sql.inspect.in")}
        extra={count("sql.rowCount", rec.input.rows.length)}
      >
        <DataTable withLead columns={columns} rows={rows} emptyText={t("sql.empty")} />
      </Panel>
      <Panel className="xl:col-start-2" title={t("sql.inspect.out")} extra={count("sql.rowCount", kept.length)}>
        <DataTable
          columns={columns}
          rows={kept.map((r) => ({ id: r.id, cells: r.cells, className: "animate-in fade-in-0 slide-in-from-left-3" }))}
          emptyText={t("sql.empty")}
        />
      </Panel>
    </div>
  );
};

const GroupView: React.FC<ViewProps> = ({ stage, rec, errorRowId }) => {
  const { t, count } = useSqlT();
  const columns = rec.input.columns.map((c) => c.name);
  const groups = rec.output?.groups ?? rec.groups;
  const allRows = t("sql.pipeline.allRows");
  const rows: TableRowView[] = rec.input.rows.map((r) => {
    const g = rec.assign[r.id];
    return {
      id: r.id,
      cells: r.cells,
      lead: g ? <span className={cn("mx-auto block h-2.5 w-2.5 rounded-full", groupColor(g).dot)} /> : null,
      focused: r.id === rec.focusId || r.id === errorRowId,
      className: g ? groupColor(g).soft : undefined,
    };
  });
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel title={t("sql.inspect.in")} extra={count("sql.rowCount", rec.input.rows.length)}>
        <DataTable withLead columns={columns} rows={rows} emptyText={t("sql.empty")} />
      </Panel>
      <Panel title={t("sql.inspect.groups")} extra={count("sql.groupCount", groups.length)}>
        <div className="space-y-2">
          {groups.map((g) => (
            <GroupCard
              key={g.id}
              group={g}
              heading={groupHeading(stage, g, allRows)}
              columns={columns}
              focused={rec.focusId !== null && rec.assign[rec.focusId] === g.id}
            />
          ))}
        </div>
      </Panel>
    </div>
  );
};

const HavingView: React.FC<ViewProps> = ({ plan, rec, errorRowId }) => {
  const { t, count } = useSqlT();
  const columns = rec.input.columns.map((c) => c.name);
  const groups = rec.input.groups ?? [];
  const kept = groups.filter((g) => rec.verdicts[g.id] === true);
  const allRows = t("sql.pipeline.allRows");
  const gs = groupStageOf(plan);
  return (
    <div className="grid content-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {rec.focusId && (
        <div className="min-w-0 xl:col-start-2 xl:row-start-1">
          <Working lines={rec.explanations[rec.focusId]} verdict={rec.verdicts[rec.focusId]} />
        </div>
      )}
      <Panel
        className="xl:col-start-1 xl:row-span-2 xl:row-start-1"
        title={t("sql.inspect.groups")}
        extra={count("sql.groupCount", groups.length)}
      >
        <div className="space-y-2">
          {groups.map((g) => (
            <GroupCard
              key={g.id}
              group={g}
              heading={groupHeading(gs, g, allRows)}
              columns={columns}
              verdict={rec.verdicts[g.id]}
              focused={g.id === rec.focusId || g.id === errorRowId}
              showRows={false}
            />
          ))}
        </div>
      </Panel>
      <Panel className="xl:col-start-2" title={t("sql.inspect.out")} extra={count("sql.groupCount", kept.length)}>
        <div className="space-y-2">
          {kept.map((g) => (
            <GroupCard key={g.id} group={g} heading={groupHeading(gs, g, allRows)} columns={columns} showRows={false} />
          ))}
        </div>
      </Panel>
    </div>
  );
};

const SelectView: React.FC<ViewProps> = ({ plan, stage, rec, errorRowId }) => {
  const { t, count } = useSqlT();
  if (stage.kind !== "select") return null;
  const columns = rec.input.columns.map((c) => c.name);
  const outColumns = stage.items.map((i) => i.label);
  const produced = rec.output?.rows ?? rec.produced;
  const used = referencedColumns(stage.items.map((i) => i.expr));
  const dim = new Set(columns.map((c, i) => (used.has(c.toLowerCase()) ? -1 : i)).filter((i) => i >= 0));
  const allRows = t("sql.pipeline.allRows");
  const gs = groupStageOf(plan);
  const focusOut = rec.focusId ? `out:${rec.focusId}` : null;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {stage.grouped ? (
        <Panel title={t("sql.inspect.groups")} extra={count("sql.groupCount", rec.input.groups?.length ?? 0)}>
          <div className="space-y-2">
            {(rec.input.groups ?? []).map((g) => (
              <GroupCard
                key={g.id}
                group={g}
                heading={groupHeading(gs, g, allRows)}
                columns={columns}
                focused={g.id === rec.focusId || g.id === errorRowId}
                showRows={false}
              />
            ))}
          </div>
        </Panel>
      ) : (
        <Panel
          title={t("sql.inspect.in")}
          extra={
            dim.size > 0 && columns.length > 0
              ? `${count("sql.rowCount", rec.input.rows.length)} · ${t("sql.inspect.notSelected")}: ${[...dim].map((i) => columns[i]).join(", ")}`
              : count("sql.rowCount", rec.input.rows.length)
          }
        >
          {columns.length > 0 && (
            <DataTable
              columns={columns}
              dimColumns={dim}
              rows={rec.input.rows.map((r) => ({
                id: r.id,
                cells: r.cells,
                focused: r.id === rec.focusId || r.id === errorRowId,
                className: cn(
                  r.id === errorRowId && "bg-destructive/10",
                  produced.some((p) => p.id === `out:${r.id}`) && "bg-primary/5"
                ),
              }))}
              emptyText={t("sql.empty")}
            />
          )}
        </Panel>
      )}
      <Panel title={t("sql.inspect.out")} extra={count("sql.rowCount", produced.length)}>
        <DataTable
          columns={outColumns}
          rows={produced.map((r) => ({
            id: r.id,
            cells: r.cells,
            focused: r.id === focusOut,
            className: "animate-in fade-in-0 slide-in-from-left-3",
          }))}
          emptyText={t("sql.empty")}
        />
      </Panel>
    </div>
  );
};

const BeforeAfterView: React.FC<ViewProps> = ({ stage, rec }) => {
  const { t, count } = useSqlT();
  const columns = rec.input.columns.map((c) => c.name);
  const out = rec.output?.rows ?? [];
  const outIds = new Set(out.map((r) => r.id));
  let fade = (_i: number, id: string) => !outIds.has(id);
  if (stage.kind === "order") fade = () => false;
  if (stage.kind === "limit") fade = (i) => i < stage.offset || i >= stage.offset + stage.count;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel title={t("sql.inspect.in")} extra={count("sql.rowCount", rec.input.rows.length)}>
        <DataTable
          columns={columns}
          rows={rec.input.rows.map((r, i) => ({
            id: r.id,
            cells: r.cells,
            className: cn(
              rec.done && fade(i, r.id) && "opacity-35 [&_td]:line-through",
              stage.kind === "limit" && rec.done && i === stage.offset + stage.count && "border-t-2 border-t-destructive"
            ),
          }))}
          emptyText={t("sql.empty")}
        />
      </Panel>
      <Panel title={t("sql.inspect.out")} extra={count("sql.rowCount", out.length)}>
        <DataTable
          columns={columns}
          rows={out.map((r) => ({ id: r.id, cells: r.cells, className: "animate-in fade-in-0 slide-in-from-left-3" }))}
          emptyText={t("sql.empty")}
        />
      </Panel>
    </div>
  );
};

const TableView: React.FC<{ title: string; columns: string[]; rows: TableRowView[]; withLead?: boolean }> = ({
  title,
  columns,
  rows,
  withLead,
}) => {
  const { t, count } = useSqlT();
  return (
    <Panel title={title} extra={count("sql.rowCount", rows.length)}>
      <DataTable withLead={withLead} columns={columns} rows={rows} emptyText={t("sql.empty")} />
    </Panel>
  );
};

const Badge: React.FC<{ tone: "add" | "change" | "same" | "delete"; children: React.ReactNode }> = ({ tone, children }) => (
  <span
    className={cn(
      "mx-auto flex h-5 w-5 items-center justify-center rounded-full",
      tone === "add" && "bg-emerald-500 text-white",
      tone === "change" && "bg-amber-500 text-white",
      tone === "same" && "bg-muted text-muted-foreground",
      tone === "delete" && "bg-destructive text-white"
    )}
  >
    {children}
  </span>
);

const DmlView: React.FC<ViewProps> = ({ plan, exec, stage, rec, errorRowId }) => {
  const { t } = useSqlT();
  const columns = plan.columns.map((c) => c.name);
  const title = t("sql.inspect.table", { table: plan.table ?? "" });

  if (stage.kind === "values") {
    return (
      <TableView
        title={t("sql.inspect.newRows")}
        columns={columns}
        rows={(rec.output?.rows ?? []).map((r) => ({ id: r.id, cells: r.cells, className: "bg-emerald-500/10" }))}
      />
    );
  }

  if (stage.kind === "insert") {
    const added = new Set(rec.produced.map((r) => r.id));
    return (
      <TableView
        withLead
        title={title}
        columns={columns}
        rows={rec.working.map((r) => ({
          id: r.id,
          cells: r.cells,
          focused: r.id === rec.focusId,
          lead: added.has(r.id) ? <Badge tone="add"><Plus className="h-3 w-3" strokeWidth={3} /></Badge> : null,
          className: added.has(r.id) ? "bg-emerald-500/10 animate-in fade-in-0 slide-in-from-top-2" : undefined,
        }))}
      />
    );
  }

  const matched = new Set(rec.input.rows.map((r) => r.id));

  if (stage.kind === "update") {
    return (
      <TableView
        withLead
        title={title}
        columns={columns}
        rows={rec.working.map((r) => {
          const changes = rec.changes[r.id];
          const byCol = new Map((changes ?? []).map((c) => [c.col, c.before] as [number, SqlValue]));
          return {
            id: r.id,
            cells: r.cells,
            focused: r.id === rec.focusId || r.id === errorRowId,
            lead: changes ? (
              changes.length > 0 ? (
                <Badge tone="change"><Pencil className="h-3 w-3" strokeWidth={3} /></Badge>
              ) : (
                <Badge tone="same">=</Badge>
              )
            ) : matched.has(r.id) ? (
              <span className="mx-auto block h-2.5 w-2.5 rounded-full border-2 border-amber-500" />
            ) : null,
            className: cn(
              matched.has(r.id) ? "bg-amber-500/5" : "opacity-50",
              r.id === errorRowId && "bg-destructive/10"
            ),
            renderCell: (i, v) =>
              byCol.has(i) ? (
                <span className="rounded bg-amber-400/30 px-1 animate-in fade-in-0">
                  <s className="mr-1 text-muted-foreground"><Cell value={byCol.get(i)!} /></s>→ <b><Cell value={v} /></b>
                </span>
              ) : (
                <Cell value={v} />
              ),
          };
        })}
      />
    );
  }

  // DELETE: show the table as it was, striking out rows as they go.
  const original = exec.records[0]?.output?.rows ?? rec.working;
  const removed = new Set(rec.removed);
  return (
    <TableView
      withLead
      title={title}
      columns={columns}
      rows={original.map((r) => ({
        id: r.id,
        cells: r.cells,
        focused: r.id === rec.focusId,
        lead: removed.has(r.id) ? (
          <Badge tone="delete"><Trash2 className="h-3 w-3" /></Badge>
        ) : matched.has(r.id) ? (
          <span className="mx-auto block h-2.5 w-2.5 rounded-full border-2 border-destructive" />
        ) : null,
        className: removed.has(r.id)
          ? "bg-destructive/10 opacity-50 [&_td]:line-through"
          : matched.has(r.id)
            ? "bg-destructive/5"
            : undefined,
      }))}
    />
  );
};

const FromView: React.FC<ViewProps> = ({ plan, rec }) => {
  const { t } = useSqlT();
  return (
    <TableView
      title={t("sql.inspect.table", { table: plan.table ?? "" })}
      columns={rec.input.columns.map((c) => c.name)}
      rows={rec.input.rows.map((r) => ({ id: r.id, cells: r.cells, className: "animate-in fade-in-0" }))}
    />
  );
};

// ── Inspector ───────────────────────────────────────────────────────────

export const StageInspector: React.FC<{ plan: Plan; exec: ExecState | null; index: number }> = ({
  plan,
  exec,
  index,
}) => {
  const { t, msg } = useSqlT();
  const rec = exec?.records[index];
  const stage = plan.stages[index];

  if (!exec || !rec || !stage) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border-2 border-dashed border-border text-sm text-muted-foreground">
        {t("sql.inspect.idle")}
      </div>
    );
  }

  const isErrorStage = exec.status === "error" && index === exec.records.length - 1;
  const errorRowId = isErrorStage ? (exec.error?.rowId ?? null) : null;
  const props: ViewProps = { plan, exec, stage, rec, errorRowId };

  let view: React.ReactNode;
  switch (stage.kind) {
    case "from":
      view = <FromView {...props} />;
      break;
    case "where":
      view = <FilterView {...props} />;
      break;
    case "group":
      view = <GroupView {...props} />;
      break;
    case "having":
      view = <HavingView {...props} />;
      break;
    case "select":
      view = <SelectView {...props} />;
      break;
    case "distinct":
    case "order":
    case "limit":
      view = <BeforeAfterView {...props} />;
      break;
    default:
      view = <DmlView {...props} />;
  }

  const error = isErrorStage && exec.error ? msg(exec.error) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-mono text-lg font-bold text-sky-700 dark:text-sky-400">{stageKeyword(stage)}</span>
        <span className="text-sm text-foreground/80">{t(stageDescriptionKey(stage))}</span>
        {rec.units > 1 && (
          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
            {t("sql.inspect.progress", { cursor: rec.cursor, units: rec.units })}
          </span>
        )}
      </div>
      {error && (
        <div className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold text-destructive">
              {error.message}
              {errorRowId && <span className="ml-1 font-normal text-destructive/80">({t("sql.error.atRow")})</span>}
            </p>
            <p className="text-foreground/80">{error.hint}</p>
          </div>
        </div>
      )}
      {view}
    </div>
  );
};
