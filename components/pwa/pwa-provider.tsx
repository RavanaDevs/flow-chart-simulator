"use client";

import { useEffect } from "react";
import { usePwaStore, BeforeInstallPromptEvent } from "@/stores/pwa-store";
import { useUiStore } from "@/stores/ui-store";

/**
 * Client-only side effects shared by every page: load saved preferences,
 * register the offline service worker, and track install/online state.
 * Renders nothing.
 */
export function PwaProvider() {
  useEffect(() => {
    useUiStore.getState().hydrate();
  }, []);

  useEffect(() => {
    const pwa = usePwaStore.getState();

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    pwa.setInstalled(standalone);
    pwa.setOnline(navigator.onLine);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      usePwaStore.getState().setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      usePwaStore.getState().setInstallEvent(null);
      usePwaStore.getState().setInstalled(true);
    };
    const onOnline = () => usePwaStore.getState().setOnline(true);
    const onOffline = () => usePwaStore.getState().setOnline(false);

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // A worker left over from a production run would serve stale bundles to
    // the dev server and break hot reload, so development removes it.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister()))
        .catch(() => {});
      return;
    }

    let cancelled = false;
    let registration: ServiceWorkerRegistration | null = null;

    // A new deploy's worker installs in the background; check for one
    // whenever the app comes back to the foreground.
    const onVisible = () => {
      if (document.visibilityState === "visible") registration?.update().catch(() => {});
    };

    const sendLoadedAssets = (worker: ServiceWorker | null) => {
      if (!worker) return;
      const urls = performance
        .getEntriesByType("resource")
        .map((e) => e.name)
        .filter((u) => u.includes("/_next/static/"));
      worker.postMessage({ type: "CACHE_URLS", urls });
    };

    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        const ready = await navigator.serviceWorker.ready;
        if (cancelled) return;
        sendLoadedAssets(ready.active);
        usePwaStore.getState().setOfflineReady(true);
        document.addEventListener("visibilitychange", onVisible);
      } catch {
        // Registration fails on plain http (other than localhost) — the app
        // still works online, it just cannot be installed.
      }
    };

    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", register);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
