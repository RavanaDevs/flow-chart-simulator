import { AGGREGATES, Expr } from "./ast";
import { fail } from "./errors";
import { Row, SqlValue } from "./types";

/**
 * Expression evaluation with MySQL semantics, kept small enough to explain:
 *
 *  - Three-valued logic: any comparison with NULL is NULL (unknown), and WHERE
 *    keeps a row only when its condition is TRUE.
 *  - Text comparisons ignore case, like MySQL's default collation.
 *  - Comparing a number with text converts the text to a number, like MySQL.
 *  - Arithmetic on non-numeric text is an error here (MySQL silently uses 0,
 *    which is exactly the trap students fall into with `name + ' '`).
 *  - Division by zero gives NULL, like MySQL.
 */

export type Column = { name: string; table?: string };

export type Group = { id: string; key: SqlValue[]; rows: Row[] };

export type Scope = {
  columns: Column[];
  row?: Row;
  group?: Group;
};

export type TriBool = true | false | null;

// ── Value helpers ─────────────────────────────────────────────────────────

const NUMERIC_TEXT = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*$/;

/** MySQL's lenient text → number conversion used by comparisons. */
function looseNumber(v: string): number {
  const m = /^\s*[+-]?(\d+(\.\d*)?|\.\d+)/.exec(v);
  return m ? Number(m[0]) : 0;
}

export function truth(v: SqlValue): TriBool {
  if (v === null) return null;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  return looseNumber(v) !== 0;
}

/** -1 / 0 / 1, or null when either side is NULL. */
export function compareValues(a: SqlValue, b: SqlValue): number | null {
  if (a === null || b === null) return null;
  if (typeof a === "string" && typeof b === "string") {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }
  const x = typeof a === "string" ? looseNumber(a) : Number(a);
  const y = typeof b === "string" ? looseNumber(b) : Number(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Equality for grouping, DISTINCT and keys: NULLs are equal to each other. */
export function sameValue(a: SqlValue, b: SqlValue): boolean {
  if (a === null || b === null) return a === b;
  return compareValues(a, b) === 0;
}

function arithmeticOperand(v: SqlValue, op: string): number | null {
  if (v === null) return null;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (NUMERIC_TEXT.test(v)) return Number(v);
  return fail({ code: "SQL_TEXT_IN_ARITHMETIC", params: { op, value: v } });
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  return Number(n.toPrecision(10)).toString();
}

/** How a value appears in a result table (MySQL client style). */
export function formatCell(v: SqlValue): string {
  if (v === null) return "NULL";
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "number") return formatNumber(v);
  return v;
}

/** How a value appears inside an explained expression. */
export function formatLiteral(v: SqlValue): string {
  if (v === null) return "NULL";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return formatNumber(v);
  return `'${v.replaceAll("'", "''")}'`;
}

function textOf(v: SqlValue): string {
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "number") return formatNumber(v);
  return "";
}

function likeToRegExp(pattern: string): RegExp {
  let re = "^";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\" && i + 1 < pattern.length) {
      re += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    } else if (c === "%") re += "[\\s\\S]*";
    else if (c === "_") re += "[\\s\\S]";
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(re + "$", "i");
}

// ── Column lookup ─────────────────────────────────────────────────────────

export function columnIndex(columns: Column[], name: string): number {
  const lower = name.toLowerCase();
  return columns.findIndex((c) => c.name.toLowerCase() === lower);
}

// ── Evaluation ────────────────────────────────────────────────────────────

export function evaluate(e: Expr, scope: Scope): SqlValue {
  switch (e.k) {
    case "num":
    case "str":
    case "bool":
      return e.v;
    case "null":
      return null;
    case "star":
      return null;
    case "col": {
      const row = scope.row ?? scope.group?.rows[0];
      if (!row) return null;
      const idx = columnIndex(scope.columns, e.name);
      return idx === -1 ? null : row.cells[idx];
    }
    case "unary": {
      const v = evaluate(e.e, scope);
      if (e.op === "NOT") {
        const t = truth(v);
        return t === null ? null : !t;
      }
      const n = arithmeticOperand(v, "-");
      return n === null ? null : -n;
    }
    case "isnull": {
      const v = evaluate(e.e, scope);
      return e.not ? v !== null : v === null;
    }
    case "between": {
      const v = evaluate(e.e, scope);
      const lo = compareValues(v, evaluate(e.lo, scope));
      const hi = compareValues(v, evaluate(e.hi, scope));
      const res = and3(lo === null ? null : lo >= 0, hi === null ? null : hi <= 0);
      return e.not ? not3(res) : res;
    }
    case "in": {
      const v = evaluate(e.e, scope);
      if (v === null) return null;
      let sawNull = false;
      for (const item of e.list) {
        const c = compareValues(v, evaluate(item, scope));
        if (c === 0) return !e.not;
        if (c === null) sawNull = true;
      }
      if (sawNull) return null;
      return e.not;
    }
    case "bin":
      return evaluateBinary(e, scope);
    case "call":
      return AGGREGATES.has(e.name) ? evaluateAggregate(e, scope) : evaluateScalar(e, scope);
  }
}

