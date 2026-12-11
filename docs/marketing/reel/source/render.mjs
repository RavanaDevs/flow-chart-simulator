// Renders reel.html frame by frame. Usage: node render.mjs <outdir> [fps] [from] [to] [stepSeconds]
import { chromium } from "../rec/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
import path from "node:path";
const [outArg, fpsArg = "30", fromArg = "0", toArg = "27", stepArg] = process.argv.slice(2);
const out = path.resolve(outArg); fs.mkdirSync(out, { recursive: true });
const fps = +fpsArg, from = +fromArg, to = +toArg;
const EXE = path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
const b = await chromium.launch({ executablePath: EXE });
const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await p.goto("file://" + path.resolve("reel.html"), { waitUntil: "networkidle" });
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(500);
const step = stepArg ? +stepArg : 1 / fps;
let i = 0;
for (let t = from; t < to - 1e-9; t += step, i++) {
  await p.evaluate((t) => window.render(t), t);
  await p.screenshot({ path: path.join(out, String(i).padStart(4, "0") + ".jpg"), type: "jpeg", quality: 92 });
}
console.log("frames", i);
await b.close();
