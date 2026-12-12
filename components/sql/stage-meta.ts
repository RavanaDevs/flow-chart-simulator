import { Expr } from "@/lib/sql/ast";
import { Plan, Stage } from "@/lib/sql/compile";
import { SqlUiKey } from "@/lib/sql/i18n";

/** The SQL keyword shown on a stage chip. Keywords are never translated. */
export function stageKeyword(stage: Stage): string {
  switch (stage.kind) {
    case "from":
      return "FROM";
    case "where":
      return "WHERE";
    case "group":
      return stage.implicit ? "GROUP" : "GROUP BY";
    case "having":
      return "HAVING";
    case "select":
      return "SELECT";
    case "distinct":
      return "DISTINCT";
    case "order":
      return "ORDER BY";
    case "limit":
      return "LIMIT";
    case "values":
      return "VALUES";
    case "insert":
      return "INSERT INTO";
    case "update":
      return "SET";
    case "delete":
      return "DELETE";
  }
}

/** The rest of the clause, as the student wrote it. */
export function stageDetail(stage: Stage, plan: Plan, sql: string): string | null {
  switch (stage.kind) {
    case "from":
    case "insert":
    case "delete":
      return plan.table;
    case "group":
      if (stage.implicit) return null;
      break;
    case "distinct":
      return null;
    case "values":
      return stage.rows.length > 1 ? `(…) × ${stage.rows.length}` : sql.slice(stage.rows[0].span.start, stage.rows[0].span.end);
  }
  const text = sql.slice(stage.span.start, stage.span.end).replace(/\s+/g, " ").trim();
  const kw = stageKeyword(stage);
  const rest = text.toUpperCase().startsWith(kw) ? text.slice(kw.length).trim() : text;
  return rest.replace(/^DISTINCT\s+/i, "") || null;
}

export function stageDescriptionKey(stage: Stage): SqlUiKey {
  if (stage.kind === "group" && stage.implicit) return "sql.stage.groupAll";
  if (stage.kind === "select" && stage.grouped) return "sql.stage.selectGrouped";
  return `sql.stage.${stage.kind}` as SqlUiKey;
}

/** Full class strings so Tailwind can see them. */
export const GROUP_COLORS = [
  { dot: "bg-sky-500", soft: "bg-sky-500/10", border: "border-sky-500/50", text: "text-sky-700 dark:text-sky-300" },
  { dot: "bg-violet-500", soft: "bg-violet-500/10", border: "border-violet-500/50", text: "text-violet-700 dark:text-violet-300" },
  { dot: "bg-amber-500", soft: "bg-amber-500/10", border: "border-amber-500/50", text: "text-amber-700 dark:text-amber-300" },
  { dot: "bg-emerald-500", soft: "bg-emerald-500/10", border: "border-emerald-500/50", text: "text-emerald-700 dark:text-emerald-300" },
  { dot: "bg-rose-500", soft: "bg-rose-500/10", border: "border-rose-500/50", text: "text-rose-700 dark:text-rose-300" },
  { dot: "bg-teal-500", soft: "bg-teal-500/10", border: "border-teal-500/50", text: "text-teal-700 dark:text-teal-300" },
  { dot: "bg-orange-500", soft: "bg-orange-500/10", border: "border-orange-500/50", text: "text-orange-700 dark:text-orange-300" },
  { dot: "bg-fuchsia-500", soft: "bg-fuchsia-500/10", border: "border-fuchsia-500/50", text: "text-fuchsia-700 dark:text-fuchsia-300" },
];

export function groupColor(groupId: string) {
  const n = Number(groupId.replace(/\D/g, "")) || 1;
  return GROUP_COLORS[(n - 1) % GROUP_COLORS.length];
}

/** Lower-cased names of every column an expression reads. */
export function referencedColumns(exprs: Expr[]): Set<string> {
  const names = new Set<string>();
  const walk = (e: Expr) => {
    switch (e.k) {
      case "col":
        names.add(e.name.toLowerCase());
        return;
      case "unary":
      case "isnull":
        walk(e.e);
        return;
      case "bin":
        walk(e.l);
        walk(e.r);
        return;
      case "between":
        [e.e, e.lo, e.hi].forEach(walk);
        return;
      case "in":
        [e.e, ...e.list].forEach(walk);
        return;
      case "call":
        e.args.forEach(walk);
        return;
      default:
        return;
    }
  };
  exprs.forEach(walk);
  return names;
}
