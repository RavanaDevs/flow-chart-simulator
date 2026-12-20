"use client";

import React, { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import { ReactFlowProvider } from "@xyflow/react";
import { AlertCircle, PanelRightOpen, ScrollText } from "lucide-react";
import { Toolbar } from "./toolbar";
import { Palette } from "./palette";
import { RecordTabs, RecordTab } from "../panels/record-tabs";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/hint";
import { useRunner } from "@/hooks/use-runner";
import { useFollowNode } from "@/hooks/use-follow-node";
import { useAutosave } from "@/hooks/use-autosave";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useGraphStore } from "@/stores/graph-store";
import { useRunStore } from "@/stores/run-store";
import { useUiStore } from "@/stores/ui-store";
import { compile } from "@/lib/graph/compile";
import { useT } from "@/hooks/use-t";
import { cn } from "@/lib/utils";

function CanvasLoading() {
  const { t } = useT();
  return (
    <div className="flex h-full w-full items-center justify-center bg-background text-xs font-semibold text-muted-foreground">
      {t("canvas.loading")}
    </div>
  );
}

// Client-only dynamic mount for ReactFlow Canvas
const FlowCanvas = dynamic(
  () => import("../flow/flow-canvas").then((mod) => mod.FlowCanvas),
  { ssr: false, loading: () => <CanvasLoading /> }
);

export const EditorShell: React.FC = () => {
  const speedMs = useUiStore((s) => s.speedMs);

  useRunner(speedMs);
  useAutosave();

  return (
    <ReactFlowProvider>
      <InnerEditorShell />
    </ReactFlowProvider>
  );
};

function useErrorCount(): number {
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  return useMemo(() => {
    const cRes = compile({ nodes, edges });
    return cRes.ok ? cRes.program.warnings.length : cRes.diagnostics.length;
  }, [nodes, edges]);
}

function ErrorBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-white shadow-sm">
      {count}
    </span>
  );
}

const InnerEditorShell: React.FC = () => {
  const { t } = useT();
  const followNode = useUiStore((s) => s.followNode);
  const mode = useUiStore((s) => s.mode);
  const status = useRunStore((s) => s.state.status);
  const isWatching = status !== "idle";
  const errorCount = useErrorCount();
  const isDesktop = useIsDesktop();

  const [activeTab, setActiveTab] = useState<RecordTab>("output");
  const [isRailCollapsed, setIsRailCollapsed] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);

  useFollowNode(followNode);

  const mobileRecord = !isDesktop && (
    <Hint label={t("panel.expand")} description={t("panel.recordHint")}>
      <Button
        variant="ghost"
        size="icon"
        className="relative pointer-coarse:size-10"
        aria-label={t("panel.expand")}
        onClick={() => setSheetOpen(true)}
      >
        <ScrollText className="size-[18px]" />
        <ErrorBadge count={errorCount} />
      </Button>
    </Hint>
  );

  const showRail = isDesktop && !isRailCollapsed;

  return (
    <div
      data-mode={mode}
      className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground"
    >
      <Toolbar mobileRecord={mobileRecord} />

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Block palette — a top strip on phones, a sidebar from tablets up.
            It folds away while a run is being watched. */}
        <div
          className={cn(
            "shrink-0 overflow-hidden bg-card transition-all duration-300",
            "border-b border-border md:border-r md:border-b-0",
            isWatching
              ? "max-h-0 border-b-0 opacity-0 md:max-h-none md:w-0 md:border-r-0"
              : "max-h-24 opacity-100 md:max-h-none md:w-[84px] lg:w-56"
          )}
        >
          <Palette />
        </div>

        <div className="flex min-h-0 min-w-0 flex-1">
          {showRail ? (
            <ResizablePanelGroup orientation="horizontal">
              <ResizablePanel defaultSize={65} minSize={30}>
                <FlowCanvas />
              </ResizablePanel>

              <ResizableHandle withHandle />

              <ResizablePanel defaultSize={35} minSize={20}>
                <div className="flex h-full flex-col border-l border-border bg-card">
                  <RecordTabs
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    errorCount={errorCount}
                    onCollapse={() => setIsRailCollapsed(true)}
                  />
                </div>
              </ResizablePanel>
            </ResizablePanelGroup>
          ) : (
            <>
              <div className="relative min-w-0 flex-1">
                <FlowCanvas />
              </div>

              {isDesktop && (
                <div className="flex h-full w-11 shrink-0 flex-col items-center gap-1.5 border-l border-border bg-card py-2">
                  <Hint label={t("panel.expand")} description={t("panel.recordHint")} side="left">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setIsRailCollapsed(false)}
                      aria-label={t("panel.expand")}
                      className="text-muted-foreground pointer-coarse:size-10"
                    >
                      <PanelRightOpen />
                    </Button>
                  </Hint>

                  {errorCount > 0 && (
                    <Hint
                      label={t("panel.checksIssues", { count: errorCount })}
                      side="left"
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setIsRailCollapsed(false);
                          setActiveTab("checks");
                        }}
                        aria-label={t("panel.checksIssues", { count: errorCount })}
                        className="relative text-destructive hover:bg-destructive/10 hover:text-destructive pointer-coarse:size-10"
                      >
                        <AlertCircle />
                        <ErrorBadge count={errorCount} />
                      </Button>
                    </Hint>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {!isDesktop && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="bottom"
            className="gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)] data-[side=bottom]:h-[65dvh]"
          >
            <SheetTitle className="sr-only">{t("panel.record")}</SheetTitle>
            <div className="mx-auto mt-2 mb-1 h-1 w-10 shrink-0 rounded-full bg-border" />
            <div className="min-h-0 flex-1">
              <RecordTabs
                activeTab={activeTab}
                onTabChange={setActiveTab}
                errorCount={errorCount}
              />
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
};