function and3(a: TriBool, b: TriBool): TriBool {
  if (a === false || b === false) return false;
  if (a === null || b === null) return null;
  return true;
}

function or3(a: TriBool, b: TriBool): TriBool {
  if (a === true || b === true) return true;
  if (a === null || b === null) return null;
  return false;
}

function not3(a: TriBool): TriBool {
  return a === null ? null : !a;
}

function evaluateBinary(e: Extract<Expr, { k: "bin" }>, scope: Scope): SqlValue {
  if (e.op === "AND") return and3(truth(evaluate(e.l, scope)), truth(evaluate(e.r, scope)));
  if (e.op === "OR") return or3(truth(evaluate(e.l, scope)), truth(evaluate(e.r, scope)));

  const l = evaluate(e.l, scope);
  const r = evaluate(e.r, scope);

  switch (e.op) {
    case "=":
    case "!=":
    case "<":
    case "<=":
    case ">":
    case ">=": {
      const c = compareValues(l, r);
      if (c === null) return null;
      if (e.op === "=") return c === 0;
      if (e.op === "!=") return c !== 0;
      if (e.op === "<") return c < 0;
      if (e.op === "<=") return c <= 0;
      if (e.op === ">") return c > 0;
      return c >= 0;
    }
    case "LIKE":
      if (l === null || r === null) return null;
      return likeToRegExp(textOf(r)).test(textOf(l));
    default: {
      const a = arithmeticOperand(l, e.op);
      const b = arithmeticOperand(r, e.op);
      if (a === null || b === null) return null;
      switch (e.op) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return b === 0 ? null : roundDivision(a / b);
        case "%":
          return b === 0 ? null : a % b;
      }
      return null;
    }
  }
}

/**
 * MySQL gives `/` and AVG() four extra decimal places (div_precision_increment),
 * so AVG of 79, 91, 69 is 79.6667, not 79.66666666666667.
 */
function roundDivision(n: number): number {
  return roundHalfAway(n, 4);
}

function roundHalfAway(n: number, digits: number): number {
  const f = Math.pow(10, digits);
  const v = Math.round(Math.abs(n) * f + 1e-9) / f;
  return n < 0 ? -v : v;
}

function evaluateScalar(e: Extract<Expr, { k: "call" }>, scope: Scope): SqlValue {
  const args = e.args.map((a) => evaluate(a, scope));
  switch (e.name) {
    case "ROUND": {
      const n = arithmeticOperand(args[0], "ROUND");
      if (n === null) return null;
      const d = args[1] === undefined ? 0 : arithmeticOperand(args[1], "ROUND");
      return d === null ? null : roundHalfAway(n, Math.trunc(d));
    }
    case "UPPER":
      return args[0] === null ? null : textOf(args[0]).toUpperCase();
    case "LOWER":
      return args[0] === null ? null : textOf(args[0]).toLowerCase();
    case "LENGTH":
      // MySQL's LENGTH counts bytes; CHAR_LENGTH counts characters.
      return args[0] === null ? null : new TextEncoder().encode(textOf(args[0])).length;
    case "CHAR_LENGTH":
      return args[0] === null ? null : Array.from(textOf(args[0])).length;
    case "CONCAT":
      return args.some((a) => a === null) ? null : args.map(textOf).join("");
    default:
      return null;
  }
}

