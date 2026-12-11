import React from "react";
import { NodeProps } from "@xyflow/react";
import { Play } from "lucide-react";
import { NodeFrame } from "./node-frame";
import { useT } from "@/hooks/use-t";
import { useRunStore } from "@/stores/run-store";
import { useRunActions } from "@/hooks/use-run-actions";

export const StartNode: React.FC<NodeProps> = ({ id, selected }) => {
  const { t } = useT();
  const isIdle = useRunStore((s) => s.state.status === "idle");
  const { run } = useRunActions();

  return (
    <NodeFrame
      id={id}
      kind="start"
      isSelected={selected}
      overlay={
        selected && isIdle && (
          <button
            type="button"
            data-block-overlay="action"
            onClick={(e) => {
              e.stopPropagation();
              run();
            }}
            className="nodrag nowheel absolute -top-3 left-full ml-4 z-50 flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-lg transition-all hover:bg-primary/90 animate-in fade-in zoom-in-95 cursor-pointer"
            title={t("toolbar.run")}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{t("toolbar.run")}</span>
          </button>
        )
      }
    >
      <span className="font-semibold uppercase tracking-wider text-foreground">
        {t("block.start")}
      </span>
    </NodeFrame>
  );
};
