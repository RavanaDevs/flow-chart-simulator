import { suggestNearestVariable } from "../errors/suggest";
import { AGGREGATES, Expr, SelectStmt, Statement } from "./ast";
import { fail, SqlError, SqlFailure, SqlWarning } from "./errors";
import { Column, columnIndex } from "./eval";
import { parse } from "./parser";
import { ColumnDef, Database, findTable, Span, Table } from "./types";

/**
 * Turns SQL text into a Plan: the query's clauses in the order MySQL actually
 * runs them. Every check that does not depend on row data happens here, so a
 * student sees "unknown column" before pressing Run, not halfway through.
 */

export type SelectOutput = { expr: Expr; label: string };

export type Stage =
  | { kind: "from"; span: Span }
  | { kind: "where"; cond: Expr; span: Span }
  | { kind: "group"; keys: Expr[]; implicit: boolean; span: Span }
  | { kind: "having"; cond: Expr; span: Span }
  | { kind: "select"; items: SelectOutput[]; grouped: boolean; span: Span }
  | { kind: "distinct"; span: Span }
  | { kind: "order"; keys: { expr: Expr; desc: boolean }[]; span: Span }
  | { kind: "limit"; count: number; offset: number; span: Span }
  | { kind: "values"; columns: number[]; rows: { values: Expr[]; span: Span }[]; span: Span }
  | { kind: "insert"; span: Span }
  | { kind: "update"; sets: { column: number; expr: Expr }[]; span: Span }
  | { kind: "delete"; span: Span };

export type StageKind = Stage["kind"];

export type Plan = {
  statement: Statement["k"];
  /** Canonical table name, or null for `SELECT 1 + 1`. */
  table: string | null;
  /** Columns of the source table, as seen by expressions. */
  columns: Column[];
  /** Definitions of those columns, for INSERT / UPDATE type checks. */
  columnDefs: ColumnDef[];
  stages: Stage[];
  warnings: SqlWarning[];
};

export type CompileResult =
  | { ok: true; plan: Plan }
  | { ok: false; error: SqlError };

const SCALARS: Record<string, [min: number, max: number]> = {
  ROUND: [1, 2],
  UPPER: [1, 1],
  LOWER: [1, 1],
  LENGTH: [1, 1],
  CHAR_LENGTH: [1, 1],
  CONCAT: [1, Infinity],
};

export function compile(src: string, db: Database): CompileResult {
  const parsed = parse(src);
  if (!parsed.ok) return parsed;
  try {
    const plan = compileStatement(parsed.stmt, parsed.tableAlias, src, db);
    return { ok: true, plan };
  } catch (e) {
    if (e instanceof SqlFailure) return { ok: false, error: e.error };
    throw e;
  }
}

