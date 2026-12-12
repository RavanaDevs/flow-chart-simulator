/**
 * Core data types for the SQL simulator. Pure data — no behaviour.
 *
 * `boolean` exists as a runtime value so WHERE can show TRUE / FALSE / NULL
 * while it evaluates, but MySQL has no boolean column type: results display a
 * boolean as 1 / 0, exactly as the mysql client does.
 */

export type SqlValue = number | string | boolean | null;

export type Span = { start: number; end: number };

export type ColumnType =
  | { base: "INT" }
  | { base: "DECIMAL"; precision: number; scale: number }
  | { base: "VARCHAR"; length: number }
  | { base: "DATE" };

export type ColumnDef = {
  name: string;
  type: ColumnType;
  primaryKey?: boolean;
  notNull?: boolean;
  autoIncrement?: boolean;
};

/** A row keeps a stable id across every stage so the UI can animate it. */
export type Row = {
  id: string;
  cells: SqlValue[];
};

export type Table = {
  name: string;
  columns: ColumnDef[];
  rows: Row[];
  /** Next numeric suffix for a fresh row id. */
  nextRowId: number;
};

export type Database = {
  tables: Table[];
};

export function findTable(db: Database, name: string): Table | undefined {
  const lower = name.toLowerCase();
  return db.tables.find((t) => t.name.toLowerCase() === lower);
}

export function formatColumnType(type: ColumnType): string {
  switch (type.base) {
    case "INT":
      return "INT";
    case "DECIMAL":
      return `DECIMAL(${type.precision},${type.scale})`;
    case "VARCHAR":
      return `VARCHAR(${type.length})`;
    case "DATE":
      return "DATE";
  }
}
