"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { Panel } from "@xyflow/react";
import {
  MousePointer2,
  Pen,
  Highlighter,
  Eraser,
  Pointer,
  Flashlight,
  Undo2,
  Trash2,
  Maximize,
  Minimize,
} from "lucide-react";
import { Hint } from "@/components/ui/hint";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Segmented } from "@/components/ui/segmented";
import { useT } from "@/hooks/use-t";
import { UiKey } from "@/lib/i18n/ui-keys";
import {
  useAnnotationStore,
  AnnotationTool,
  AnnotationSize,
  ANNOTATION_COLORS,
  PEN_WIDTH,
} from "@/stores/annotation-store";
import { cn } from "@/lib/utils";

type ToolDef = {
  tool: AnnotationTool;
  labelKey: UiKey;
  hintKey: UiKey;
  shortcut: string;
  icon: React.ReactNode;
};

const TOOLS: ToolDef[] = [
  { tool: "select", labelKey: "teach.select", hintKey: "teach.selectHint", shortcut: "V", icon: <MousePointer2 /> },
  { tool: "pen", labelKey: "teach.pen", hintKey: "teach.penHint", shortcut: "P", icon: <Pen /> },
  { tool: "highlighter", labelKey: "teach.highlighter", hintKey: "teach.highlighterHint", shortcut: "H", icon: <Highlighter /> },
  { tool: "eraser", labelKey: "teach.eraser", hintKey: "teach.eraserHint", shortcut: "E", icon: <Eraser /> },
  { tool: "laser", labelKey: "teach.laser", hintKey: "teach.laserHint", shortcut: "L", icon: <Pointer /> },
  { tool: "spotlight", labelKey: "teach.spotlight", hintKey: "teach.spotlightHint", shortcut: "S", icon: <Flashlight /> },
];

const SHORTCUTS: Record<string, AnnotationTool> = Object.fromEntries(
  TOOLS.map((t) => [t.shortcut.toLowerCase(), t.tool])
);

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

function subscribeFullscreen(cb: () => void) {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
}

const BTN =
  "relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-35 pointer-coarse:size-11 [&_svg]:size-5";

const ToolButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }
>(function ToolButton({ active, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(BTN, active && "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground", className)}
      {...props}
    />
  );
});

function Divider() {
  return <div className="my-0.5 h-px w-7 shrink-0 bg-border" />;
}

function StyleButton() {
  const { t } = useT();
  const color = useAnnotationStore((s) => s.color);
  const size = useAnnotationStore((s) => s.size);
  const setColor = useAnnotationStore((s) => s.setColor);
  const setSize = useAnnotationStore((s) => s.setSize);

  return (
    <Popover>
      <Hint label={t("teach.style")} side="right">
        <PopoverTrigger render={<ToolButton aria-label={t("teach.style")} />}>
          <span
            className="rounded-full ring-2 ring-background ring-offset-1 ring-offset-border"
            style={{ backgroundColor: color, width: 8 + PEN_WIDTH[size] * 1.5, height: 8 + PEN_WIDTH[size] * 1.5 }}
          />
        </PopoverTrigger>
      </Hint>
      <PopoverContent side="right" align="center" sideOffset={10} className="w-60 gap-3 p-3">
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {t("teach.color")}
          </span>
          <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label={t("teach.color")}>
            {ANNOTATION_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={c === color}
                aria-label={c}
                onClick={() => setColor(c)}
                className={cn(
                  "size-8 cursor-pointer rounded-full ring-offset-2 ring-offset-popover transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-9",
                  c === color && "ring-2 ring-foreground"
                )}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            {t("teach.size")}
          </span>
          <Segmented<AnnotationSize>
            block
            ariaLabel={t("teach.size")}
            value={size}
            onChange={setSize}
            options={[
              { value: "thin", label: t("teach.sizeThin") },
              { value: "medium", label: t("teach.sizeMedium") },
              { value: "thick", label: t("teach.sizeThick") },
            ]}
          />
        </div>
        <p className="text-[11px] leading-snug text-muted-foreground">{t("teach.gestureHint")}</p>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Smart-board tools, docked to the left edge where a teacher standing at the
 * board can reach them. Shortcuts (V P H E L S, Esc, Ctrl/⌘+Z) work for a
 * teacher presenting from a laptop.
 */
export function TeacherToolbar() {
  const { t } = useT();
  const tool = useAnnotationStore((s) => s.tool);
  const setTool = useAnnotationStore((s) => s.setTool);
  const canUndo = useAnnotationStore((s) => s.past.length > 0);
  const hasStrokes = useAnnotationStore((s) => s.strokes.length > 0);
  const undo = useAnnotationStore((s) => s.undo);
  const clear = useAnnotationStore((s) => s.clear);

  const isFullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenElement !== null,
    () => false
  );
  const canFullscreen = useSyncExternalStore(
    () => () => {},
    () => document.fullscreenEnabled === true,
    () => false
  );

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();

      if ((e.metaKey || e.ctrlKey) && key === "z" && !e.shiftKey) {
        if (useAnnotationStore.getState().tool === "select") return;
        e.preventDefault();
        useAnnotationStore.getState().undo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (key === "escape") {
        useAnnotationStore.getState().setTool("select");
        return;
      }
      const next = SHORTCUTS[key];
      if (next) {
        e.preventDefault();
        useAnnotationStore.getState().setTool(next);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Panel
      position="center-left"
      className="!m-2 flex sm:!m-3"
      style={{ maxHeight: "calc(100% - 24px)", transform: "translateY(-50%)" }}
    >
      <div
        role="toolbar"
        aria-orientation="vertical"
        aria-label={t("teach.toolbar")}
        className="flex max-h-full flex-col items-center gap-1 overflow-y-auto rounded-2xl border border-border bg-card/95 p-1.5 shadow-lg backdrop-blur"
      >
        {TOOLS.map((def) => (
          <Hint
            key={def.tool}
            side="right"
            label={t(def.labelKey)}
            description={t(def.hintKey)}
            shortcut={def.shortcut}
          >
            <ToolButton
              active={tool === def.tool}
              aria-pressed={tool === def.tool}
              aria-label={t(def.labelKey)}
              onClick={() => setTool(def.tool)}
            >
              {def.icon}
            </ToolButton>
          </Hint>
        ))}

        <Divider />
        <StyleButton />
        <Divider />

        <Hint side="right" label={t("teach.undo")} shortcut="Ctrl+Z">
          <ToolButton aria-label={t("teach.undo")} onClick={undo} disabled={!canUndo}>
            <Undo2 />
          </ToolButton>
        </Hint>
        <Hint side="right" label={t("teach.clear")} description={t("teach.clearHint")}>
          <ToolButton
            aria-label={t("teach.clear")}
            onClick={clear}
            disabled={!hasStrokes}
            className="hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 />
          </ToolButton>
        </Hint>

        {canFullscreen && (
          <Hint side="right" label={isFullscreen ? t("teach.exitFullscreen") : t("teach.fullscreen")}>
            <ToolButton
              aria-label={isFullscreen ? t("teach.exitFullscreen") : t("teach.fullscreen")}
              aria-pressed={isFullscreen}
              onClick={toggleFullscreen}
            >
              {isFullscreen ? <Minimize /> : <Maximize />}
            </ToolButton>
          </Hint>
        )}
      </div>
    </Panel>
  );
}
