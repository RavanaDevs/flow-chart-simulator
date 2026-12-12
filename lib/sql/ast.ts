import { Span } from "./types";

export type BinaryOp =
  | "+" | "-" | "*" | "/" | "%"
  | "=" | "!=" | "<" | "<=" | ">" | ">="
  | "AND" | "OR" | "LIKE";

export type Expr =
  | { k: "num"; v: number; span: Span }
  | { k: "str"; v: string; span: Span }
  | { k: "bool"; v: boolean; span: Span }
  | { k: "null"; span: Span }
  | { k: "col"; table?: string; name: string; span: Span }
  | { k: "star"; span: Span }
  | { k: "unary"; op: "-" | "NOT"; e: Expr; span: Span }
  | { k: "bin"; op: BinaryOp; l: Expr; r: Expr; span: Span }
  | { k: "isnull"; e: Expr; not: boolean; span: Span }
  | { k: "between"; e: Expr; lo: Expr; hi: Expr; not: boolean; span: Span }
  | { k: "in"; e: Expr; list: Expr[]; not: boolean; span: Span }
  | { k: "call"; name: string; args: Expr[]; distinct: boolean; span: Span };

export type Ident = { name: string; span: Span };

export type SelectItem =
  | { k: "star"; span: Span }
  | { k: "expr"; e: Expr; alias?: Ident; span: Span };

export type OrderItem = { e: Expr; desc: boolean; span: Span };

/** Each clause keeps its whole source span so the editor can light it up. */
export type SelectStmt = {
  k: "select";
  span: Span;
  selectSpan: Span;
  distinct: boolean;
  items: SelectItem[];
  from?: { table: Ident; span: Span };
  where?: { cond: Expr; span: Span };
  groupBy?: { keys: Expr[]; span: Span };
  having?: { cond: Expr; span: Span };
  orderBy?: { items: OrderItem[]; span: Span };
  limit?: { count: number; offset: number; span: Span };
};

export type InsertStmt = {
  k: "insert";
  span: Span;
  table: Ident;
  columns?: Ident[];
  rows: { values: Expr[]; span: Span }[];
  valuesSpan: Span;
};

export type UpdateStmt = {
  k: "update";
  span: Span;
  table: Ident;
  sets: { column: Ident; e: Expr }[];
  setSpan: Span;
  where?: { cond: Expr; span: Span };
};

export type DeleteStmt = {
  k: "delete";
  span: Span;
  table: Ident;
  where?: { cond: Expr; span: Span };
};

export type Statement = SelectStmt | InsertStmt | UpdateStmt | DeleteStmt;

export const AGGREGATES = new Set(["COUNT", "SUM", "AVG", "MIN", "MAX"]);
