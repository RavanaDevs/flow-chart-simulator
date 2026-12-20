import React, { useRef, useState } from "react"
import { useReactFlow, useStoreApi } from "@xyflow/react"
import { NodeKind } from "@/lib/graph/types"
import { useGraphStore } from "@/stores/graph-store"
import { cn } from "@/lib/utils"
import {
  getShapeSize,
  countLines,
  KIND_COLOR_TOKENS,
} from "@/components/flow/shapes/geometry"
import { GRID_SIZE } from "@/lib/graph/grid"
import { useT } from "@/hooks/use-t"
import { UiKey } from "@/lib/i18n/ui-keys"
import { Hint } from "@/components/ui/hint"
import {
  Play,
  Square,
  ArrowDownToLine,
  ArrowUpFromLine,
  Cpu,
  GitFork,
  CircleDot,
} from "lucide-react"

type PaletteItemConfig = {
  kind: NodeKind
  labelKey: UiKey
  descKey: UiKey
  icon: React.ReactNode
}

const ITEMS: PaletteItemConfig[] = [
  {
    kind: "start",
    labelKey: "palette.block.start",
    descKey: "palette.block.startDesc",
    icon: <Play className="h-4 w-4" />,
  },
  {
    kind: "process",
    labelKey: "palette.block.process",
    descKey: "palette.block.processDesc",
    icon: <Cpu className="h-4 w-4" />,
  },
  {
    kind: "input",
    labelKey: "palette.block.input",
    descKey: "palette.block.inputDesc",
    icon: <ArrowDownToLine className="h-4 w-4" />,
  },
  {
    kind: "output",
    labelKey: "palette.block.output",
    descKey: "palette.block.outputDesc",
    icon: <ArrowUpFromLine className="h-4 w-4" />,
  },
  {
    kind: "if",
    labelKey: "palette.block.decision",
    descKey: "palette.block.decisionDesc",
    icon: <GitFork className="h-4 w-4" />,
  },
  {
    kind: "connector",
    labelKey: "palette.block.connector",
    descKey: "palette.block.connectorDesc",
    icon: <CircleDot className="h-4 w-4" />,
  },
  {
    kind: "stop",
    labelKey: "palette.block.stop",
    descKey: "palette.block.stopDesc",
    icon: <Square className="h-4 w-4" />,
  },
]

/** Movement (px) before a touch on a block becomes a drag rather than a tap or scroll. */
const TOUCH_DRAG_THRESHOLD = 10

type TouchDrag = {
  kind: NodeKind
  pointerId: number
  startX: number
  startY: number
  active: boolean
}

/**
 * Blocks to add. A horizontal strip on phones, an icon rail on tablets and a
 * labelled list on desktops — the same items, restyled by breakpoint.
 *
 * Mouse users drag with native drag-and-drop. Touch and pen get a
 * pointer-driven drag instead, because HTML5 drag events never fire from a
 * finger; dragging toward the canvas picks the block up, dragging along the
 * strip still scrolls it. A plain tap adds the block in view.
 */
