import type { MetadataRoute } from "next"
import { FEATURES } from "@/lib/features"

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Flowchart Simulator",
    short_name: "Flowcharts",
    description:
      "Draw a flowchart, press Run, and watch it execute step by step. Works offline once installed.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f8fafc",
    theme_color: "#2f5bd3",
    categories: ["education", "productivity"],
    lang: "en",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
    // Left out while the SQL simulator is switched off.
    shortcuts: FEATURES.SQL_SIMULATOR
      ? [
          { name: "Flowchart editor", short_name: "Flowcharts", url: "/" },
          { name: "SQL simulator", short_name: "SQL", url: "/sql" },
        ]
      : undefined,
  }
}
