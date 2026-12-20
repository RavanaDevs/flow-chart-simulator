"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Panel,
  useStore,
  useStoreApi,
  Connection,
  Edge,
  Node,
  NodeChange,
  EdgeChange,
  applyNodeChanges,
  applyEdgeChanges,
  useReactFlow,
  ConnectionMode,
  MarkerType,
  OnSelectionChangeParams,
} from "@xyflow/react";
import { nodeTypes, edgeTypes } from "./node-types";
import { useGraphStore } from "@/stores/graph-store";
import { NodeKind, FlowNode, FlowEdge } from "@/lib/graph/types";
import { GRID_SIZE } from "@/lib/graph/grid";
import {
  branchOf,
  acceptsInbound,
  allowsOutbound,
} from "@/lib/graph/handles";
import { EDGE_COLORS } from "./constants";
import { toast } from "sonner";
import { VariableBar } from "./variable-bar";
import { RunControls } from "./run-controls";
import { AnnotationLayer } from "../teacher/annotation-layer";
import { TeacherToolbar } from "../teacher/teacher-toolbar";
import { useT } from "@/hooks/use-t";
import { useUiStore } from "@/stores/ui-store";
import { useIsCoarsePointer, useIsDesktop } from "@/hooks/use-media-query";
import { Hand, X } from "lucide-react";
import { useTheme } from "next-themes";

/** One toast slot for connection mistakes, so dragging past several bad targets never stacks copies. */
const CONNECT_TOAST = "connect-error";

/**
 * Reuse the existing canvas node whenever nothing semantic changed, so a
 * document update never resets a node's measured size or selection — and
 * never hands React Flow a stale position mid-drag.
 */
function mergeNodes(prev: Node[], nodes: FlowNode[]): Node[] {
  const prevById = new Map(prev.map((n) => [n.id, n]));

  return nodes.map((n) => {
    const existing = prevById.get(n.id);
    if (
      existing &&
      existing.type === n.kind &&
      existing.data === n.data &&
      existing.position.x === n.position.x &&
      existing.position.y === n.position.y
    ) {
      return existing;
    }
    return {
      ...existing,
      id: n.id,
      type: n.kind,
      position: n.position,
      data: n.data as Record<string, unknown>,
      selected: existing?.selected ?? false,
    } satisfies Node;
  });
}

function edgeColor(sourceHandle: string | null): string {
  const branch = branchOf(sourceHandle);
  if (branch === "true") return EDGE_COLORS.true;
  if (branch === "false") return EDGE_COLORS.false;
  return EDGE_COLORS.default;
}

function mergeEdges(prev: Edge[], edges: FlowEdge[]): Edge[] {
  const prevById = new Map(prev.map((e) => [e.id, e]));

  return edges.map((e) => {
    const existing = prevById.get(e.id);
    if (
      existing &&
      existing.source === e.source &&
      existing.target === e.target &&
      existing.sourceHandle === e.sourceHandle &&
      existing.targetHandle === e.targetHandle
    ) {
      return existing;
    }
    return {
      ...existing,
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
      type: "smoothstep",
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 18,
        height: 18,
        color: edgeColor(e.sourceHandle),
      },
    } satisfies Edge;
  });
}

/**
 * React Flow owns transient interaction state (drag position, selection,
 * measured size) in local state. The graph store is the document: it only
 * receives committed changes — a finished drag, a deletion, a new edge.
 */