function evaluateAggregate(e: Extract<Expr, { k: "call" }>, scope: Scope): SqlValue {
  const rows = scope.group?.rows ?? (scope.row ? [scope.row] : []);
  const arg = e.args[0];

  if (e.name === "COUNT" && arg?.k === "star") return rows.length;

  let values = rows
    .map((row) => evaluate(arg, { columns: scope.columns, row }))
    .filter((v): v is Exclude<SqlValue, null> => v !== null);

  if (e.distinct) {
    const unique: Exclude<SqlValue, null>[] = [];
    for (const v of values) if (!unique.some((u) => sameValue(u, v))) unique.push(v);
    values = unique;
  }

  switch (e.name) {
    case "COUNT":
      return values.length;
    case "SUM":
    case "AVG": {
      if (values.length === 0) return null;
      const nums = values.map((v) => arithmeticOperand(v, e.name) ?? 0);
      const sum = nums.reduce((s, n) => s + n, 0);
      return e.name === "SUM" ? sum : roundDivision(sum / nums.length);
    }
    case "MIN":
    case "MAX": {
      if (values.length === 0) return null;
      return values.reduce((best, v) => {
        const c = compareValues(v, best) ?? 0;
        return (e.name === "MIN" ? c < 0 : c > 0) ? v : best;
      });
    }
  }
  return null;
}

// ── Printing & explaining ────────────────────────────────────────────────

function precedence(e: Expr): number {
  switch (e.k) {
    case "bin":
      if (e.op === "OR") return 1;
      if (e.op === "AND") return 2;
      if (["+", "-"].includes(e.op)) return 5;
      if (["*", "/", "%"].includes(e.op)) return 6;
      return 4;
    case "unary":
      return e.op === "NOT" ? 3 : 7;
    case "isnull":
    case "between":
    case "in":
      return 4;
    default:
      return 8;
  }
}

type Subst = (e: Expr) => SqlValue | undefined;

/** Pretty-prints an expression, optionally replacing nodes with values. */
export function printExpr(e: Expr, subst?: Subst): string {
  const replaced = subst?.(e);
  if (replaced !== undefined) return formatLiteral(replaced);

  const wrap = (child: Expr, minPrec: number) => {
    const s = printExpr(child, subst);
    const isValue = subst?.(child) !== undefined;
    return !isValue && precedence(child) < minPrec ? `(${s})` : s;
  };

  switch (e.k) {
    case "num":
    case "str":
    case "bool":
      return formatLiteral(e.v);
    case "null":
      return "NULL";
    case "star":
      return "*";
    case "col":
      return e.table ? `${e.table}.${e.name}` : e.name;
    case "unary":
      return e.op === "NOT" ? `NOT ${wrap(e.e, 3)}` : `-${wrap(e.e, 7)}`;
    case "isnull":
      return `${wrap(e.e, 5)} IS ${e.not ? "NOT " : ""}NULL`;
    case "between":
      return `${wrap(e.e, 5)} ${e.not ? "NOT " : ""}BETWEEN ${wrap(e.lo, 5)} AND ${wrap(e.hi, 5)}`;
    case "in":
      return `${wrap(e.e, 5)} ${e.not ? "NOT " : ""}IN (${e.list.map((x) => printExpr(x, subst)).join(", ")})`;
    case "call":
      return `${e.name}(${e.distinct ? "DISTINCT " : ""}${e.args.map((x) => printExpr(x, subst)).join(", ")})`;
    case "bin": {
      const p = precedence(e);
      return `${wrap(e.l, p)} ${e.op} ${wrap(e.r, p + 1)}`;
    }
  }
}

function isLogical(e: Expr): boolean {
  return (e.k === "bin" && (e.op === "AND" || e.op === "OR")) || (e.k === "unary" && e.op === "NOT");
}

/**
 * The working-out for one row, one line per stage of simplification:
 *   marks >= 50 AND town = 'Kandy'
 *   72 >= 50 AND 'Galle' = 'Kandy'
 *   TRUE AND FALSE
 *   FALSE
 */
export function explain(e: Expr, scope: Scope): { lines: string[]; value: SqlValue } {
  const value = evaluate(e, scope);
  const withValues = printExpr(e, (n) =>
    n.k === "col" || (n.k === "call" && AGGREGATES.has(n.name)) ? evaluate(n, scope) : undefined
  );
  const reduced = printExpr(e, (n) => (isLogical(n) ? undefined : evaluate(n, scope)));
  const lines = [printExpr(e), withValues, reduced, formatLiteral(value)];
  const deduped = lines.filter((l, i) => i === 0 || l !== lines[i - 1]);
  return { lines: deduped, value };
}
