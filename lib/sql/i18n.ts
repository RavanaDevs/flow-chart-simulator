import enCatalog from "../../messages/en.json";
import siCatalog from "../../messages/si.json";
import { Locale, DEFAULT_LOCALE } from "../i18n/locale";
import { END_OF_QUERY, SqlError, SqlWarning } from "./errors";

/**
 * SQL text lives in the `sql` section of messages/en.json and si.json, next to
 * the flowchart text but checked by its own parity test (lib/sql/i18n.test.ts).
 * Adding a key: add it to SQL_UI_KEYS, en.json and si.json together.
 */
export const SQL_UI_KEYS = [
  "sql.title",
  "sql.subtitle",
  "sql.nav.flowchart",
  "sql.nav.sql",
  "sql.db.title",
  "sql.db.reset",
  "sql.db.resetDone",
  "sql.db.primaryKey",
  "sql.db.insertName",
  "sql.db.preview",
  "sql.examples.title",
  "sql.example.selectAll",
  "sql.example.columns",
  "sql.example.where",
  "sql.example.andOr",
  "sql.example.nulls",
  "sql.example.like",
  "sql.example.orderLimit",
  "sql.example.count",
  "sql.example.groupBy",
  "sql.example.having",
  "sql.example.insert",
  "sql.example.update",
  "sql.example.delete",
  "sql.editor.title",
  "sql.editor.placeholder",
  "sql.editor.ok",
  "sql.editor.locked",
  "sql.run",
  "sql.pause",
  "sql.stepRow",
  "sql.stepStage",
  "sql.stepBack",
  "sql.finish",
  "sql.reset",
  "sql.speed",
  "sql.speed.slow",
  "sql.speed.normal",
  "sql.speed.fast",
  "sql.pipeline.title",
  "sql.pipeline.note",
  "sql.pipeline.allRows",
  "sql.stage.from",
  "sql.stage.where",
  "sql.stage.group",
  "sql.stage.groupAll",
  "sql.stage.having",
  "sql.stage.select",
  "sql.stage.selectGrouped",
  "sql.stage.distinct",
  "sql.stage.order",
  "sql.stage.limit",
  "sql.stage.values",
  "sql.stage.insert",
  "sql.stage.update",
  "sql.stage.delete",
  "sql.inspect.idle",
  "sql.inspect.in",
  "sql.inspect.out",
  "sql.inspect.groups",
  "sql.inspect.newRows",
  "sql.inspect.table",
  "sql.inspect.working",
  "sql.inspect.progress",
  "sql.inspect.waiting",
  "sql.inspect.notSelected",
  "sql.verdict.true",
  "sql.verdict.false",
  "sql.verdict.null",
  "sql.diff.added",
  "sql.diff.changed",
  "sql.diff.unchanged",
  "sql.diff.deleted",
  "sql.rowCount.one",
  "sql.rowCount.other",
  "sql.groupCount.one",
  "sql.groupCount.other",
  "sql.empty",
  "sql.result.title",
  "sql.result.empty",
  "sql.result.rowsInSet.one",
  "sql.result.rowsInSet.other",
  "sql.result.affected.one",
  "sql.result.affected.other",
  "sql.result.matched",
  "sql.result.saved",
  "sql.error.title",
  "sql.error.atRow",
  "sql.warning.title",
  "sql.endOfQuery",
] as const;

export type SqlUiKey = (typeof SQL_UI_KEYS)[number];

type SqlCatalog = {
  errors: Record<string, { message: string; hint: string }>;
  ui: Record<string, string>;
};

const catalogs: Record<Locale, SqlCatalog> = {
  en: (enCatalog as unknown as { sql: SqlCatalog }).sql,
  si: (siCatalog as unknown as { sql: SqlCatalog }).sql,
};

function fill(text: string, params: Record<string, unknown>): string {
  let out = text;
  for (const [key, value] of Object.entries(params)) {
    out = out.replaceAll(`{${key}}`, value === null || value === undefined ? "" : String(value));
  }
  return out;
}

export function tSql(key: SqlUiKey, locale: Locale = DEFAULT_LOCALE, params?: Record<string, string | number>): string {
  const text = catalogs[locale]?.ui[key] ?? catalogs.en.ui[key] ?? key;
  return params ? fill(text, params) : text;
}

export function resolveSqlMessage(
  err: SqlError | SqlWarning,
  locale: Locale = DEFAULT_LOCALE
): { message: string; hint: string } {
  const entry = catalogs[locale]?.errors[err.code] ?? catalogs.en.errors[err.code];
  if (!entry) return { message: err.code, hint: "" };
  const params: Record<string, unknown> = { ...err.params };
  if (params.found === END_OF_QUERY) params.found = tSql("sql.endOfQuery", locale);
  return { message: fill(entry.message, params), hint: fill(entry.hint, params) };
}
