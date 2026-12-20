"use client";

import React, { useRef, useState } from "react";
import { FolderOpen, FilePlus2, FileUp, FileDown, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Hint } from "@/components/ui/hint";
import { useT } from "@/hooks/use-t";
import { useGraphStore } from "@/stores/graph-store";
import { useRunStore } from "@/stores/run-store";
import { AUTOSAVE_KEY } from "@/hooks/use-autosave";
import { exportDocument, importDocument } from "@/lib/persistence/document";

function MenuRow({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <>
      <span className="mt-0.5 self-start text-muted-foreground">{icon}</span>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-[11px] leading-snug text-muted-foreground">{description}</span>
      </span>
    </>
  );
}

/** New / Open / Save, gathered into one menu so the toolbar stays quiet. */
export function FileMenu() {
  const { t, resolveMessage } = useT();
  const loadDocument = useGraphStore((s) => s.loadDocument);
  const resetGraph = useGraphStore((s) => s.resetGraph);
  const resetRun = useRunStore((s) => s.resetRun);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const { nodes, edges } = useGraphStore.getState();
    const jsonStr = exportDocument(nodes, edges);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flowchart-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t("toast.exported"));
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Clear the input so choosing the same file again still fires onChange.
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      const res = importDocument(content);
      if (!res.ok) {
        const { message } = resolveMessage(res.error);
        toast.error(t("toast.importFailed", { error: message }));
        return;
      }
      loadDocument(res.doc.nodes, res.doc.edges);
      resetRun();
      toast.success(t("toast.imported"));
    };
    reader.readAsText(file);
  };

  const handleNew = () => {
    resetGraph();
    resetRun();
    try {
      localStorage.removeItem(AUTOSAVE_KEY);
    } catch {
      // private-mode or quota failures are not worth blocking the reset over
    }
    setConfirmNewOpen(false);
    toast.success(t("toast.cleared"));
  };

  return (
    <>
      <DropdownMenu>
        <Hint label={t("toolbar.file")} description={t("toolbar.fileHint")}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                aria-label={t("toolbar.file")}
                className="gap-1.5 px-2 pointer-coarse:h-10 sm:px-2.5"
              />
            }
          >
            <FolderOpen className="size-[18px]" />
            <span className="hidden sm:inline">{t("toolbar.file")}</span>
            <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" />
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuItem
            className="gap-2.5 px-2 py-2 pointer-coarse:py-3"
            onClick={() => setConfirmNewOpen(true)}
          >
            <MenuRow
              icon={<FilePlus2 />}
              title={t("toolbar.new")}
              description={t("toolbar.newHint")}
            />
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="gap-2.5 px-2 py-2 pointer-coarse:py-3"
            onClick={() => fileRef.current?.click()}
          >
            <MenuRow
              icon={<FileUp />}
              title={t("toolbar.import")}
              description={t("toolbar.importHint")}
            />
          </DropdownMenuItem>
          <DropdownMenuItem className="gap-2.5 px-2 py-2 pointer-coarse:py-3" onClick={handleExport}>
            <MenuRow
              icon={<FileDown />}
              title={t("toolbar.export")}
              description={t("toolbar.exportHint")}
            />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImport}
        className="hidden"
        tabIndex={-1}
        aria-hidden
      />

      <Dialog open={confirmNewOpen} onOpenChange={setConfirmNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("toolbar.confirmNewTitle")}</DialogTitle>
            <DialogDescription>{t("toolbar.confirmNewDescription")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("toolbar.cancel")}</DialogClose>
            <Button variant="destructive" onClick={handleNew}>
              {t("toolbar.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
