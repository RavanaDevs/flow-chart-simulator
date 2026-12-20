"use client";

import { useEffect } from "react";
import { SQL_STORAGE_KEY, useSqlStore } from "@/stores/sql-store";
import { isDatabase } from "@/lib/sql/persist";

/** Plays the run one step per tick while `isPlaying`. */
export function useSqlRunner() {
  const isPlaying = useSqlStore((s) => s.isPlaying);
  const stepCount = useSqlStore((s) => s.exec?.stepCount ?? 0);
  const speedMs = useSqlStore((s) => s.speedMs);

  useEffect(() => {
    if (!isPlaying) return;
    const id = setTimeout(() => useSqlStore.getState().tick(), speedMs);
    return () => clearTimeout(id);
  }, [isPlaying, stepCount, speedMs]);
}

/** Restores the query and database from localStorage, then keeps them saved. */
export function useSqlPersistence() {
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SQL_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { sql?: unknown; db?: unknown };
        useSqlStore.getState().hydrate({
          sql: typeof saved.sql === "string" ? saved.sql : undefined,
          db: isDatabase(saved.db) ? saved.db : undefined,
        });
      }
    } catch {
      // Corrupt or unavailable storage: keep the sample data.
    }

    let last = "";
    return useSqlStore.subscribe((s) => {
      const payload = JSON.stringify({ sql: s.sql, db: s.db });
      if (payload === last) return;
      last = payload;
      try {
        localStorage.setItem(SQL_STORAGE_KEY, payload);
      } catch {
        // Storage full or blocked; the session still works.
      }
    });
  }, []);
}
