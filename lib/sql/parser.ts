import {
  BinaryOp,
  DeleteStmt,
  Expr,
  Ident,
  InsertStmt,
  OrderItem,
  SelectItem,
  SelectStmt,
  Statement,
  UpdateStmt,
} from "./ast";
import { END_OF_QUERY, fail, SqlError, SqlFailure } from "./errors";
import { lex, Token } from "./lexer";
import { Span } from "./types";

export type ParseResult =
  | { ok: true; stmt: Statement; tableAlias?: string }
  | { ok: false; error: SqlError };

const CLAUSE_STARTS: Record<string, string> = {
  FROM: "FROM",
  WHERE: "WHERE",
  GROUP: "GROUP BY",
  HAVING: "HAVING",
  ORDER: "ORDER BY",
  LIMIT: "LIMIT",
};

export function parse(src: string): ParseResult {
  const { tokens, errors } = lex(src);
  if (errors.length > 0) return { ok: false, error: errors[0] };

  const toks = tokens.filter((t) => t.kind !== "comment");
  try {
    const p = new Parser(toks);
    const stmt = p.statement();
    return { ok: true, stmt, tableAlias: p.tableAlias };
  } catch (e) {
    if (e instanceof SqlFailure) return { ok: false, error: e.error };
    throw e;
  }
}

function join(a: Span, b: Span): Span {
  return { start: a.start, end: b.end };
}

class Parser {
  private pos = 0;
  tableAlias?: string;

  constructor(private readonly toks: Token[]) {}

  private peek(offset = 0): Token {
    return this.toks[Math.min(this.pos + offset, this.toks.length - 1)];
  }

  private next(): Token {
    const t = this.peek();
    if (t.kind !== "eof") this.pos++;
    return t;
  }

  private prevEnd(): number {
    return this.toks[Math.max(0, this.pos - 1)].span.end;
  }

  private isKw(word: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.kind === "keyword" && t.value === word;
  }

  private isPunct(ch: string): boolean {
    const t = this.peek();
    return t.kind === "punct" && t.value === ch;
  }

  private isOp(op: string): boolean {
    const t = this.peek();
    return t.kind === "op" && t.value === op;
  }

  private found(t: Token): string {
    if (t.kind === "eof") return END_OF_QUERY;
    if (t.kind === "string") return `'${t.value}'`;
    return t.value;
  }

  private expectKw(word: string): Token {
    if (this.isKw(word)) return this.next();
    const t = this.peek();
    return fail({
      code: "SQL_PARSE_UNEXPECTED_TOKEN",
      params: { found: this.found(t), expected: word },
      span: t.span,
    });
  }

  private expectPunct(ch: string): Token {
    if (this.isPunct(ch)) return this.next();
    const t = this.peek();
    return fail({
      code: "SQL_PARSE_UNEXPECTED_TOKEN",
      params: { found: this.found(t), expected: ch },
      span: t.span,
    });
  }

  private ident(): Ident {
    const t = this.peek();
    if (t.kind === "ident") {
      this.next();
      return { name: t.value, span: t.span };
    }
    return fail({ code: "SQL_PARSE_EXPECTED_NAME", params: { found: this.found(t) }, span: t.span });
  }

  private integer(): number {
    const t = this.peek();
    if (t.kind === "number" && /^\d+$/.test(t.value)) {
      this.next();
      return Number(t.value);
    }
    return fail({ code: "SQL_PARSE_EXPECTED_NUMBER", params: { found: this.found(t) }, span: t.span });
  }

  statement(): Statement {
    const t = this.peek();
    let stmt: Statement;

    if (t.kind === "eof") fail({ code: "SQL_PARSE_EMPTY", params: {}, span: t.span });

    if (this.isKw("SELECT")) stmt = this.select();
    else if (this.isKw("INSERT")) stmt = this.insert();
    else if (this.isKw("UPDATE")) stmt = this.update();
    else if (this.isKw("DELETE")) stmt = this.delete();
    else if (t.kind === "keyword" && ["CREATE", "DROP", "ALTER"].includes(t.value)) {
      return fail({
        code: "SQL_PARSE_UNSUPPORTED_STATEMENT",
        params: { found: `${t.value}${this.isKw("TABLE", 1) ? " TABLE" : ""}` },
        span: t.span,
      });
    } else {
      return fail({
        code: "SQL_PARSE_UNEXPECTED_TOKEN",
        params: { found: this.found(t), expected: "SELECT, INSERT, UPDATE, DELETE" },
        span: t.span,
      });
    }

    if (this.isPunct(";")) this.next();
    const rest = this.peek();
    if (rest.kind !== "eof") {
      if (this.toks[this.pos - 1]?.value === ";") {
        fail({ code: "SQL_PARSE_MULTIPLE_STATEMENTS", params: {}, span: rest.span });
      }
      if (rest.kind === "keyword" && rest.value === "UNION") {
        fail({ code: "SQL_PARSE_UNSUPPORTED_FEATURE", params: { feature: "UNION" }, span: rest.span });
      }
      fail({
        code: "SQL_PARSE_UNEXPECTED_TOKEN",
        params: { found: this.found(rest), expected: ";" },
        span: rest.span,
      });
    }
    return stmt;
  }

