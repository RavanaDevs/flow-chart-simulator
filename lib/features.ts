/**
 * Feature switches for work that is not ready for students yet.
 *
 * SQL_SIMULATOR — the /sql prototype. Off: the Flowcharts/SQL switcher is
 * hidden, the install shortcut is dropped and /sql returns 404 in production
 * builds. It still opens by URL under `pnpm dev`. Turning it back on also
 * means adding "/sql" to PAGES in public/sw.js.
 */
export const FEATURES = {
  SQL_SIMULATOR: false,
} as const