function compileStatement(stmt: Statement, alias: string | undefined, src: string, db: Database): Plan {
  switch (stmt.k) {
    case "select":
      return compileSelect(stmt, alias, src, db);
    case "insert": {
      const table = lookupTable(db, stmt.table.name, stmt.table.span);
      const ctx = context(table, undefined);
      let indexes: number[];
      if (stmt.columns) {
        indexes = [];
        for (const c of stmt.columns) {
          const idx = columnIndex(ctx.columns, c.name);
          if (idx === -1) unknownColumn(c.name, table, c.span);
          if (indexes.includes(idx)) {
            fail({ code: "SQL_DUPLICATE_COLUMN", params: { name: c.name }, span: c.span });
          }
          indexes.push(idx);
        }
      } else {
        indexes = table.columns.map((_, i) => i);
      }

      stmt.rows.forEach((row, i) => {
        if (row.values.length !== indexes.length) {
          fail({
            code: "SQL_COLUMN_COUNT_MISMATCH",
            params: { expected: indexes.length, found: row.values.length, row: i + 1 },
            span: row.span,
          });
        }
        // VALUES can't read columns — check against an empty column list.
        const valuesCtx: Ctx = { ...ctx, columns: [] };
        row.values.forEach((v) => check(v, valuesCtx, "values"));
      });

      table.columns.forEach((col, i) => {
        if (!indexes.includes(i) && col.notNull && !col.autoIncrement) {
          fail({ code: "SQL_NO_DEFAULT_VALUE", params: { column: col.name }, span: stmt.table.span });
        }
      });

      return {
        statement: "insert",
        table: table.name,
        columns: ctx.columns,
        columnDefs: table.columns,
        stages: [
          { kind: "values", columns: indexes, rows: stmt.rows, span: stmt.valuesSpan },
          { kind: "insert", span: { start: stmt.span.start, end: stmt.table.span.end } },
        ],
        warnings: [],
      };
    }
    case "update": {
      const table = lookupTable(db, stmt.table.name, stmt.table.span);
      const ctx = context(table, undefined);
      const sets = stmt.sets.map((s) => {
        const idx = columnIndex(ctx.columns, s.column.name);
        if (idx === -1) unknownColumn(s.column.name, table, s.column.span);
        check(s.e, ctx, "set");
        return { column: idx, expr: s.e };
      });
      const stages: Stage[] = [{ kind: "from", span: { start: stmt.span.start, end: stmt.table.span.end } }];
      if (stmt.where) {
        check(stmt.where.cond, ctx, "where");
        stages.push({ kind: "where", cond: stmt.where.cond, span: stmt.where.span });
      }
      stages.push({ kind: "update", sets, span: stmt.setSpan });
      return {
        statement: "update",
        table: table.name,
        columns: ctx.columns,
        columnDefs: table.columns,
        stages,
        warnings: stmt.where
          ? []
          : [{ code: "SQL_WARN_UPDATE_ALL_ROWS", params: { table: table.name }, span: stmt.span }],
      };
    }
    case "delete": {
      const table = lookupTable(db, stmt.table.name, stmt.table.span);
      const ctx = context(table, undefined);
      const stages: Stage[] = [{ kind: "from", span: { start: stmt.span.start, end: stmt.table.span.end } }];
      if (stmt.where) {
        check(stmt.where.cond, ctx, "where");
        stages.push({ kind: "where", cond: stmt.where.cond, span: stmt.where.span });
      }
      stages.push({ kind: "delete", span: { start: stmt.span.start, end: stmt.table.span.end } });
      return {
        statement: "delete",
        table: table.name,
        columns: ctx.columns,
        columnDefs: table.columns,
        stages,
        warnings: stmt.where
          ? []
          : [{ code: "SQL_WARN_DELETE_ALL_ROWS", params: { table: table.name }, span: stmt.span }],
      };
    }
  }
}

// ── SELECT ───────────────────────────────────────────────────────────────

