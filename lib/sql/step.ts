import { Plan, Stage } from "./compile";
import { SqlError, SqlFailure, fail } from "./errors";
import {
  Column,
  compareValues,
  evaluate,
  explain,
  formatCell,
  Group,
  sameValue,
  Scope,
  TriBool,
  truth,
} from "./eval";
import { ColumnDef, Database, findTable, Row, SqlValue, Table } from "./types";

/**
 * The executor. `step(plan, state)` is pure — it returns a new state and never
 * mutates its input — so the UI can keep every state for step-back.
 *
 * Row-level stages (WHERE, GROUP BY, HAVING, SELECT, INSERT, UPDATE, DELETE)
 * advance one row (or group) per step. Whole-table stages (FROM, DISTINCT,
 * ORDER BY, LIMIT, VALUES) finish in a single step.
 */

export type Origin = { row: Row } | { group: Group };

export type ResultRow = Row & { origin?: Origin };

export type Relation = {
  columns: Column[];
  rows: ResultRow[];
  /** Present once rows have been put into groups. */
  groups?: Group[];
};

export type CellChange = { col: number; before: SqlValue; after: SqlValue };

export type StageRecord = {
  input: Relation;
  output: Relation | null;
  /** Units (rows or groups) processed so far, out of `units`. */
  cursor: number;
  units: number;
  done: boolean;
  /** Row or group handled by the latest step — the UI highlights it. */
  focusId: string | null;
  verdicts: Record<string, TriBool>;
  explanations: Record<string, string[]>;
  assign: Record<string, string>;
  groups: Group[];
  produced: ResultRow[];
  /** Full table being changed by INSERT / UPDATE / DELETE. */
  working: Row[];
  changes: Record<string, CellChange[]>;
  removed: string[];
  nextRowId: number;
};

export type ExecStatus = "ready" | "running" | "done" | "error";

export type ExecState = {
  status: ExecStatus;
  records: StageRecord[];
  stepCount: number;
  error: SqlError | null;
  db: Database;
  result: Relation | null;
  /** Rows inserted, changed or deleted. */
  affected: number | null;
  /** UPDATE only: rows the WHERE matched (changed ≤ matched). */
  matched: number | null;
};

const MAX_STEPS = 100_000;

export function initState(db: Database): ExecState {
  return {
    status: "ready",
    records: [],
    stepCount: 0,
    error: null,
    db,
    result: null,
    affected: null,
    matched: null,
  };
}

export function isRowLevel(stage: Stage): boolean {
  return ["where", "group", "having", "select", "insert", "update", "delete"].includes(stage.kind);
}

export function currentStageIndex(state: ExecState): number {
  return state.records.length - 1;
}

export function step(plan: Plan, state: ExecState): ExecState {
  if (state.status === "done" || state.status === "error") return state;

  const records = state.records.slice();
  let idx = records.length - 1;
  if (idx === -1 || records[idx].done) {
    idx++;
    try {
      records.push(startStage(plan, state, records, idx));
    } catch (e) {
      return failed(state, records, e, null);
    }
  }

  const rec = records[idx];
  const unitId = unitIdOf(plan.stages[idx], rec);
  try {
    let next = advance(plan, plan.stages[idx], rec);
    if (next.cursor >= next.units) next = finalize(plan, plan.stages[idx], next);
    records[idx] = next;
  } catch (e) {
    return failed(state, records, e, unitId);
  }

  const base: ExecState = { ...state, records, stepCount: state.stepCount + 1, status: "running" };
  if (records[idx].done && idx === plan.stages.length - 1) return finish(plan, base);
  return base;
}

/** Runs until the current stage completes. */
export function stepStage(plan: Plan, state: ExecState): ExecState {
  let s = step(plan, state);
  let guard = 0;
  while (s.status === "running" && !s.records[s.records.length - 1].done && guard++ < MAX_STEPS) {
    s = step(plan, s);
  }
  return s;
}

export function runToEnd(plan: Plan, state: ExecState): ExecState {
  let s = state;
  let guard = 0;
  while ((s.status === "ready" || s.status === "running") && guard++ < MAX_STEPS) s = step(plan, s);
  return s;
}

function failed(state: ExecState, records: StageRecord[], e: unknown, rowId: string | null): ExecState {
  if (!(e instanceof SqlFailure)) throw e;
  return {
    ...state,
    records,
    status: "error",
    stepCount: state.stepCount + 1,
    error: rowId ? { ...e.error, rowId } : e.error,
  };
}

