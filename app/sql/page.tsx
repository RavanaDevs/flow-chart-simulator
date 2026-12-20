import { notFound } from "next/navigation"
import { SqlShell } from "@/components/sql/sql-shell"
import { FEATURES } from "@/lib/features"

export const metadata = {
  title: "SQL Simulator",
  description:
    "Watch MySQL run a query step by step: rows filtered, grouped, sorted and changed.",
}

export default function SqlPage() {
  // Not shipped yet: hidden from production, still reachable under `pnpm dev`.
  if (!FEATURES.SQL_SIMULATOR && process.env.NODE_ENV === "production")
    notFound()
  return <SqlShell />
}