function compileSelect(stmt: SelectStmt, alias: string | undefined, src: string, db: Database): Plan {
  const table = stmt.from ? lookupTable(db, stmt.from.table.name, stmt.from.table.span) : undefined;
  const ctx = context(table, alias);

  // Expand `*` and label every output column the way MySQL would.
  const items: SelectOutput[] = [];
  for (const item of stmt.items) {
    if (item.k === "star") {
      if (!table) fail({ code: "SQL_STAR_NOT_ALLOWED", params: {}, span: item.span });
      for (const c of table.columns) {
        items.push({ expr: { k: "col", name: c.name, span: item.span }, label: c.name });
      }
    } else {
      check(item.e, ctx, "select");
      items.push({ expr: item.e, label: item.alias?.name ?? src.slice(item.e.span.start, item.e.span.end) });
    }
  }

  const aliases = new Map<string, Expr>();
  stmt.items.forEach((item) => {
    if (item.k === "expr" && item.alias) aliases.set(item.alias.name.toLowerCase(), item.e);
  });

  let where: Expr | undefined;
  if (stmt.where) {
    where = stmt.where.cond;
    forEachNode(where, (n) => {
      if (n.k === "col" && !n.table && columnIndex(ctx.columns, n.name) === -1 && aliases.has(n.name.toLowerCase())) {
        fail({ code: "SQL_ALIAS_IN_WHERE", params: { name: n.name }, span: n.span });
      }
    });
    check(where, ctx, "where");
  }

  const groupKeys = stmt.groupBy?.keys.map((k) => {
    const resolved = resolveReference(k, items, aliases, ctx, false);
    check(resolved, ctx, "group");
    return resolved;
  });

  let having: Expr | undefined;
  if (stmt.having) {
    having = substituteAliases(stmt.having.cond, aliases, ctx, false);
    check(having, ctx, "having");
  }

  const orderKeys = stmt.orderBy?.items.map((o) => {
    const resolved = resolveReference(o.e, items, aliases, ctx, true);
    check(resolved, ctx, "order");
    return { expr: resolved, desc: o.desc };
  });

  const grouped =
    groupKeys !== undefined ||
    items.some((i) => hasAggregate(i.expr)) ||
    (having !== undefined && hasAggregate(having)) ||
    (orderKeys?.some((o) => hasAggregate(o.expr)) ?? false);

  if (grouped) {
    const keys = groupKeys ?? [];
    const pk = table?.columns.find((c) => c.primaryKey)?.name.toLowerCase();
    const groupedByPk = pk !== undefined && keys.some((k) => k.k === "col" && k.name.toLowerCase() === pk);
    const ensure = (e: Expr) => ensureGrouped(e, keys, groupedByPk);
    items.forEach((i) => ensure(i.expr));
    if (having) ensure(having);
    orderKeys?.forEach((o) => ensure(o.expr));
  }

  const stages: Stage[] = [];
  if (stmt.from) stages.push({ kind: "from", span: stmt.from.span });
  if (stmt.where && where) stages.push({ kind: "where", cond: where, span: stmt.where.span });
  if (grouped) {
    stages.push({
      kind: "group",
      keys: groupKeys ?? [],
      implicit: !stmt.groupBy,
      span: stmt.groupBy?.span ?? stmt.selectSpan,
    });
  }
  if (stmt.having && having) stages.push({ kind: "having", cond: having, span: stmt.having.span });
  stages.push({ kind: "select", items, grouped, span: stmt.selectSpan });
  if (stmt.distinct) stages.push({ kind: "distinct", span: stmt.selectSpan });
  if (stmt.orderBy && orderKeys) stages.push({ kind: "order", keys: orderKeys, span: stmt.orderBy.span });
  if (stmt.limit) {
    stages.push({ kind: "limit", count: stmt.limit.count, offset: stmt.limit.offset, span: stmt.limit.span });
  }

  return {
    statement: "select",
    table: table?.name ?? null,
    columns: ctx.columns,
    columnDefs: table?.columns ?? [],
    stages,
    warnings: [],
  };
}

/** GROUP BY / ORDER BY may name a select position (`ORDER BY 2`) or an alias. */
function resolveReference(
  e: Expr,
  items: SelectOutput[],
  aliases: Map<string, Expr>,
  ctx: Ctx,
  preferAlias: boolean
): Expr {
  if (e.k === "num" && Number.isInteger(e.v)) {
    if (e.v < 1 || e.v > items.length) {
      fail({ code: "SQL_ORDER_POSITION_OUT_OF_RANGE", params: { position: e.v, count: items.length }, span: e.span });
    }
    return items[e.v - 1].expr;
  }
  return substituteAliases(e, aliases, ctx, preferAlias);
}

function substituteAliases(e: Expr, aliases: Map<string, Expr>, ctx: Ctx, preferAlias: boolean): Expr {
  return mapNodes(e, (n) => {
    if (n.k !== "col" || n.table) return undefined;
    const target = aliases.get(n.name.toLowerCase());
    if (!target) return undefined;
    const isColumn = columnIndex(ctx.columns, n.name) !== -1;
    return preferAlias || !isColumn ? target : undefined;
  });
}

