import { describe, expect, it } from "vitest";
import enCatalog from "../../messages/en.json";
import siCatalog from "../../messages/si.json";
import { SqlErrorCode, SqlWarningCode } from "./errors";
import { SQL_EXAMPLES } from "./examples";
import { resolveSqlMessage, SQL_UI_KEYS } from "./i18n";

// Hand-maintained like lib/i18n/parity.test.ts: a new code fails here until
// both catalogues have it.
const ALL_SQL_CODES: (SqlErrorCode | SqlWarningCode)[] = [
  "SQL_LEX_UNKNOWN_CHARACTER",
  "SQL_LEX_UNTERMINATED_STRING",
  "SQL_LEX_UNTERMINATED_COMMENT",
  "SQL_PARSE_EMPTY",
  "SQL_PARSE_UNEXPECTED_TOKEN",
  "SQL_PARSE_EXPECTED_EXPRESSION",
  "SQL_PARSE_EXPECTED_NAME",
  "SQL_PARSE_EXPECTED_NUMBER",
  "SQL_PARSE_UNSUPPORTED_STATEMENT",
  "SQL_PARSE_UNSUPPORTED_FEATURE",
  "SQL_PARSE_MULTIPLE_STATEMENTS",
  "SQL_PARSE_CLAUSE_ORDER",
  "SQL_UNKNOWN_TABLE",
  "SQL_UNKNOWN_TABLE_DID_YOU_MEAN",
  "SQL_UNKNOWN_COLUMN",
  "SQL_UNKNOWN_COLUMN_DID_YOU_MEAN",
  "SQL_ALIAS_IN_WHERE",
  "SQL_AGGREGATE_IN_WHERE",
  "SQL_AGGREGATE_NESTED",
  "SQL_AGGREGATE_IN_GROUP_BY",
  "SQL_NOT_GROUPED",
  "SQL_STAR_NOT_ALLOWED",
  "SQL_UNKNOWN_FUNCTION",
  "SQL_WRONG_ARG_COUNT",
  "SQL_ORDER_POSITION_OUT_OF_RANGE",
  "SQL_TEXT_IN_ARITHMETIC",
  "SQL_COLUMN_COUNT_MISMATCH",
  "SQL_DUPLICATE_COLUMN",
  "SQL_DUPLICATE_KEY",
  "SQL_NULL_NOT_ALLOWED",
  "SQL_NO_DEFAULT_VALUE",
  "SQL_BAD_NUMBER",
  "SQL_BAD_DATE",
  "SQL_DATA_TOO_LONG",
  "SQL_WARN_UPDATE_ALL_ROWS",
  "SQL_WARN_DELETE_ALL_ROWS",
];

type Catalog = { sql: { errors: Record<string, { message: string; hint: string }>; ui: Record<string, string> } };
const CATALOGS = { en: enCatalog as unknown as Catalog, si: siCatalog as unknown as Catalog };

describe("SQL i18n catalogue parity", () => {
  for (const [locale, catalog] of Object.entries(CATALOGS)) {
    describe(`locale: ${locale}`, () => {
      it("has a message and hint for every SQL error and warning code", () => {
        for (const code of ALL_SQL_CODES) {
          const entry = catalog.sql.errors[code];
          expect(entry, code).toBeDefined();
          expect(entry.message, code).toBeTruthy();
          expect(entry.hint, code).toBeTruthy();
        }
      });

      it("has no orphaned SQL error keys", () => {
        for (const key of Object.keys(catalog.sql.errors)) {
          expect(ALL_SQL_CODES).toContain(key);
        }
      });

      it("has every SQL UI key and no orphans", () => {
        const keys = Object.keys(catalog.sql.ui);
        for (const key of SQL_UI_KEYS) expect(catalog.sql.ui[key], key).toBeTruthy();
        for (const key of keys) expect(SQL_UI_KEYS as readonly string[]).toContain(key);
      });

      it("has a title for every example", () => {
        for (const ex of SQL_EXAMPLES) expect(catalog.sql.ui[`sql.example.${ex.id}`], ex.id).toBeTruthy();
      });
    });
  }

  it("fills params and localises the end-of-query marker", () => {
    const msg = resolveSqlMessage({
      code: "SQL_PARSE_EXPECTED_EXPRESSION",
      params: { found: "\u0000EOF" },
    });
    expect(msg.message).toContain("the end of the query");
    expect(msg.message).not.toContain("{found}");
  });
});