// ── Stage lifecycle ──────────────────────────────────────────────────────

function emptyRecord(input: Relation, units: number): StageRecord {
  return {
    input,
    output: null,
    cursor: 0,
    units,
    done: false,
    focusId: null,
    verdicts: {},
    explanations: {},
    assign: {},
    groups: [],
    produced: [],
    working: [],
    changes: {},
    removed: [],
    nextRowId: 0,
  };
}

function sourceTable(plan: Plan, state: ExecState): Table {
  const t = plan.table ? findTable(state.db, plan.table) : undefined;
  if (!t) throw new Error(`Plan table ${plan.table} missing from database`);
  return t;
}

function tableRelation(plan: Plan, table: Table): Relation {
  return { columns: plan.columns, rows: table.rows };
}

function startStage(plan: Plan, state: ExecState, records: StageRecord[], idx: number): StageRecord {
  const stage = plan.stages[idx];
  const prev = idx > 0 ? records[idx - 1].output : null;
  // `SELECT 1 + 1` has no FROM: it reads one empty row, like MySQL's DUAL.
  const input: Relation = prev ?? { columns: plan.columns, rows: [{ id: "dual", cells: [] }] };

  switch (stage.kind) {
    case "from":
      return emptyRecord(tableRelation(plan, sourceTable(plan, state)), 1);
    case "where":
    case "group":
      return emptyRecord(input, input.rows.length);
    case "having":
      return emptyRecord(input, input.groups?.length ?? 0);
    case "select":
      return emptyRecord(input, stage.grouped ? (input.groups?.length ?? 0) : input.rows.length);
    case "distinct":
    case "order":
    case "limit":
      return emptyRecord(input, 1);
    case "values":
      return emptyRecord({ columns: plan.columns, rows: [] }, 1);
    case "insert": {
      const table = sourceTable(plan, state);
      return {
        ...emptyRecord(input, input.rows.length),
        working: table.rows,
        nextRowId: table.nextRowId,
      };
    }
    case "update":
    case "delete": {
      const table = sourceTable(plan, state);
      return { ...emptyRecord(input, input.rows.length), working: table.rows };
    }
  }
}

function unitIdOf(stage: Stage, rec: StageRecord): string | null {
  if (rec.cursor >= rec.units) return null;
  if (stage.kind === "having" || (stage.kind === "select" && stage.grouped)) {
    return rec.input.groups?.[rec.cursor]?.id ?? null;
  }
  return rec.input.rows[rec.cursor]?.id ?? null;
}

function rowScope(plan: Plan, row: Row): Scope {
  return { columns: plan.columns, row };
}

