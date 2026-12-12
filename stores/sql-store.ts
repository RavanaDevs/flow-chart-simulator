import { create } from "zustand";
import { compile, Plan } from "@/lib/sql/compile";
import { sampleDatabase } from "@/lib/sql/sample-db";
import { ExecState, initState, runToEnd, step, stepStage } from "@/lib/sql/step";
import { Database } from "@/lib/sql/types";
import { SQL_EXAMPLES } from "@/lib/sql/examples";

/**
 * The SQL simulator's store. Like run-store, it imports only zustand and
 * lib/: every transition is a pure function from lib/sql applied to the
 * current state, and `history` keeps old states for step-back.
 */

export const SQL_STORAGE_KEY = "flowchart-sim:sql:v1";

type SqlState = {
  sql: string;
  db: Database;
  /** Database as it was when the current run started — restored by step-back. */
  dbBeforeRun: Database | null;
  plan: Plan | null;
  exec: ExecState | null;
  history: ExecState[];
  isPlaying: boolean;
  speedMs: number;
  /** Stage the student clicked to inspect; null follows the running stage. */
  selectedStage: number | null;

  setSql: (sql: string) => void;
  play: () => void;
  pause: () => void;
  /** One step of a playing run; keeps playing until the run ends. */
  tick: () => void;
  stepRow: () => void;
  stepClause: () => void;
  finish: () => void;
  stepBack: () => void;
  reset: () => void;
  resetDatabase: () => void;
  loadExample: (sql: string) => void;
  selectStage: (index: number | null) => void;
  setSpeed: (ms: number) => void;
  hydrate: (saved: { sql?: string; db?: Database }) => void;
};

type Advance = (plan: Plan, state: ExecState) => ExecState;

export const useSqlStore = create<SqlState>((set, get) => {
  /** Compiles and starts a fresh run if none is in progress. */
  const ensureRun = (): { plan: Plan; exec: ExecState } | null => {
    const { plan, exec, sql, db } = get();
    if (plan && exec && exec.status !== "done" && exec.status !== "error") return { plan, exec };
    const res = compile(sql, db);
    if (!res.ok) return null;
    const fresh = { plan: res.plan, exec: initState(db) };
    set({ ...fresh, history: [], dbBeforeRun: db, selectedStage: null });
    return fresh;
  };

  const advance = (fn: Advance) => {
    const run = ensureRun();
    if (!run) return;
    const next = fn(run.plan, run.exec);
    const finished = next.status === "done" || next.status === "error";
    set((s) => ({
      exec: next,
      history: [...s.history, run.exec],
      isPlaying: finished ? false : s.isPlaying,
      // INSERT / UPDATE / DELETE change the database only once they finish.
      db: next.status === "done" && run.plan.statement !== "select" ? next.db : s.db,
    }));
  };

  return {
    sql: SQL_EXAMPLES[2].sql,
    db: sampleDatabase(),
    dbBeforeRun: null,
    plan: null,
    exec: null,
    history: [],
    isPlaying: false,
    speedMs: 700,
    selectedStage: null,

    setSql: (sql) => {
      if (get().exec) return; // locked while a run is on screen
      set({ sql });
    },

    play: () => {
      const { exec } = get();
      if (exec && (exec.status === "done" || exec.status === "error")) {
        set({ plan: null, exec: null });
      }
      if (ensureRun()) set({ isPlaying: true, selectedStage: null });
    },

    pause: () => set({ isPlaying: false }),

    tick: () => advance(step),

    stepRow: () => {
      set({ isPlaying: false, selectedStage: null });
      advance(step);
    },

    stepClause: () => {
      set({ isPlaying: false, selectedStage: null });
      advance(stepStage);
    },

    finish: () => {
      set({ isPlaying: false, selectedStage: null });
      advance(runToEnd);
    },

    stepBack: () => {
      const { history, exec, plan, dbBeforeRun } = get();
      if (history.length === 0 || !exec || !plan) return;
      const prev = history[history.length - 1];
      set({
        exec: prev,
        history: history.slice(0, -1),
        isPlaying: false,
        selectedStage: null,
        db: exec.status === "done" && plan.statement !== "select" && dbBeforeRun ? dbBeforeRun : get().db,
      });
    },

    reset: () =>
      set({ plan: null, exec: null, history: [], isPlaying: false, selectedStage: null, dbBeforeRun: null }),

    resetDatabase: () => {
      get().reset();
      set({ db: sampleDatabase() });
    },

    loadExample: (sql) => {
      get().reset();
      set({ sql });
    },

    selectStage: (index) => set({ selectedStage: index, isPlaying: false }),

    setSpeed: (ms) => set({ speedMs: ms }),

    hydrate: (saved) =>
      set((s) => ({
        sql: typeof saved.sql === "string" ? saved.sql : s.sql,
        db: saved.db ?? s.db,
      })),
  };
});
