"use client";

import React from "react";
import { formatCell } from "@/lib/sql/eval";
import { SqlValue } from "@/lib/sql/types";
import { cn } from "@/lib/utils";

export type TableRowView = {
  id: string;
  cells: SqlValue[];
  className?: string;
  /** Content of the narrow first column (verdict icon, group dot, badge). */
  lead?: React.ReactNode;
  /** Replaces a cell's normal rendering, e.g. to show "old → new". */
  renderCell?: (index: number, value: SqlValue) => React.ReactNode;
  focused?: boolean;
};

export function Cell({ value }: { value: SqlValue }) {
  if (value === null) return <span className="italic text-muted-foreground/70">NULL</span>;
  return <>{formatCell(value)}</>;
}

export const DataTable: React.FC<{
  columns: string[];
  rows: TableRowView[];
  withLead?: boolean;
  dimColumns?: Set<number>;
  emptyText?: string;
  compact?: boolean;
  className?: string;
}> = ({ columns, rows, withLead, dimColumns, emptyText, compact, className }) => {
  return (
    <div className={cn("overflow-auto rounded-lg border border-border bg-card", className)}>
      <table className={cn("w-full border-collapse font-mono", compact ? "text-[11px]" : "text-xs")}>
        <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
          <tr>
            {withLead && <th className="w-8" />}
            {columns.map((c, i) => (
              <th
                key={`${c}-${i}`}
                className={cn(
                  "border-b border-border px-2.5 py-1.5 text-left font-semibold whitespace-nowrap text-foreground",
                  dimColumns?.has(i) && "text-muted-foreground/50"
                )}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + (withLead ? 1 : 0)}
                className="px-3 py-4 text-center font-sans text-xs text-muted-foreground"
              >
                {emptyText}
              </td>
            </tr>
          )}
          {rows.map((row) => (
            <tr
              key={row.id}
              data-row-id={row.id}
              className={cn(
                "border-b border-border/60 transition-all duration-300 last:border-b-0",
                row.focused && "relative z-[1] outline-2 -outline-offset-2 outline-primary",
                row.className
              )}
            >
              {withLead && <td className="w-8 px-1.5 text-center align-middle">{row.lead}</td>}
              {row.cells.map((v, i) => (
                <td
                  key={i}
                  className={cn(
                    "px-2.5 whitespace-nowrap",
                    compact ? "py-1" : "py-1.5",
                    dimColumns?.has(i) && "text-muted-foreground/40"
                  )}
                >
                  {row.renderCell ? row.renderCell(i, v) : <Cell value={v} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