  // ── SELECT ────────────────────────────────────────────────────────────

  private select(): SelectStmt {
    const start = this.next().span; // SELECT
    let distinct = false;
    if (this.isKw("DISTINCT")) {
      this.next();
      distinct = true;
    }

    const items: SelectItem[] = [];
    do {
      items.push(this.selectItem());
    } while (this.isPunct(",") && this.next());
    const selectSpan: Span = { start: start.start, end: this.prevEnd() };

    const stmt: SelectStmt = {
      k: "select",
      span: selectSpan,
      selectSpan,
      distinct,
      items,
    };
    let lastClause = "SELECT";

    if (this.isKw("FROM")) {
      const fromTok = this.next();
      if (this.isPunct("(")) {
        fail({ code: "SQL_PARSE_UNSUPPORTED_FEATURE", params: { feature: "subquery" }, span: this.peek().span });
      }
      const table = this.ident();
      if (this.isKw("AS")) {
        this.next();
        this.tableAlias = this.ident().name;
      } else if (this.peek().kind === "ident") {
        this.tableAlias = this.ident().name;
      }
      const j = this.peek();
      if (
        (j.kind === "keyword" && ["JOIN", "INNER", "LEFT", "RIGHT"].includes(j.value)) ||
        (j.kind === "punct" && j.value === ",")
      ) {
        fail({ code: "SQL_PARSE_UNSUPPORTED_FEATURE", params: { feature: "JOIN" }, span: j.span });
      }
      stmt.from = { table, span: { start: fromTok.span.start, end: this.prevEnd() } };
      lastClause = "FROM";
    }

    if (this.isKw("WHERE")) {
      const w = this.next();
      const cond = this.expr();
      stmt.where = { cond, span: { start: w.span.start, end: this.prevEnd() } };
      lastClause = "WHERE";
    }

    if (this.isKw("GROUP")) {
      const g = this.next();
      this.expectKw("BY");
      const keys: Expr[] = [];
      do {
        keys.push(this.expr());
      } while (this.isPunct(",") && this.next());
      stmt.groupBy = { keys, span: { start: g.span.start, end: this.prevEnd() } };
      lastClause = "GROUP BY";
    }

    if (this.isKw("HAVING")) {
      const h = this.next();
      const cond = this.expr();
      stmt.having = { cond, span: { start: h.span.start, end: this.prevEnd() } };
      lastClause = "HAVING";
    }

    if (this.isKw("ORDER")) {
      const o = this.next();
      this.expectKw("BY");
      const orderItems: OrderItem[] = [];
      do {
        const e = this.expr();
        let desc = false;
        if (this.isKw("ASC")) this.next();
        else if (this.isKw("DESC")) {
          this.next();
          desc = true;
        }
        orderItems.push({ e, desc, span: { start: e.span.start, end: this.prevEnd() } });
      } while (this.isPunct(",") && this.next());
      stmt.orderBy = { items: orderItems, span: { start: o.span.start, end: this.prevEnd() } };
      lastClause = "ORDER BY";
    }

    if (this.isKw("LIMIT")) {
      const l = this.next();
      let count = this.integer();
      let offset = 0;
      if (this.isPunct(",")) {
        // MySQL: LIMIT offset, count
        this.next();
        offset = count;
        count = this.integer();
      } else if (this.isKw("OFFSET")) {
        this.next();
        offset = this.integer();
      }
      stmt.limit = { count, offset, span: { start: l.span.start, end: this.prevEnd() } };
      lastClause = "LIMIT";
    }

    // A clause keyword left over means it was written in the wrong place.
    const t = this.peek();
    if (t.kind === "keyword" && CLAUSE_STARTS[t.value] && CLAUSE_STARTS[t.value] !== lastClause) {
      fail({
        code: "SQL_PARSE_CLAUSE_ORDER",
        params: { clause: CLAUSE_STARTS[t.value], after: lastClause },
        span: t.span,
      });
    }

    stmt.span = { start: start.start, end: this.prevEnd() };
    return stmt;
  }

