"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Subscribes to a CSS media query. Returns `serverValue` during SSR and the
 * first client render, so layout that depends on it never mismatches on
 * hydration.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query]
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue
  );
}

/** Tailwind's `md` breakpoint: tablets and up get the sidebar layout. */
export function useIsDesktop(): boolean {
  return useMediaQuery("(min-width: 768px)", true);
}

/** A finger or a smart-board stylus rather than a mouse. */
export function useIsCoarsePointer(): boolean {
  return useMediaQuery("(pointer: coarse)", false);
}