function ensureGrouped(e: Expr, keys: Expr[], groupedByPk: boolean): void {
  if (keys.some((k) => exprEquals(k, e))) return;
  switch (e.k) {
    case "col":
      if (groupedByPk) return;
      fail({ code: "SQL_NOT_GROUPED", params: { name: e.name }, span: e.span });
      return;
    case "call":
      if (AGGREGATES.has(e.name)) return;
      e.args.forEach((a) => ensureGrouped(a, keys, groupedByPk));
      return;
    case "unary":
    case "isnull":
      ensureGrouped(e.e, keys, groupedByPk);
      return;
    case "bin":
      ensureGrouped(e.l, keys, groupedByPk);
      ensureGrouped(e.r, keys, groupedByPk);
      return;
    case "between":
      [e.e, e.lo, e.hi].forEach((x) => ensureGrouped(x, keys, groupedByPk));
      return;
    case "in":
      [e.e, ...e.list].forEach((x) => ensureGrouped(x, keys, groupedByPk));
      return;
    default:
      return;
  }
}

// ── Shared checks ────────────────────────────────────────────────────────

type Ctx = { table?: Table; alias?: string; columns: Column[] };

type Clause = "select" | "where" | "group" | "having" | "order" | "values" | "set";

function context(table: Table | undefined, alias: string | undefined): Ctx {
  return {
    table,
    alias,
    columns: table ? table.columns.map((c: ColumnDef) => ({ name: c.name, table: table.name })) : [],
  };
}

function lookupTable(db: Database, name: string, span: Span): Table {
  const table = findTable(db, name);
  if (table) return table;
  const suggestion = suggestNearestVariable(name, db.tables.map((t) => t.name));
  return fail(
    suggestion
      ? { code: "SQL_UNKNOWN_TABLE_DID_YOU_MEAN", params: { name, suggestion }, span }
      : { code: "SQL_UNKNOWN_TABLE", params: { name }, span }
  );
}

function unknownColumn(name: string, table: Table | undefined, span: Span): never {
  const tableName = table?.name ?? "";
  const suggestion = table ? suggestNearestVariable(name, table.columns.map((c) => c.name)) : undefined;
  return fail(
    suggestion
      ? { code: "SQL_UNKNOWN_COLUMN_DID_YOU_MEAN", params: { name, table: tableName, suggestion }, span }
      : { code: "SQL_UNKNOWN_COLUMN", params: { name, table: tableName }, span }
  );
}

function check(e: Expr, ctx: Ctx, clause: Clause, inAggregate?: string): void {
  switch (e.k) {
    case "col": {
      if (e.table) {
        const q = e.table.toLowerCase();
        const ok = (ctx.table && q === ctx.table.name.toLowerCase()) || (ctx.alias && q === ctx.alias.toLowerCase());
        if (!ok) unknownColumn(`${e.table}.${e.name}`, undefined, e.span);
      }
      if (columnIndex(ctx.columns, e.name) === -1) unknownColumn(e.name, ctx.table, e.span);
      return;
    }
    case "star":
      fail({ code: "SQL_STAR_NOT_ALLOWED", params: {}, span: e.span });
      return;
    case "call": {
      if (AGGREGATES.has(e.name)) {
        if (clause === "where" || clause === "values" || clause === "set") {
          fail({ code: "SQL_AGGREGATE_IN_WHERE", params: { fn: e.name }, span: e.span });
        }
        if (clause === "group") fail({ code: "SQL_AGGREGATE_IN_GROUP_BY", params: { fn: e.name }, span: e.span });
        if (inAggregate) fail({ code: "SQL_AGGREGATE_NESTED", params: { fn: e.name }, span: e.span });
        if (e.args.length !== 1) {
          fail({ code: "SQL_WRONG_ARG_COUNT", params: { name: e.name, expected: "1" }, span: e.span });
        }
        const arg = e.args[0];
        if (arg.k === "star") {
          if (e.name !== "COUNT" || e.distinct) fail({ code: "SQL_STAR_NOT_ALLOWED", params: {}, span: arg.span });
          return;
        }
        check(arg, ctx, clause, e.name);
        return;
      }
      const arity = SCALARS[e.name];
      if (!arity) fail({ code: "SQL_UNKNOWN_FUNCTION", params: { name: e.name }, span: e.span });
      const [min, max] = arity;
      if (e.args.length < min || e.args.length > max) {
        const expected = min === max ? String(min) : max === Infinity ? `${min}+` : `${min}–${max}`;
        fail({ code: "SQL_WRONG_ARG_COUNT", params: { name: e.name, expected }, span: e.span });
      }
      e.args.forEach((a) => check(a, ctx, clause, inAggregate));
      return;
    }
    case "unary":
    case "isnull":
      check(e.e, ctx, clause, inAggregate);
      return;
    case "bin":
      check(e.l, ctx, clause, inAggregate);
      check(e.r, ctx, clause, inAggregate);
      return;
    case "between":
      [e.e, e.lo, e.hi].forEach((x) => check(x, ctx, clause, inAggregate));
      return;
    case "in":
      [e.e, ...e.list].forEach((x) => check(x, ctx, clause, inAggregate));
      return;
    default:
      return;
  }
}