  private selectItem(): SelectItem {
    const t = this.peek();
    if (t.kind === "op" && t.value === "*") {
      this.next();
      return { k: "star", span: t.span };
    }
    const e = this.expr();
    let alias: Ident | undefined;
    if (this.isKw("AS")) {
      this.next();
      const a = this.peek();
      if (a.kind === "string") {
        this.next();
        alias = { name: a.value, span: a.span };
      } else {
        alias = this.ident();
      }
    } else if (this.peek().kind === "ident") {
      alias = this.ident();
    }
    return { k: "expr", e, alias, span: { start: e.span.start, end: this.prevEnd() } };
  }

  // ── INSERT / UPDATE / DELETE ─────────────────────────────────────────

  private insert(): InsertStmt {
    const start = this.next().span; // INSERT
    this.expectKw("INTO");
    const table = this.ident();
    let columns: Ident[] | undefined;
    if (this.isPunct("(")) {
      this.next();
      columns = [];
      do {
        columns.push(this.ident());
      } while (this.isPunct(",") && this.next());
      this.expectPunct(")");
    }
    const v = this.expectKw("VALUES");
    const rows: InsertStmt["rows"] = [];
    do {
      const open = this.expectPunct("(");
      const values: Expr[] = [];
      do {
        values.push(this.expr());
      } while (this.isPunct(",") && this.next());
      const close = this.expectPunct(")");
      rows.push({ values, span: join(open.span, close.span) });
    } while (this.isPunct(",") && this.next());
    return {
      k: "insert",
      span: { start: start.start, end: this.prevEnd() },
      table,
      columns,
      rows,
      valuesSpan: { start: v.span.start, end: this.prevEnd() },
    };
  }

  private update(): UpdateStmt {
    const start = this.next().span; // UPDATE
    const table = this.ident();
    const s = this.expectKw("SET");
    const sets: UpdateStmt["sets"] = [];
    do {
      const column = this.ident();
      if (!this.isOp("=")) {
        const t = this.peek();
        fail({ code: "SQL_PARSE_UNEXPECTED_TOKEN", params: { found: this.found(t), expected: "=" }, span: t.span });
      }
      this.next();
      sets.push({ column, e: this.expr() });
    } while (this.isPunct(",") && this.next());
    const setSpan = { start: s.span.start, end: this.prevEnd() };
    let where: UpdateStmt["where"];
    if (this.isKw("WHERE")) {
      const w = this.next();
      const cond = this.expr();
      where = { cond, span: { start: w.span.start, end: this.prevEnd() } };
    }
    return { k: "update", span: { start: start.start, end: this.prevEnd() }, table, sets, setSpan, where };
  }

  private delete(): DeleteStmt {
    const start = this.next().span; // DELETE
    this.expectKw("FROM");
    const table = this.ident();
    let where: DeleteStmt["where"];
    if (this.isKw("WHERE")) {
      const w = this.next();
      const cond = this.expr();
      where = { cond, span: { start: w.span.start, end: this.prevEnd() } };
    }
    return { k: "delete", span: { start: start.start, end: this.prevEnd() }, table, where };
  }

  // ── Expressions (MySQL precedence: OR < AND < NOT < comparison < +- < */%) ─

  expr(): Expr {
    return this.or();
  }

  private or(): Expr {
    let l = this.and();
    while (this.isKw("OR")) {
      this.next();
      const r = this.and();
      l = { k: "bin", op: "OR", l, r, span: join(l.span, r.span) };
    }
    return l;
  }

  private and(): Expr {
    let l = this.not();
    while (this.isKw("AND")) {
      this.next();
      const r = this.not();
      l = { k: "bin", op: "AND", l, r, span: join(l.span, r.span) };
    }
    return l;
  }

  private not(): Expr {
    if (this.isKw("NOT")) {
      const t = this.next();
      const e = this.not();
      return { k: "unary", op: "NOT", e, span: join(t.span, e.span) };
    }
    return this.comparison();
  }