export const Palette: React.FC = () => {
  const { t } = useT()
  const nodes = useGraphStore((s) => s.nodes)
  const addNode = useGraphStore((s) => s.addNode)
  const selectedId = useGraphStore((s) => s.selectedId)
  const hasStart = nodes.some((n) => n.kind === "start")
  const { screenToFlowPosition } = useReactFlow()
  const flowStore = useStoreApi()

  const dragRef = useRef<TouchDrag | null>(null)
  const suppressClickRef = useRef(false)
  const [ghost, setGhost] = useState<{
    kind: NodeKind
    x: number
    y: number
  } | null>(null)

  const handleDragStart = (e: React.DragEvent, kind: NodeKind) => {
    e.dataTransfer.setData("application/reactflow-kind", kind)
    e.dataTransfer.effectAllowed = "move"
  }

  /** Where a tapped block lands: under the selected block, else mid-view. */
  const placementFor = (kind: NodeKind): { x: number; y: number } => {
    const next = getShapeSize(kind)
    const selectedNode = nodes.find((n) => n.id === selectedId)

    if (selectedNode) {
      const data = selectedNode.data as { source?: string; names?: string }
      const base = getShapeSize(
        selectedNode.kind,
        countLines(data.source ?? data.names)
      )
      return {
        x: selectedNode.position.x + base.width / 2 - next.width / 2,
        y: selectedNode.position.y + base.height + GRID_SIZE * 3,
      }
    }

    const { width, height, transform } = flowStore.getState()
    const [tx, ty, zoom] = transform
    if (!width || !height) return { x: 240, y: 144 }

    const center = {
      x: (width / 2 - tx) / zoom - next.width / 2,
      y: (height / 2 - ty) / zoom - next.height / 2,
    }

    // Prefer the middle of the view, but step outward until the new block
    // would not cover an existing one — a tap should never hide work.
    const gap = GRID_SIZE
    const rects = nodes.map((n) => {
      const d = n.data as { source?: string; names?: string }
      const sz = getShapeSize(n.kind, countLines(d.source ?? d.names))
      return { x: n.position.x, y: n.position.y, w: sz.width, h: sz.height }
    })
    const isFree = (p: { x: number; y: number }) =>
      rects.every(
        (r) =>
          p.x + next.width + gap <= r.x ||
          r.x + r.w + gap <= p.x ||
          p.y + next.height + gap <= r.y ||
          r.y + r.h + gap <= p.y
      )

    if (isFree(center)) return center
    const step = GRID_SIZE * 4
    const dirs = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]
    for (let ring = 1; ring <= 10; ring++) {
      for (const [dx, dy] of dirs) {
        const p = {
          x: center.x + dx * ring * step,
          y: center.y + dy * ring * step,
        }
        if (isFree(p)) return p
      }
    }
    return center
  }

  const handleClickAdd = (kind: NodeKind, disabled: boolean) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    if (disabled) return
    addNode(kind, placementFor(kind))
  }

  const onPointerDown = (
    e: React.PointerEvent,
    kind: NodeKind,
    disabled: boolean
  ) => {
    if (e.pointerType === "mouse" || disabled) return
    suppressClickRef.current = false
    dragRef.current = {
      kind,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return

    if (!d.active) {
      const dx = e.clientX - d.startX
      const dy = e.clientY - d.startY
      // The strip runs sideways on phones, so the canvas is "down"; the
      // sidebar runs top to bottom, so the canvas is "right".
      const isStrip = !window.matchMedia("(min-width: 768px)").matches
      const towardCanvas = isStrip
        ? dy > TOUCH_DRAG_THRESHOLD && Math.abs(dy) > Math.abs(dx)
        : dx > TOUCH_DRAG_THRESHOLD && Math.abs(dx) > Math.abs(dy)
      if (!towardCanvas) return
      d.active = true
      try {
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      } catch {
        // The pointer already lifted; the drag simply ends on the next event.
      }
    }

    setGhost({ kind: d.kind, x: e.clientX, y: e.clientY })
  }

  const endDrag = (e: React.PointerEvent, drop: boolean) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    dragRef.current = null
    setGhost(null)
    if (!d.active) return

    suppressClickRef.current = true
    if (!drop) return

    const target = document.elementFromPoint(e.clientX, e.clientY)
    if (!target?.closest(".react-flow")) return

    const size = getShapeSize(d.kind)
    const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    addNode(d.kind, { x: pos.x - size.width / 2, y: pos.y - size.height / 2 })
  }

  const ghostItem = ghost ? ITEMS.find((i) => i.kind === ghost.kind) : null

  return (
    <div className="flex h-full flex-col">
      <div className="hidden px-3 pt-3 pb-1 lg:block">
        <h2 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          {t("palette.title")}
        </h2>
      </div>

      <div
        role="group"
        aria-label={t("palette.title")}
        className="flex gap-1.5 overflow-x-auto p-2 [scrollbar-width:none] md:flex-1 md:[scrollbar-width:thin] md:flex-col md:overflow-x-hidden md:overflow-y-auto lg:gap-1.5 lg:px-3"
      >
        {ITEMS.map((item) => {
          const disabled = item.kind === "start" && hasStart
          const label = t(item.labelKey)
          const desc = disabled ? t("palette.alreadyOnCanvas") : t(item.descKey)

          return (
            <Hint
              key={item.kind}
              side="right"
              label={label}
              description={
                disabled
                  ? t("palette.startDisabledTitle")
                  : `${desc}. ${t("palette.dragOrClick")}.`
              }
              contentClassName="lg:hidden"
            >
              <div
                role="button"
                tabIndex={disabled ? -1 : 0}
                draggable={!disabled}
                onDragStart={(e) => handleDragStart(e, item.kind)}
                onClick={() => handleClickAdd(item.kind, disabled)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    handleClickAdd(item.kind, disabled)
                  }
                }}
                onPointerDown={(e) => onPointerDown(e, item.kind, disabled)}
                onPointerMove={onPointerMove}
                onPointerUp={(e) => endDrag(e, true)}
                onPointerCancel={(e) => endDrag(e, false)}
                aria-disabled={disabled}
                aria-label={label}
                className={cn(
                  "group flex shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 shadow-xs transition-all outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  "touch-pan-x md:touch-pan-y",
                  "md:flex-col md:gap-1 md:px-1 md:py-2",
                  "lg:flex-row lg:gap-3 lg:px-2.5 lg:py-2",
                  "pointer-coarse:py-2",
                  disabled
                    ? "cursor-not-allowed opacity-45"
                    : "cursor-grab hover:border-primary/60 hover:bg-accent active:scale-[0.98] active:cursor-grabbing"
                )}
              >
                <div
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background transition-colors",
                    !disabled && "group-hover:border-primary/60"
                  )}
                  style={{ color: `var(${KIND_COLOR_TOKENS[item.kind]})` }}
                >
                  {item.icon}
                </div>
                <div className="flex min-w-0 flex-col text-left md:items-center md:text-center lg:items-start lg:text-left">
                  <span className="text-xs font-semibold whitespace-nowrap text-foreground md:text-[10px] md:leading-tight md:whitespace-normal lg:text-xs">
                    {label}
                  </span>
                  <span className="hidden text-[10px] leading-snug text-muted-foreground lg:block">
                    {desc}
                  </span>
                </div>
              </div>
            </Hint>
          )
        })}
      </div>

      <p className="hidden px-3 pb-3 text-[10px] leading-snug text-muted-foreground lg:block">
        {t("palette.dragOrClick")}
      </p>

      {ghost && ghostItem && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[100] flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-lg border border-primary bg-card px-3 py-2 text-xs font-semibold shadow-xl"
          style={{ left: ghost.x, top: ghost.y }}
        >
          <span style={{ color: `var(${KIND_COLOR_TOKENS[ghostItem.kind]})` }}>
            {ghostItem.icon}
          </span>
          {t(ghostItem.labelKey)}
        </div>
      )}
    </div>
  )
}
