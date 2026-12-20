"use client";

import { useUiStore } from "@/stores/ui-store";
import { resolveSqlMessage, SqlUiKey, tSql } from "@/lib/sql/i18n";
import { SqlError, SqlWarning } from "@/lib/sql/errors";

type Countable = "sql.rowCount" | "sql.groupCount" | "sql.result.rowsInSet" | "sql.result.affected";

export function useSqlT() {
  const locale = useUiStore((s) => s.locale);
  return {
    locale,
    t: (key: SqlUiKey, params?: Record<string, string | number>) => tSql(key, locale, params),
    msg: (err: SqlError | SqlWarning) => resolveSqlMessage(err, locale),
    count: (base: Countable, n: number) =>
      tSql(`${base}.${n === 1 ? "one" : "other"}` as SqlUiKey, locale, { n }),
  };
}
