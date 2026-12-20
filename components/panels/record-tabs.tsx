"use client";

import React from "react";
import { Terminal as TerminalIcon, Variable, AlertCircle, PanelRightClose } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/hint";
import { TerminalPanel } from "./terminal-panel";
import { VariablesPanel } from "./variables-panel";
import { ProblemsPanel } from "./problems-panel";
import { useT } from "@/hooks/use-t";

export type RecordTab = "output" | "values" | "checks";

type RecordTabsProps = {
  activeTab: RecordTab;
  onTabChange: (tab: RecordTab) => void;
  errorCount: number;
  /** Shown on the desktop rail; the mobile sheet has its own close button. */
  onCollapse?: () => void;
};

/** Output / Values / Checks — the run record, used by the rail and the mobile sheet. */
export function RecordTabs({ activeTab, onTabChange, errorCount, onCollapse }: RecordTabsProps) {
  const { t } = useT();
  const triggerClass = "h-full flex-none px-3 text-xs font-semibold pointer-coarse:px-4";

  return (
    <Tabs
      value={activeTab}
      onValueChange={(v) => onTabChange(v as RecordTab)}
      className="flex h-full min-h-0 flex-col gap-0"
    >
      <div className="flex h-11 shrink-0 items-center border-b border-border pr-1.5 pl-1">
        <TabsList variant="line" className="h-full gap-0 p-0">
          <TabsTrigger value="output" className={triggerClass}>
            <TerminalIcon className="size-3.5" />
            {t("tab.output")}
          </TabsTrigger>
          <TabsTrigger value="values" className={triggerClass}>
            <Variable className="size-3.5" />
            {t("tab.values")}
          </TabsTrigger>
          <TabsTrigger value="checks" className={triggerClass}>
            <AlertCircle className="size-3.5" />
            {t("tab.checks")}
            {errorCount > 0 && (
              <Badge variant="destructive" className="h-4 min-w-4 px-1 text-[10px]">
                {errorCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {onCollapse && (
          <Hint label={t("panel.collapse")} side="left">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onCollapse}
              aria-label={t("panel.collapse")}
              className="ml-auto text-muted-foreground"
            >
              <PanelRightClose />
            </Button>
          </Hint>
        )}
      </div>

      <TabsContent value="output" className="m-0 min-h-0 flex-1 overflow-hidden">
        <TerminalPanel />
      </TabsContent>
      <TabsContent value="values" className="m-0 min-h-0 flex-1 overflow-hidden">
        <VariablesPanel />
      </TabsContent>
      <TabsContent value="checks" className="m-0 min-h-0 flex-1 overflow-hidden">
        <ProblemsPanel />
      </TabsContent>
    </Tabs>
  );
}