export const FlowCanvas: React.FC = () => {
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const connect = useGraphStore((s) => s.connect);
  const moveNode = useGraphStore((s) => s.moveNode);
  const removeNode = useGraphStore((s) => s.removeNode);
  const removeEdge = useGraphStore((s) => s.removeEdge);
  const setSelectedId = useGraphStore((s) => s.setSelectedId);

  const screenToFlowPosition = useReactFlow().screenToFlowPosition;
  const { t } = useT();
  const mode = useUiStore((s) => s.mode);
  const isTeacher = mode === "teacher";
  const isCoarse = useIsCoarsePointer();
  const isDesktop = useIsDesktop();
  const storeApi = useStoreApi();
  const { resolvedTheme } = useTheme();

  // Tap-to-connect: React Flow remembers the first port tapped until a second
  // one is. While that is pending every port is shown and a hint explains the
  // next step.
  const clickConnecting = useStore((s) => s.connectionClickStartHandle !== null);
  const cancelClickConnect = useCallback(() => {
    if (storeApi.getState().connectionClickStartHandle) {
      storeApi.setState({ connectionClickStartHandle: null });
    }
  }, [storeApi]);

  useEffect(() => {
    if (!clickConnecting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancelClickConnect();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clickConnecting, cancelClickConnect]);

  // Seed the mirrors from the document rather than from an empty array. The
  // sync below only fires when the store's identity *changes*, so a canvas that
  // mounts when the document already exists — after a page refresh, or on the
  // remount that collapsing the right rail causes — would otherwise render
  // nothing at all until the next edit happened to change that identity.
  const [rfNodes, setRfNodes] = useState<Node[]>(() => mergeNodes([], nodes));
  const [rfEdges, setRfEdges] = useState<Edge[]>(() => mergeEdges([], edges));

  // Sync document -> canvas during render (React's "adjust state when a prop
  // changes" pattern) rather than in an effect, so the canvas never paints a
  // frame with stale node positions.
  const [syncedNodes, setSyncedNodes] = useState(nodes);
  if (syncedNodes !== nodes) {
    setSyncedNodes(nodes);
    setRfNodes(mergeNodes(rfNodes, nodes));
  }

  const [syncedEdges, setSyncedEdges] = useState(edges);
  if (syncedEdges !== edges) {
    setSyncedEdges(edges);
    setRfEdges(mergeEdges(rfEdges, edges));
  }

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      setRfNodes((nds) => applyNodeChanges(changes, nds));
      for (const change of changes) {
        if (change.type === "remove") {
          removeNode(change.id);
        }
      }
    },
    [removeNode]
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      setRfEdges((eds) => applyEdgeChanges(changes, eds));
      for (const change of changes) {
        if (change.type === "remove") {
          removeEdge(change.id);
        }
      }
    },
    [removeEdge]
  );

  // Commit the position once, when the drag finishes.
  const onNodeDragStop = useCallback(
    (_: React.MouseEvent | MouseEvent | TouchEvent, node: Node) => {
      moveNode(node.id, node.position);
    },
    [moveNode]
  );

  /**
   * Ports exist on all four sides and each one both sends and receives, so
   * direction is no longer guaranteed by a handle simply not existing. It is
   * enforced here, and again in compile() for anything arriving by import.
   */
  const isValidConnection = useCallback(
    (connection: Connection | Edge): boolean => {
      // A block looping straight back to itself is always an infinite loop.
      if (connection.source === connection.target) return false;

      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);
      if (!sourceNode || !targetNode) return false;

      if (!allowsOutbound(sourceNode.kind)) {
        toast.error(t("canvas.stopNoOutgoing"), { id: CONNECT_TOAST });
        return false;
      }

      if (!acceptsInbound(targetNode.kind)) {
        toast.error(t("canvas.startNoInbound"), { id: CONNECT_TOAST });
        return false;
      }

      // One outgoing edge per logical branch. Checked on the branch so the
      // two false ports on a decision block count as one exit, not two.
      const branch = branchOf(connection.sourceHandle ?? null);
      const occupied = edges.find(
        (e) =>
          e.source === connection.source &&
          branchOf(e.sourceHandle) === branch
      );

      if (occupied) {
        toast.error(
          branch
            ? t("canvas.branchOccupied", { branch })
            : t("canvas.exitOccupied"),
          { id: CONNECT_TOAST }
        );
        return false;
      }

      return true;
    },
    [edges, nodes, t]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      connect(
        connection.source,
        connection.target,
        connection.sourceHandle ?? null,
        connection.targetHandle ?? null
      );
    },
    [connect]
  );

  const onSelectionChange = useCallback(
    (params: OnSelectionChangeParams) => {
      const firstSelected = params.nodes[0]?.id ?? null;
      if (useGraphStore.getState().selectedId !== firstSelected) {
        setSelectedId(firstSelected);
      }
    },
    [setSelectedId]
  );

  // Drag and drop block from Palette
  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      const kind = event.dataTransfer.getData(
        "application/reactflow-kind"
      ) as NodeKind;
      if (!kind) return;

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      useGraphStore.getState().addNode(kind, position);
    },
    [screenToFlowPosition]
  );

  return (
    <div
      className="relative h-full w-full bg-background overflow-hidden"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        colorMode={resolvedTheme === "dark" ? "dark" : "light"}
        connectionMode={ConnectionMode.Loose}
        isValidConnection={isValidConnection}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStop={onNodeDragStop}
        onSelectionChange={onSelectionChange}
        onPaneClick={cancelClickConnect}
        snapToGrid
        snapGrid={[GRID_SIZE, GRID_SIZE]}
        // Fingers are blunt: snap to a port from further away, and ignore the
        // wobble of a tap so it is not mistaken for the start of a drag.
        connectionRadius={isCoarse || isTeacher ? 44 : 24}
        connectionDragThreshold={isCoarse ? 8 : 1}
        nodeDragThreshold={isCoarse ? 4 : 1}
        paneClickDistance={isCoarse ? 6 : 1}
        defaultEdgeOptions={{ interactionWidth: isCoarse || isTeacher ? 32 : 20 }}
        fitView
      >
        <Background gap={GRID_SIZE} size={1} />
        <Controls
          orientation="horizontal"
          showInteractive={false}
          position={isDesktop ? "bottom-left" : "top-left"}
          className="overflow-hidden rounded-lg border border-border shadow-sm"
        />

        {clickConnecting && (
          <Panel position="top-center" className="!mt-3">
            <div
              role="status"
              className="flex items-center gap-2 rounded-full border border-primary/40 bg-card/95 py-1 pr-1 pl-3 text-xs font-semibold shadow-lg backdrop-blur animate-in fade-in slide-in-from-top-1"
            >
              <Hand className="size-4 shrink-0 text-primary" />
              <span className="max-w-[60vw] sm:max-w-none sm:whitespace-nowrap">
                {t("canvas.connectHint")}
              </span>
              <button
                type="button"
                onClick={cancelClickConnect}
                className="flex h-7 cursor-pointer items-center gap-1 rounded-full bg-muted px-2.5 text-muted-foreground transition-colors hover:text-foreground pointer-coarse:h-9"
              >
                <X className="size-3.5" />
                {t("toolbar.cancel")}
              </button>
            </div>
          </Panel>
        )}

        {isTeacher && <AnnotationLayer />}
        {isTeacher && <TeacherToolbar />}
      </ReactFlow>

      {/* Floating bottom row: values centred in the free space, run controls
          docked right. On phones they stack, values above the controls. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex flex-col items-center gap-2 px-3 pb-[env(safe-area-inset-bottom)] sm:bottom-5 sm:flex-row sm:gap-3 sm:pr-4 sm:pl-32">
        <div className="flex w-full min-w-0 justify-center sm:flex-1">
          <VariableBar />
        </div>
        <RunControls />
      </div>
    </div>
  );
};
