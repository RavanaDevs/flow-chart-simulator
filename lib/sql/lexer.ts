import { SqlError } from "./errors";
import { Span } from "./types";

export type TokenKind =
  | "keyword"
  | "ident"
  | "number"
  | "string"
  | "op"
  | "punct"
  | "comment"
  | "error"
  | "eof";

export type Token = {
  kind: TokenKind;
  /** Keywords are upper-cased; identifiers keep the student's spelling. */
  value: string;
  span: Span;
};

export const KEYWORDS = new Set([
  "SELECT", "DISTINCT", "FROM", "WHERE", "GROUP", "BY", "HAVING", "ORDER",
  "ASC", "DESC", "LIMIT", "OFFSET", "AS", "AND", "OR", "NOT", "NULL", "IS",
  "TRUE", "FALSE", "LIKE", "BETWEEN", "IN", "INSERT", "INTO", "VALUES",
  "UPDATE", "SET", "DELETE",
  // Recognised only so the parser can say "not supported yet" clearly.
  "JOIN", "INNER", "LEFT", "RIGHT", "ON", "UNION", "CREATE", "DROP", "ALTER",
  "TABLE",
]);

const OPERATORS = ["<=", ">=", "<>", "!=", "=", "<", ">", "+", "-", "*", "/", "%"];
const PUNCT = new Set([",", "(", ")", ";", "."]);

export type LexResult = { tokens: Token[]; errors: SqlError[] };

/**
 * Never throws: an unlexable character becomes an `error` token so the editor
 * can still syntax-highlight the rest of the text. The parser reports the
 * first lex error.
 */
export function lex(src: string): LexResult {
  const tokens: Token[] = [];
  const errors: SqlError[] = [];
  let i = 0;

  const push = (kind: TokenKind, value: string, start: number, end: number) =>
    tokens.push({ kind, value, span: { start, end } });

  while (i < src.length) {
    const ch = src[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // -- comment (MySQL needs whitespace after --), # comment, /* block */
    if ((ch === "-" && src[i + 1] === "-" && /\s|$/.test(src[i + 2] ?? "")) || ch === "#") {
      const start = i;
      while (i < src.length && src[i] !== "\n") i++;
      push("comment", src.slice(start, i), start, i);
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      const start = i;
      const close = src.indexOf("*/", i + 2);
      if (close === -1) {
        i = src.length;
        errors.push({ code: "SQL_LEX_UNTERMINATED_COMMENT", params: {}, span: { start, end: i } });
        push("error", src.slice(start), start, i);
      } else {
        i = close + 2;
        push("comment", src.slice(start, i), start, i);
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      const start = i;
      const quote = ch;
      let text = "";
      i++;
      let closed = false;
      while (i < src.length) {
        const c = src[i];
        if (c === "\\" && i + 1 < src.length) {
          text += src[i + 1];
          i += 2;
          continue;
        }
        if (c === quote) {
          if (src[i + 1] === quote) {
            text += quote;
            i += 2;
            continue;
          }
          closed = true;
          i++;
          break;
        }
        text += c;
        i++;
      }
      if (!closed) {
        errors.push({ code: "SQL_LEX_UNTERMINATED_STRING", params: {}, span: { start, end: i } });
        push("error", src.slice(start, i), start, i);
      } else {
        push("string", text, start, i);
      }
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const start = i;
      while (i < src.length && /[0-9]/.test(src[i])) i++;
      if (src[i] === "." && /[0-9]/.test(src[i + 1] ?? "")) {
        i++;
        while (i < src.length && /[0-9]/.test(src[i])) i++;
      }
      push("number", src.slice(start, i), start, i);
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
      const word = src.slice(start, i);
      const upper = word.toUpperCase();
      if (KEYWORDS.has(upper)) push("keyword", upper, start, i);
      else push("ident", word, start, i);
      continue;
    }

    if (ch === "`") {
      const start = i;
      const close = src.indexOf("`", i + 1);
      if (close === -1) {
        i = src.length;
        errors.push({ code: "SQL_LEX_UNTERMINATED_STRING", params: {}, span: { start, end: i } });
        push("error", src.slice(start), start, i);
      } else {
        push("ident", src.slice(start + 1, close), start, close + 1);
        i = close + 1;
      }
      continue;
    }

    const op = OPERATORS.find((o) => src.startsWith(o, i));
    if (op) {
      push("op", op, i, i + op.length);
      i += op.length;
      continue;
    }

    if (PUNCT.has(ch)) {
      push("punct", ch, i, i + 1);
      i++;
      continue;
    }

    errors.push({ code: "SQL_LEX_UNKNOWN_CHARACTER", params: { char: ch }, span: { start: i, end: i + 1 } });
    push("error", ch, i, i + 1);
    i++;
  }

  tokens.push({ kind: "eof", value: "", span: { start: src.length, end: src.length } });
  return { tokens, errors };
}