function advance(plan: Plan, stage: Stage, rec: StageRecord): StageRecord {
  if (rec.cursor >= rec.units) return rec;
  const next: StageRecord = { ...rec, cursor: rec.cursor + 1 };

  switch (stage.kind) {
    case "from":
    case "distinct":
    case "order":
    case "limit":
    case "values":
      return next;

    case "where": {
      const row = rec.input.rows[rec.cursor];
      const ex = explain(stage.cond, rowScope(plan, row));
      next.verdicts = { ...rec.verdicts, [row.id]: truth(ex.value) };
      next.explanations = { ...rec.explanations, [row.id]: ex.lines };
      next.focusId = row.id;
      return next;
    }

    case "group": {
      const row = rec.input.rows[rec.cursor];
      const key = stage.keys.map((k) => evaluate(k, rowScope(plan, row)));
      const existing = rec.groups.find((g) => g.key.every((v, i) => sameValue(v, key[i])));
      let groups: Group[];
      let groupId: string;
      if (existing) {
        groupId = existing.id;
        groups = rec.groups.map((g) => (g.id === existing.id ? { ...g, rows: [...g.rows, row] } : g));
      } else {
        groupId = `g${rec.groups.length + 1}`;
        groups = [...rec.groups, { id: groupId, key, rows: [row] }];
      }
      next.groups = groups;
      next.assign = { ...rec.assign, [row.id]: groupId };
      next.focusId = row.id;
      return next;
    }

    case "having": {
      const group = rec.input.groups![rec.cursor];
      const ex = explain(stage.cond, { columns: plan.columns, group });
      next.verdicts = { ...rec.verdicts, [group.id]: truth(ex.value) };
      next.explanations = { ...rec.explanations, [group.id]: ex.lines };
      next.focusId = group.id;
      return next;
    }

    case "select": {
      let scope: Scope;
      let origin: Origin;
      let sourceId: string;
      if (stage.grouped) {
        const group = rec.input.groups![rec.cursor];
        scope = { columns: plan.columns, group };
        origin = { group };
        sourceId = group.id;
      } else {
        const row = rec.input.rows[rec.cursor];
        scope = rowScope(plan, row);
        origin = { row };
        sourceId = row.id;
      }
      const cells = stage.items.map((item) => evaluate(item.expr, scope));
      next.produced = [...rec.produced, { id: `out:${sourceId}`, cells, origin }];
      next.focusId = sourceId;
      return next;
    }

    case "insert": {
      const incoming = rec.input.rows[rec.cursor];
      const defs = plan.columnDefs;
      const cells = incoming.cells.slice();
      defs.forEach((col, i) => {
        if (cells[i] === null && col.autoIncrement) {
          cells[i] = nextAutoValue(rec.working, i);
        }
        if (cells[i] === null && col.notNull) {
          fail({ code: "SQL_NULL_NOT_ALLOWED", params: { column: col.name } });
        }
      });
      assertUniqueKey(defs, rec.working, cells, null);
      const id = `${plan.table}:${rec.nextRowId}`;
      const row: Row = { id, cells };
      next.working = [...rec.working, row];
      next.produced = [...rec.produced, row];
      next.nextRowId = rec.nextRowId + 1;
      next.focusId = id;
      return next;
    }

    case "update": {
      const target = rec.input.rows[rec.cursor];
      const defs = plan.columnDefs;
      const current = rec.working.find((r) => r.id === target.id) ?? target;
      const cells = current.cells.slice();
      // MySQL applies single-table SET assignments left to right, each one
      // seeing the columns already changed by the assignments before it.
      for (const s of stage.sets) {
        const value = evaluate(s.expr, rowScope(plan, { id: current.id, cells }));
        cells[s.column] = coerce(value, defs[s.column]);
      }
      assertUniqueKey(defs, rec.working, cells, current.id);
      const changes: CellChange[] = [];
      cells.forEach((v, i) => {
        if (!sameStrict(v, current.cells[i])) changes.push({ col: i, before: current.cells[i], after: v });
      });
      next.working = rec.working.map((r) => (r.id === current.id ? { id: r.id, cells } : r));
      next.changes = { ...rec.changes, [current.id]: changes };
      next.focusId = current.id;
      return next;
    }

    case "delete": {
      const target = rec.input.rows[rec.cursor];
      next.working = rec.working.filter((r) => r.id !== target.id);
      next.removed = [...rec.removed, target.id];
      next.focusId = target.id;
      return next;
    }
  }
}

function finalize(plan: Plan, stage: Stage, rec: StageRecord): StageRecord {
  const input = rec.input;
  let output: Relation;

  switch (stage.kind) {
    case "from":
      output = input;
      break;
    case "where":
      output = { columns: input.columns, rows: input.rows.filter((r) => rec.verdicts[r.id] === true) };
      break;
    case "group": {
      let groups = rec.groups;
      // Aggregates without GROUP BY always produce one row, even from no rows.
      if (stage.implicit && groups.length === 0) groups = [{ id: "g1", key: [], rows: [] }];
      output = { columns: input.columns, rows: input.rows, groups };
      return { ...rec, groups, output, done: true };
    }
    case "having": {
      const groups = (input.groups ?? []).filter((g) => rec.verdicts[g.id] === true);
      output = { columns: input.columns, rows: groups.flatMap((g) => g.rows), groups };
      break;
    }
    case "select":
      output = { columns: stage.items.map((i) => ({ name: i.label })), rows: rec.produced };
      break;
    case "distinct": {
      const kept: ResultRow[] = [];
      for (const r of input.rows) {
        if (!kept.some((k) => k.cells.every((v, i) => sameValue(v, r.cells[i])))) kept.push(r);
      }
      output = { columns: input.columns, rows: kept };
      break;
    }
    case "order": {
      const keyed = input.rows.map((row, position) => ({
        row,
        position,
        keys: stage.keys.map((k) => evaluate(k.expr, originScope(plan, row))),
      }));
      keyed.sort((a, b) => {
        for (let i = 0; i < stage.keys.length; i++) {
          const c = orderCompare(a.keys[i], b.keys[i]);
          if (c !== 0) return stage.keys[i].desc ? -c : c;
        }
        return a.position - b.position;
      });
      output = { columns: input.columns, rows: keyed.map((k) => k.row) };
      break;
    }
    case "limit":
      output = { columns: input.columns, rows: input.rows.slice(stage.offset, stage.offset + stage.count) };
      break;
    case "values": {
      const defs = plan.columnDefs;
      const rows: Row[] = stage.rows.map((r, n) => {
        const cells: SqlValue[] = defs.map(() => null);
        r.values.forEach((expr, i) => {
          const col = stage.columns[i];
          const v = evaluate(expr, { columns: [] });
          cells[col] = v === null && defs[col].autoIncrement ? null : coerce(v, defs[col]);
        });
        return { id: `new:${n + 1}`, cells };
      });
      output = { columns: input.columns, rows };
      return { ...rec, produced: rows, output, done: true };
    }
    case "insert":
    case "update":
    case "delete":
      output = { columns: plan.columns, rows: rec.working };
      break;
  }

  return { ...rec, output, done: true };
}

