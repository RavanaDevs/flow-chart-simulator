import { create } from "zustand";
import { Locale, DEFAULT_LOCALE } from "@/lib/i18n/locale";

export const LOCALE_STORAGE_KEY = "flowchart-sim:locale";
export const PREFS_STORAGE_KEY = "flowchart-sim:prefs:v1";

/**
 * Student is the everyday editor. Teacher adds the smart-board layer: drawing,
 * laser pointer and spotlight tools, larger touch targets, and fullscreen.
 */
export type AppMode = "student" | "teacher";

export const SPEED_OPTIONS = [800, 400, 150, 0] as const;
export type SpeedMs = (typeof SPEED_OPTIONS)[number];

type Prefs = {
  mode: AppMode;
  speedMs: SpeedMs;
  followNode: boolean;
};

const DEFAULT_PREFS: Prefs = {
  mode: "student",
  speedMs: 400,
  followNode: true,
};

type UiState = Prefs & {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  setMode: (mode: AppMode) => void;
  setSpeedMs: (speedMs: SpeedMs) => void;
  setFollowNode: (followNode: boolean) => void;
  /** Reads saved preferences once on the client. Safe to call repeatedly. */
  hydrate: () => void;
};

function writeStorage(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in private mode or restricted contexts
  }
}

function persistPrefs(state: Prefs) {
  const prefs: Prefs = {
    mode: state.mode,
    speedMs: state.speedMs,
    followNode: state.followNode,
  };
  writeStorage(PREFS_STORAGE_KEY, JSON.stringify(prefs));
}

function readPrefs(): Partial<Prefs> {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    const p = parsed as Record<string, unknown>;
    const out: Partial<Prefs> = {};
    if (p.mode === "student" || p.mode === "teacher") out.mode = p.mode;
    if (SPEED_OPTIONS.includes(p.speedMs as SpeedMs)) out.speedMs = p.speedMs as SpeedMs;
    if (typeof p.followNode === "boolean") out.followNode = p.followNode;
    return out;
  } catch {
    return {};
  }
}

let hydrated = false;

export const useUiStore = create<UiState>((set, get) => ({
  locale: DEFAULT_LOCALE,
  ...DEFAULT_PREFS,

  setLocale: (locale: Locale) => {
    set({ locale });
    writeStorage(LOCALE_STORAGE_KEY, locale);
  },

  setMode: (mode) => {
    set({ mode });
    persistPrefs(get());
  },

  setSpeedMs: (speedMs) => {
    set({ speedMs });
    persistPrefs(get());
  },

  setFollowNode: (followNode) => {
    set({ followNode });
    persistPrefs(get());
  },

  hydrate: () => {
    if (hydrated || typeof window === "undefined") return;
    hydrated = true;

    let locale: Locale | undefined;
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === "en" || saved === "si") locale = saved;
    } catch {
      // Storage access fallback
    }

    set({ ...readPrefs(), ...(locale ? { locale } : {}) });
  },
}));
