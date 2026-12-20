import React from "react"
import Link from "next/link"
import Image from "next/image"
import { useT } from "@/hooks/use-t"
import { ModeToggle } from "./mode-toggle"
import { FileMenu } from "./file-menu"
import { SettingsMenu } from "./settings-menu"
import { FEATURES } from "@/lib/features"

type ToolbarProps = {
  /** Phone-only button that opens the run record as a bottom sheet. */
  mobileRecord?: React.ReactNode
}

/**
 * Brand (and, when the SQL simulator is on, the app switch) on the left; on the right only what is used every
 * lesson — mode, file, settings. Everything else lives in Settings.
 */
export const Toolbar: React.FC<ToolbarProps> = ({ mobileRecord }) => {
  const { t } = useT()

  return (
    <header className="flex h-12 w-full shrink-0 items-center gap-2 border-b border-border bg-card px-2 pt-[env(safe-area-inset-top)] sm:gap-3 sm:px-3 pointer-coarse:h-14">
      <div
        className={
          FEATURES.SQL_SIMULATOR
            ? "hidden min-w-0 items-center gap-2 sm:flex"
            : "flex min-w-0 items-center gap-2"
        }
      >
        <Image
          src="/icons/icon.svg"
          alt=""
          width={28}
          height={28}
          unoptimized
          loading="eager"
          className="size-7 shrink-0 rounded-md"
        />
        <span className="hidden truncate text-sm font-bold tracking-tight lg:block">
          {t("app.title")}
        </span>
      </div>

      {/* App switch: flowcharts ↔ SQL */}
      {FEATURES.SQL_SIMULATOR && (
        <nav className="flex items-center gap-0.5 rounded-lg border border-border bg-muted/50 p-0.5 text-xs">
          <span
            className="rounded-md bg-card px-2.5 py-1 font-semibold text-foreground shadow-sm ring-1 ring-border"
            aria-current="page"
          >
            {t("toolbar.navFlowchart")}
          </span>
          <Link
            href="/sql"
            className="rounded-md px-2.5 py-1 font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("toolbar.navSql")}
          </Link>
        </nav>
      )}

      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        {mobileRecord}
        <ModeToggle />
        <div className="mx-0.5 hidden h-5 w-px bg-border sm:block" />
        <FileMenu />
        <SettingsMenu showRunSettings />
      </div>
    </header>
  )
}