function finish(plan: Plan, state: ExecState): ExecState {
  const last = state.records[state.records.length - 1];
  const output = last.output!;

  if (plan.statement === "select") {
    return { ...state, status: "done", result: output };
  }

  const table = sourceTable(plan, state);
  const updated: Table = {
    ...table,
    rows: last.working,
    nextRowId: plan.statement === "insert" ? last.nextRowId : table.nextRowId,
  };
  const db: Database = { tables: state.db.tables.map((t) => (t.name === table.name ? updated : t)) };

  let affected = 0;
  let matched: number | null = null;
  if (plan.statement === "insert") affected = last.produced.length;
  if (plan.statement === "delete") affected = last.removed.length;
  if (plan.statement === "update") {
    matched = last.input.rows.length;
    affected = Object.values(last.changes).filter((c) => c.length > 0).length;
  }

  return { ...state, status: "done", db, result: output, affected, matched };
}

// ── Helpers ──────────────────────────────────────────────────────────────

function originScope(plan: Plan, row: ResultRow): Scope {
  if (!row.origin) return { columns: plan.columns };
  if ("group" in row.origin) return { columns: plan.columns, group: row.origin.group };
  return { columns: plan.columns, row: row.origin.row };
}

/** ORDER BY: NULL sorts first ascending, like MySQL. */
function orderCompare(a: SqlValue, b: SqlValue): number {
  if (a === null && b === null) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return compareValues(a, b) ?? 0;
}

function sameStrict(a: SqlValue, b: SqlValue): boolean {
  return a === b;
}

function nextAutoValue(rows: Row[], col: number): number {
  let max = 0;
  for (const r of rows) {
    const v = r.cells[col];
    if (typeof v === "number" && v > max) max = v;
  }
  return max + 1;
}

function assertUniqueKey(defs: ColumnDef[], rows: Row[], cells: SqlValue[], selfId: string | null): void {
  defs.forEach((col, i) => {
    if (!col.primaryKey) return;
    if (cells[i] === null) fail({ code: "SQL_NULL_NOT_ALLOWED", params: { column: col.name } });
    const clash = rows.find((r) => r.id !== selfId && sameValue(r.cells[i], cells[i]));
    if (clash) fail({ code: "SQL_DUPLICATE_KEY", params: { value: formatCell(cells[i]), column: col.name } });
  });
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Converts a value to fit a column, with MySQL strict-mode errors. */
export function coerce(v: SqlValue, col: ColumnDef): SqlValue {
  if (v === null) {
    if (col.notNull) fail({ code: "SQL_NULL_NOT_ALLOWED", params: { column: col.name } });
    return null;
  }
  const asNumber = (): number => {
    if (typeof v === "number") return v;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (/^\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*$/.test(v)) return Number(v);
    return fail({ code: "SQL_BAD_NUMBER", params: { value: v, column: col.name } });
  };
  switch (col.type.base) {
    case "INT": {
      const n = asNumber();
      return n < 0 ? -Math.round(-n) : Math.round(n);
    }
    case "DECIMAL": {
      const f = Math.pow(10, col.type.scale);
      const n = asNumber();
      return (n < 0 ? -Math.round(-n * f + 1e-9) : Math.round(n * f + 1e-9)) / f;
    }
    case "VARCHAR": {
      const s = formatCell(v);
      if (Array.from(s).length > col.type.length) {
        fail({ code: "SQL_DATA_TOO_LONG", params: { column: col.name, max: col.type.length } });
      }
      return s;
    }
    case "DATE": {
      const s = formatCell(v);
      const m = DATE.exec(s);
      if (m) {
        const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
        if (d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3])) return s;
      }
      return fail({ code: "SQL_BAD_DATE", params: { value: s, column: col.name } });
    }
  }
}
