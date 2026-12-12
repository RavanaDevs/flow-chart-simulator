import { Span } from "./types";

/**
 * Structured SQL errors. User-facing text lives only in the `sql.errors`
 * section of messages/en.json and messages/si.json.
 */

type Err<C extends string, P> = {
  code: C;
  params: P;
  span?: Span;
  /** Row the executor was working on when a runtime error happened. */
  rowId?: string;
};

type None = Record<string, never>;

export type SqlError =
  | Err<"SQL_LEX_UNKNOWN_CHARACTER", { char: string }>
  | Err<"SQL_LEX_UNTERMINATED_STRING", None>
  | Err<"SQL_LEX_UNTERMINATED_COMMENT", None>
  | Err<"SQL_PARSE_EMPTY", None>
  | Err<"SQL_PARSE_UNEXPECTED_TOKEN", { found: string; expected: string }>
  | Err<"SQL_PARSE_EXPECTED_EXPRESSION", { found: string }>
  | Err<"SQL_PARSE_EXPECTED_NAME", { found: string }>
  | Err<"SQL_PARSE_EXPECTED_NUMBER", { found: string }>
  | Err<"SQL_PARSE_UNSUPPORTED_STATEMENT", { found: string }>
  | Err<"SQL_PARSE_UNSUPPORTED_FEATURE", { feature: string }>
  | Err<"SQL_PARSE_MULTIPLE_STATEMENTS", None>
  | Err<"SQL_PARSE_CLAUSE_ORDER", { clause: string; after: string }>
  | Err<"SQL_UNKNOWN_TABLE", { name: string }>
  | Err<"SQL_UNKNOWN_TABLE_DID_YOU_MEAN", { name: string; suggestion: string }>
  | Err<"SQL_UNKNOWN_COLUMN", { name: string; table: string }>
  | Err<"SQL_UNKNOWN_COLUMN_DID_YOU_MEAN", { name: string; table: string; suggestion: string }>
  | Err<"SQL_ALIAS_IN_WHERE", { name: string }>
  | Err<"SQL_AGGREGATE_IN_WHERE", { fn: string }>
  | Err<"SQL_AGGREGATE_NESTED", { fn: string }>
  | Err<"SQL_AGGREGATE_IN_GROUP_BY", { fn: string }>
  | Err<"SQL_NOT_GROUPED", { name: string }>
  | Err<"SQL_STAR_NOT_ALLOWED", None>
  | Err<"SQL_UNKNOWN_FUNCTION", { name: string }>
  | Err<"SQL_WRONG_ARG_COUNT", { name: string; expected: string }>
  | Err<"SQL_ORDER_POSITION_OUT_OF_RANGE", { position: number; count: number }>
  | Err<"SQL_TEXT_IN_ARITHMETIC", { op: string; value: string }>
  | Err<"SQL_COLUMN_COUNT_MISMATCH", { expected: number; found: number; row: number }>
  | Err<"SQL_DUPLICATE_COLUMN", { name: string }>
  | Err<"SQL_DUPLICATE_KEY", { value: string; column: string }>
  | Err<"SQL_NULL_NOT_ALLOWED", { column: string }>
  | Err<"SQL_NO_DEFAULT_VALUE", { column: string }>
  | Err<"SQL_BAD_NUMBER", { value: string; column: string }>
  | Err<"SQL_BAD_DATE", { value: string; column: string }>
  | Err<"SQL_DATA_TOO_LONG", { column: string; max: number }>;

export type SqlErrorCode = SqlError["code"];

/** Warnings never stop a query; they explain something surprising. */
export type SqlWarning =
  | Err<"SQL_WARN_UPDATE_ALL_ROWS", { table: string }>
  | Err<"SQL_WARN_DELETE_ALL_ROWS", { table: string }>;

export type SqlWarningCode = SqlWarning["code"];

/**
 * `found` param value meaning "the query ended here". The message resolver
 * swaps it for the localised phrase, so lib/ never holds user-facing words.
 */
export const END_OF_QUERY = "\u0000EOF";

/** Thrown internally and caught at the module boundary — never escapes lib/sql. */
export class SqlFailure extends Error {
  constructor(public readonly error: SqlError) {
    super(error.code);
  }
}

export function fail(error: SqlError): never {
  throw new SqlFailure(error);
}
