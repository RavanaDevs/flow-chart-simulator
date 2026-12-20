"use client"

import * as React from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Kbd } from "@/components/ui/kbd"
import { cn } from "@/lib/utils"

type HintProps = {
  /** Short name of the action, in bold. */
  label: React.ReactNode
  /** One line on what it does, shown under the label. */
  description?: React.ReactNode
  /** Keyboard shortcut, e.g. "P" or "Alt+D". */
  shortcut?: string
  side?: "top" | "bottom" | "left" | "right"
  /** Extra classes for the popup — e.g. `lg:hidden` when the same text is visible inline. */
  contentClassName?: string
  /**
   * The trigger. Must accept a ref and spread props (a Button, a native
   * element, or another Base UI trigger rendered through `render`).
   */
  children: React.ReactElement
}

/**
 * The app's one tooltip style: a bold label, an optional line of description
 * and an optional shortcut key. Every icon-only control uses it, so a student
 * hovering anywhere learns what a button does — not just its name.
 *
 * Tooltips never open from touch, so icon-only triggers still need an
 * `aria-label` of their own.
 */
export function Hint({
  label,
  description,
  shortcut,
  side = "bottom",
  contentClassName,
  children,
}: HintProps) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent
        side={side}
        sideOffset={6}
        className={cn(
          "max-w-64 flex-col items-start gap-0.5 px-2.5 py-1.5 text-left",
          contentClassName
        )}
      >
        <span className="flex items-center gap-2 font-semibold">
          {label}
          {shortcut && <Kbd>{shortcut}</Kbd>}
        </span>
        {description && (
          <span className="text-[11px] leading-snug font-normal text-background/75">
            {description}
          </span>
        )}
      </TooltipContent>
    </Tooltip>
  )
}
