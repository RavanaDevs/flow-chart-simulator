"use client"

import React from "react"
import { useTheme } from "next-themes"
import {
  Settings2,
  Sun,
  Moon,
  Download,
  CheckCircle2,
  WifiOff,
  CloudCheck,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { Kbd } from "@/components/ui/kbd"
import { Hint } from "@/components/ui/hint"
import { Segmented } from "@/components/ui/segmented"
import { useT } from "@/hooks/use-t"
import { useUiStore, SpeedMs } from "@/stores/ui-store"
import { usePwaStore } from "@/stores/pwa-store"
import { Locale } from "@/lib/i18n/locale"

const useMounted = () =>
  React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2 border-t border-border px-4 py-3 first:border-t-0">
      <h3 className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  )
}

function isAppleMobile(): boolean {
  if (typeof navigator === "undefined") return false
  const ua = navigator.userAgent
  // iPadOS reports itself as a Mac; touch support gives it away.
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (ua.includes("Macintosh") && navigator.maxTouchPoints > 1)
  )
}

function InstallSection() {
  const { t } = useT()
  const installEvent = usePwaStore((s) => s.installEvent)
  const installed = usePwaStore((s) => s.installed)
  const offlineReady = usePwaStore((s) => s.offlineReady)
  const online = usePwaStore((s) => s.online)
  const [appleMobile] = React.useState(isAppleMobile)

  const install = async () => {
    if (!installEvent) return
    await installEvent.prompt()
    await installEvent.userChoice.catch(() => null)
    usePwaStore.getState().setInstallEvent(null)
  }

  return (
    <Section title={t("settings.app")}>
      {installed ? (
        <p className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4" />
          {t("settings.installed")}
        </p>
      ) : installEvent ? (
        <div className="flex flex-col gap-1.5">
          <Button onClick={install} className="w-full pointer-coarse:h-10">
            <Download />
            {t("settings.install")}
          </Button>
          <p className="text-[11px] leading-snug text-muted-foreground">
            {t("settings.installHint")}
          </p>
        </div>
      ) : (
        <p className="text-[11px] leading-snug text-muted-foreground">
          {appleMobile
            ? t("settings.installIos")
            : t("settings.installBrowser")}
        </p>
      )}

      {/* The worker only registers in production builds, so development
          would otherwise show "preparing" forever. */}
      {(process.env.NODE_ENV === "production" || !online) && (
        <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
          {!online ? (
            <>
              <WifiOff className="h-3.5 w-3.5 text-amber-600" />
              {t("settings.offlineNow")}
            </>
          ) : offlineReady ? (
            <>
              <CloudCheck className="h-3.5 w-3.5 text-emerald-600" />
              {t("settings.offlineReady")}
            </>
          ) : (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {t("settings.offlinePending")}
            </>
          )}
        </p>
      )}
    </Section>
  )
}

/**
 * Everything a student sets once and then forgets — theme, language, run
 * speed, follow-the-block, installing — lives behind one gear button so the
 * toolbar keeps to the actions used every minute.
 */
export function SettingsMenu({
  showRunSettings = false,
}: {
  showRunSettings?: boolean
}) {
  const { t, locale } = useT()
  const setLocale = useUiStore((s) => s.setLocale)
  const speedMs = useUiStore((s) => s.speedMs)
  const setSpeedMs = useUiStore((s) => s.setSpeedMs)
  const followNode = useUiStore((s) => s.followNode)
  const setFollowNode = useUiStore((s) => s.setFollowNode)
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useMounted()

  const theme = mounted && resolvedTheme === "dark" ? "dark" : "light"
  const followId = React.useId()

  return (
    <Popover>
      <Hint label={t("settings.title")} description={t("settings.hint")}>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("settings.title")}
              className="pointer-coarse:size-10"
            />
          }
        >
          <Settings2 className="size-[18px]" />
        </PopoverTrigger>
      </Hint>

      <PopoverContent
        align="end"
        className="max-h-[calc(100dvh-5rem)] w-[21rem] max-w-[calc(100vw-1rem)] gap-0 overflow-y-auto p-0"
      >
        <div className="px-4 pt-3 pb-1">
          <h2 className="text-sm font-semibold">{t("settings.title")}</h2>
        </div>

        <Section title={t("settings.appearance")}>
          <Segmented
            block
            ariaLabel={t("toolbar.theme")}
            value={theme}
            onChange={(v) => setTheme(v)}
            options={[
              {
                value: "light",
                label: t("toolbar.themeLight"),
                icon: <Sun className="h-3.5 w-3.5 text-amber-500" />,
              },
              {
                value: "dark",
                label: t("toolbar.themeDark"),
                icon: <Moon className="h-3.5 w-3.5 text-indigo-400" />,
              },
            ]}
          />
          <p className="flex items-center justify-between text-[11px] text-muted-foreground pointer-coarse:hidden">
            {t("settings.darkShortcut")}
            <span className="flex items-center gap-1">
              <Kbd>Alt</Kbd>
              <Kbd>D</Kbd>
            </span>
          </p>
        </Section>

        <Section title={t("settings.language")}>
          <Segmented<Locale>
            block
            ariaLabel={t("settings.language")}
            value={mounted ? locale : "en"}
            onChange={setLocale}
            options={[
              { value: "en", label: "English" },
              { value: "si", label: "සිංහල" },
            ]}
          />
        </Section>

        {showRunSettings && (
          <Section title={t("settings.running")}>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium">{t("toolbar.speed")}</span>
              <Segmented<SpeedMs>
                block
                ariaLabel={t("toolbar.speed")}
                value={speedMs}
                onChange={setSpeedMs}
                options={[
                  { value: 800, label: t("toolbar.speedSlow") },
                  { value: 400, label: t("toolbar.speedNormal") },
                  { value: 150, label: t("toolbar.speedFast") },
                  { value: 0, label: t("toolbar.speedInstant") },
                ]}
              />
            </div>
            <label
              htmlFor={followId}
              className="flex cursor-pointer items-center justify-between gap-3 py-1 text-xs font-medium"
            >
              {t("toolbar.follow")}
              <Switch
                id={followId}
                checked={followNode}
                onCheckedChange={setFollowNode}
              />
            </label>
          </Section>
        )}

        <InstallSection />
      </PopoverContent>
    </Popover>
  )
}
