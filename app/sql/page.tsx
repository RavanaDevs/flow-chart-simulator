import { SqlShell } from "@/components/sql/sql-shell";

export const metadata = {
  title: "SQL Simulator",
  description: "Watch MySQL run a query step by step: rows filtered, grouped, sorted and changed.",
};

export default function SqlPage() {
  return <SqlShell />;
}