// ── AST utilities ────────────────────────────────────────────────────────

function children(e: Expr): Expr[] {
  switch (e.k) {
    case "unary":
    case "isnull":
      return [e.e];
    case "bin":
      return [e.l, e.r];
    case "between":
      return [e.e, e.lo, e.hi];
    case "in":
      return [e.e, ...e.list];
    case "call":
      return e.args;
    default:
      return [];
  }
}

function forEachNode(e: Expr, fn: (n: Expr) => void): void {
  fn(e);
  children(e).forEach((c) => forEachNode(c, fn));
}

export function hasAggregate(e: Expr): boolean {
  let found = false;
  forEachNode(e, (n) => {
    if (n.k === "call" && AGGREGATES.has(n.name)) found = true;
  });
  return found;
}

function mapNodes(e: Expr, fn: (n: Expr) => Expr | undefined): Expr {
  const replaced = fn(e);
  if (replaced) return replaced;
  switch (e.k) {
    case "unary":
      return { ...e, e: mapNodes(e.e, fn) };
    case "isnull":
      return { ...e, e: mapNodes(e.e, fn) };
    case "bin":
      return { ...e, l: mapNodes(e.l, fn), r: mapNodes(e.r, fn) };
    case "between":
      return { ...e, e: mapNodes(e.e, fn), lo: mapNodes(e.lo, fn), hi: mapNodes(e.hi, fn) };
    case "in":
      return { ...e, e: mapNodes(e.e, fn), list: e.list.map((x) => mapNodes(x, fn)) };
    case "call":
      return { ...e, args: e.args.map((x) => mapNodes(x, fn)) };
    default:
      return e;
  }
}

/** Structural equality, ignoring spans, case and table qualifiers. */
export function exprEquals(a: Expr, b: Expr): boolean {
  if (a.k !== b.k) return false;
  switch (a.k) {
    case "num":
    case "bool":
      return a.v === (b as typeof a).v;
    case "str":
      return a.v.toLowerCase() === (b as typeof a).v.toLowerCase();
    case "null":
    case "star":
      return true;
    case "col":
      return a.name.toLowerCase() === (b as typeof a).name.toLowerCase();
    case "unary":
      return a.op === (b as typeof a).op && exprEquals(a.e, (b as typeof a).e);
    case "isnull":
      return a.not === (b as typeof a).not && exprEquals(a.e, (b as typeof a).e);
    case "bin": {
      const o = b as typeof a;
      return a.op === o.op && exprEquals(a.l, o.l) && exprEquals(a.r, o.r);
    }
    case "between": {
      const o = b as typeof a;
      return a.not === o.not && exprEquals(a.e, o.e) && exprEquals(a.lo, o.lo) && exprEquals(a.hi, o.hi);
    }
    case "in": {
      const o = b as typeof a;
      return (
        a.not === o.not &&
        exprEquals(a.e, o.e) &&
        a.list.length === o.list.length &&
        a.list.every((x, i) => exprEquals(x, o.list[i]))
      );
    }
    case "call": {
      const o = b as typeof a;
      return (
        a.name === o.name &&
        a.distinct === o.distinct &&
        a.args.length === o.args.length &&
        a.args.every((x, i) => exprEquals(x, o.args[i]))
      );
    }
  }
}
