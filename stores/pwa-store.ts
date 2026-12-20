import { create } from "zustand";

/** Chrome/Edge's install prompt event. Not in the DOM lib typings. */
export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type PwaState = {
  /** Held from `beforeinstallprompt` so the Settings menu can offer Install. */
  installEvent: BeforeInstallPromptEvent | null;
  /** Running as an installed app (standalone display mode). */
  installed: boolean;
  /** A service worker controls this page, so it will load without a network. */
  offlineReady: boolean;
  online: boolean;
  setInstallEvent: (e: BeforeInstallPromptEvent | null) => void;
  setInstalled: (installed: boolean) => void;
  setOfflineReady: (ready: boolean) => void;
  setOnline: (online: boolean) => void;
};

export const usePwaStore = create<PwaState>((set) => ({
  installEvent: null,
  installed: false,
  offlineReady: false,
  online: true,
  setInstallEvent: (installEvent) => set({ installEvent }),
  setInstalled: (installed) => set({ installed }),
  setOfflineReady: (offlineReady) => set({ offlineReady }),
  setOnline: (online) => set({ online }),
}));
