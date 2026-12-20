"use client";

import React from "react";
import { GraduationCap, Presentation } from "lucide-react";
import { useT } from "@/hooks/use-t";
import { useUiStore, AppMode } from "@/stores/ui-store";
import { useAnnotationStore } from "@/stores/annotation-store";
import { Hint } from "@/components/ui/hint";
import { cn } from "@/lib/utils";

const useMounted = () =>
  React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

/**
 * Student ↔ Teacher. Kept on the toolbar rather than in Settings because a
 * teacher flips it in front of the class, and it changes what the canvas offers.
 */
export function ModeToggle() {
  const { t } = useT();
  const mode = useUiStore((s) => s.mode);
  const setMode = useUiStore((s) => s.setMode);
  const mounted = useMounted();
  const active: AppMode = mounted ? mode : "student";

  const choose = (next: AppMode) => {
    if (next === active) return;
    // Leaving teacher mode must hand the canvas back: a drawing tool left
    // active would keep swallowing every tap.
    if (next === "student") useAnnotationStore.getState().setTool("select");
    setMode(next);
  };

  const options: { value: AppMode; label: string; hint: string; icon: React.ReactNode }[] = [
    {
      value: "student",
      label: t("mode.student"),
      hint: t("mode.studentHint"),
      icon: <GraduationCap className="size-4" />,
    },
    {
      value: "teacher",
      label: t("mode.teacher"),
      hint: t("mode.teacherHint"),
      icon: <Presentation className="size-4" />,
    },
  ];

  return (
    <div
      role="radiogroup"
      aria-label={t("mode.label")}
      className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5"
    >
      {options.map((opt) => {
        const isActive = opt.value === active;
        return (
          <Hint key={opt.value} label={opt.label} description={opt.hint}>
            <button
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={opt.label}
              onClick={() => choose(opt.value)}
              className={cn(
                "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:h-9 pointer-coarse:px-3",
                isActive
                  ? opt.value === "teacher"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-card text-foreground shadow-sm ring-1 ring-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {opt.icon}
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          </Hint>
        );
      })}
    </div>
  );
}