  private comparison(): Expr {
    const l = this.additive();
    const t = this.peek();

    if (t.kind === "op" && ["=", "!=", "<>", "<", "<=", ">", ">="].includes(t.value)) {
      this.next();
      const r = this.additive();
      const op = (t.value === "<>" ? "!=" : t.value) as BinaryOp;
      return { k: "bin", op, l, r, span: join(l.span, r.span) };
    }

    if (this.isKw("IS")) {
      this.next();
      let not = false;
      if (this.isKw("NOT")) {
        this.next();
        not = true;
      }
      const n = this.expectKw("NULL");
      return { k: "isnull", e: l, not, span: join(l.span, n.span) };
    }

    let not = false;
    if (this.isKw("NOT") && (this.isKw("LIKE", 1) || this.isKw("BETWEEN", 1) || this.isKw("IN", 1))) {
      this.next();
      not = true;
    }

    if (this.isKw("LIKE")) {
      this.next();
      const r = this.additive();
      const like: Expr = { k: "bin", op: "LIKE", l, r, span: join(l.span, r.span) };
      return not ? { k: "unary", op: "NOT", e: like, span: like.span } : like;
    }
    if (this.isKw("BETWEEN")) {
      this.next();
      const lo = this.additive();
      this.expectKw("AND");
      const hi = this.additive();
      return { k: "between", e: l, lo, hi, not, span: join(l.span, hi.span) };
    }
    if (this.isKw("IN")) {
      this.next();
      this.expectPunct("(");
      if (this.isKw("SELECT")) {
        fail({ code: "SQL_PARSE_UNSUPPORTED_FEATURE", params: { feature: "subquery" }, span: this.peek().span });
      }
      const list: Expr[] = [];
      do {
        list.push(this.expr());
      } while (this.isPunct(",") && this.next());
      const close = this.expectPunct(")");
      return { k: "in", e: l, list, not, span: join(l.span, close.span) };
    }
    return l;
  }

  private additive(): Expr {
    let l = this.multiplicative();
    while (this.isOp("+") || this.isOp("-")) {
      const op = this.next().value as BinaryOp;
      const r = this.multiplicative();
      l = { k: "bin", op, l, r, span: join(l.span, r.span) };
    }
    return l;
  }

  private multiplicative(): Expr {
    let l = this.unary();
    while (this.isOp("*") || this.isOp("/") || this.isOp("%")) {
      const op = this.next().value as BinaryOp;
      const r = this.unary();
      l = { k: "bin", op, l, r, span: join(l.span, r.span) };
    }
    return l;
  }

  private unary(): Expr {
    if (this.isOp("-")) {
      const t = this.next();
      const e = this.unary();
      return { k: "unary", op: "-", e, span: join(t.span, e.span) };
    }
    if (this.isOp("+")) {
      this.next();
      return this.unary();
    }
    return this.primary();
  }

  private primary(): Expr {
    const t = this.peek();

    if (t.kind === "number") {
      this.next();
      return { k: "num", v: Number(t.value), span: t.span };
    }
    if (t.kind === "string") {
      this.next();
      return { k: "str", v: t.value, span: t.span };
    }
    if (t.kind === "keyword") {
      if (t.value === "NULL") {
        this.next();
        return { k: "null", span: t.span };
      }
      if (t.value === "TRUE" || t.value === "FALSE") {
        this.next();
        return { k: "bool", v: t.value === "TRUE", span: t.span };
      }
      if (t.value === "SELECT") {
        fail({ code: "SQL_PARSE_UNSUPPORTED_FEATURE", params: { feature: "subquery" }, span: t.span });
      }
    }
    if (t.kind === "punct" && t.value === "(") {
      this.next();
      if (this.isKw("SELECT")) {
        fail({ code: "SQL_PARSE_UNSUPPORTED_FEATURE", params: { feature: "subquery" }, span: this.peek().span });
      }
      const e = this.expr();
      const close = this.expectPunct(")");
      // Widen the span to include the parentheses for accurate source slices.
      return { ...e, span: join(t.span, close.span) } as Expr;
    }
    if (t.kind === "ident") {
      this.next();
      if (this.isPunct("(")) return this.call(t);
      if (this.isPunct(".")) {
        this.next();
        const col = this.peek();
        if (col.kind === "op" && col.value === "*") {
          fail({ code: "SQL_STAR_NOT_ALLOWED", params: {}, span: col.span });
        }
        const name = this.ident();
        return { k: "col", table: t.value, name: name.name, span: join(t.span, name.span) };
      }
      return { k: "col", name: t.value, span: t.span };
    }
    if (t.kind === "op" && t.value === "*") {
      fail({ code: "SQL_STAR_NOT_ALLOWED", params: {}, span: t.span });
    }
    return fail({ code: "SQL_PARSE_EXPECTED_EXPRESSION", params: { found: this.found(t) }, span: t.span });
  }

  private call(nameTok: Token): Expr {
    this.next(); // (
    const name = nameTok.value.toUpperCase();
    const args: Expr[] = [];
    let distinct = false;
    if (this.isKw("DISTINCT")) {
      this.next();
      distinct = true;
    }
    if (!this.isPunct(")")) {
      do {
        const a = this.peek();
        if (a.kind === "op" && a.value === "*" && name === "COUNT" && args.length === 0) {
          this.next();
          args.push({ k: "star", span: a.span });
        } else {
          args.push(this.expr());
        }
      } while (this.isPunct(",") && this.next());
    }
    const close = this.expectPunct(")");
    return { k: "call", name, args, distinct, span: join(nameTok.span, close.span) };
  }
}
