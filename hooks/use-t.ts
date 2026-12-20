"use client";

import { useCallback } from "react";
import { useUiStore } from "@/stores/ui-store";
import { t, resolveMessage } from "@/lib/i18n/resolve";
import { UiKey } from "@/lib/i18n/ui-keys";
import { RunError } from "@/lib/errors/codes";

export function useT() {
  const locale = useUiStore((s) => s.locale);

  // Stable per locale, so callbacks and effects can list them as dependencies
  // without re-running on every render.
  const translate = useCallback(
    (key: UiKey, params?: Record<string, string | number>) => t(key, locale, params),
    [locale]
  );
  const resolve = useCallback((err: RunError) => resolveMessage(err, locale), [locale]);

  return { locale, t: translate, resolveMessage: resolve };
}
