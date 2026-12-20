import { Database } from "./types";

/** Shape check for a database read back from storage. */
export function isDatabase(value: unknown): value is Database {
  if (!value || typeof value !== "object") return false;
  const tables = (value as { tables?: unknown }).tables;
  if (!Array.isArray(tables) || tables.length === 0) return false;
  return tables.every((t) => {
    if (!t || typeof t !== "object") return false;
    const { name, columns, rows, nextRowId } = t as Record<string, unknown>;
    return (
      typeof name === "string" &&
      typeof nextRowId === "number" &&
      Array.isArray(columns) &&
      columns.every((c) => c && typeof c.name === "string" && c.type && typeof c.type.base === "string") &&
      Array.isArray(rows) &&
      rows.every(
        (r) => r && typeof r.id === "string" && Array.isArray(r.cells) && r.cells.length === columns.length
      )
    );
  });
}
