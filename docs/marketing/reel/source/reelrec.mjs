// Clean app footage for the reel (no captions), with event timestamps for SFX sync.
// Usage: node reelrec.mjs <pass|loop> <outdir>
import { chromium } from "../rec/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
import path from "node:path";

const [scene, outArg] = process.argv.slice(2);
const outDir = path.resolve(outArg);
const EXE = path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
const edge = (id, s, t, sh, th) => ({ id, source: s, target: t, sourceHandle: sh, targetHandle: th });
const LOOP = { version: 2, nodes: [
  { id: "s", kind: "start", position: { x: 240, y: 48 }, data: {} },
  { id: "p1", kind: "process", position: { x: 224, y: 160 }, data: { source: "count = 1" } },
  { id: "o", kind: "output", position: { x: 224, y: 272 }, data: { source: "count" } },
  { id: "p2", kind: "process", position: { x: 224, y: 384 }, data: { source: "count = count + 1" } },
  { id: "d", kind: "if", position: { x: 208, y: 496 }, data: { source: "count > 5" } },
  { id: "e", kind: "stop", position: { x: 240, y: 688 }, data: {} },
], edges: [
  edge("e1", "s", "p1", "port-bottom", "port-top"), edge("e2", "p1", "o", "port-bottom", "port-top"),
  edge("e3", "o", "p2", "port-bottom", "port-top"), edge("e4", "p2", "d", "port-bottom", "port-top"),
  edge("e5", "d", "e", "true-bottom", "port-top"), edge("e6", "d", "o", "false-right", "port-right"),
] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const marks = [];
const mark = (name) => { marks.push({ name, t: Date.now() / 1000 }); };

const browser = await chromium.launch({ executablePath: EXE });
const context = await browser.newContext({ viewport: { width: 864, height: 1080 }, deviceScaleFactor: 1.25 });
const doc = scene === "loop" ? JSON.stringify(LOOP) : null;
await context.addInitScript(([doc]) => {
  localStorage.setItem("flowchart-sim:locale", "si");
  localStorage.setItem("flowchart-sim:theme", "light");
  if (doc) localStorage.setItem("flowchart-sim:doc:v1", doc); else localStorage.removeItem("flowchart-sim:doc:v1");
}, [doc]);
const page = await context.newPage();
await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
await page.locator(".react-flow__node").first().waitFor();
await page.addStyleTag({ content: `nextjs-portal{display:none!important}
  #mk-cur{position:fixed;z-index:100000;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgba(17,19,24,.28);
  border:2.5px solid rgba(17,19,24,.85);pointer-events:none;transition:left .4s ease,top .4s ease,transform .12s;left:-60px;top:-60px}
  #mk-cur.down{transform:scale(.7)}` });
await page.evaluate(() => { const k = document.createElement("div"); k.id = "mk-cur"; document.body.appendChild(k); });
const btn = (name) => page.getByRole("button", { name, exact: true });
await btn("බ්ලොක් එක හඹා යන්න").click();
await page.locator(".react-flow__controls").evaluate((e) => (e.style.opacity = "0"));
await page.locator(".react-flow__attribution").evaluate((e) => (e.style.display = "none")).catch(() => {});
async function point(loc) {
  const b = await loc.boundingBox();
  await page.evaluate(([x, y]) => { const k = document.getElementById("mk-cur"); k.style.left = x + "px"; k.style.top = y + "px"; }, [b.x + b.width / 2, b.y + b.height / 2]);
  await sleep(480);
}
async function click(loc, name) {
  await point(loc);
  await page.evaluate(() => document.getElementById("mk-cur").classList.add("down"));
  mark(name);
  await loc.click();
  await sleep(120);
  await page.evaluate(() => document.getElementById("mk-cur").classList.remove("down"));
}
const hideCursor = () => page.evaluate(() => { const k = document.getElementById("mk-cur"); k.style.transition = "none"; k.style.left = "-60px"; });

// screencast capture
const fdir = path.join(outDir, scene + "_frames"); fs.rmSync(fdir, { recursive: true, force: true }); fs.mkdirSync(fdir, { recursive: true });
const frames = [];
const cdp = await context.newCDPSession(page);
cdp.on("Page.screencastFrame", (f) => {
  const file = path.join(fdir, String(frames.length).padStart(5, "0") + ".jpg");
  frames.push({ file, t: f.metadata.timestamp });
  fs.writeFileSync(file, Buffer.from(f.data, "base64"));
  cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});

if (scene === "pass") {
  await page.locator("select").first().selectOption({ label: "1x (සාමාන්‍ය)" });
  await page.mouse.click(5, 1075);
}
if (scene === "loop") {
  await page.locator("select").first().selectOption({ label: "2x (වේගවත්)" });
  await page.mouse.click(5, 1075);
}
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1080, maxHeight: 1350, everyNthFrame: 1 });
await page.evaluate(() => { document.getElementById("mk-cur").style.left = "-50px"; });
await sleep(400);
mark("start");

if (scene === "pass") {
  await sleep(600);
  await click(btn("ධාවනය"), "run");
  await sleep(400);
  await page.locator(".react-flow__controls-fitview").click({ force: true });
  await page.locator(".react-flow__controls-zoomout").click({ force: true });
  const field = page.locator('input[placeholder*="Enter"]');
  await field.waitFor();
  mark("prompt");
  await sleep(300);
  await click(field, "focus");
  for (const ch of "72") { mark("key"); await field.press(ch); await sleep(200); }
  await sleep(250);
  mark("enter");
  await field.press("Enter");
  await hideCursor();
  await page.locator(".react-flow__pane").click({ position: { x: 760, y: 1000 } });
  // wait for the output popover showing Pass
  for (let i = 0; i < 100; i++) {
    if (await page.evaluate(() => [...document.querySelectorAll("span")].some((x) => x.textContent === "out"))) { mark("pass"); break; }
    await sleep(40);
  }
  for (let i = 0; i < 100; i++) {
    if (await btn("ධාවනය").isVisible().catch(() => false)) { mark("finished"); break; }
    await sleep(40);
  }
  await sleep(1500);
}

if (scene === "loop") {
  await page.locator(".react-flow__controls-fitview").click({ force: true });
  await page.locator(".react-flow__controls-zoomout").click({ force: true });
  await sleep(500);
  await click(btn("ධාවනය"), "run");
  await hideCursor();
  let last = 0;
  for (let i = 0; i < 400; i++) {
    const n = await page.evaluate(() => {
      const out = [...document.querySelectorAll("span")].find((x) => x.textContent === "out");
      const box = out && out.closest("div.rounded-xl");
      return box ? box.querySelectorAll(".leading-snug").length : 0;
    });
    if (n > last) { for (let k = last + 1; k <= n; k++) mark("print" + k); last = n; }
    if (await btn("ධාවනය").isVisible().catch(() => false) && last >= 5) { mark("finished"); break; }
    await sleep(30);
  }
  await sleep(1500);
}

await cdp.send("Page.stopScreencast");
await sleep(200);
const end = Date.now() / 1000;
const t0 = frames[0].t;
const lines = [];
frames.forEach((fr, i) => {
  const next = i + 1 < frames.length ? frames[i + 1].t : end;
  lines.push(`file '${fr.file}'`, `duration ${Math.max(0.001, next - fr.t).toFixed(4)}`);
});
lines.push(`file '${frames[frames.length - 1].file}'`);
fs.writeFileSync(path.join(outDir, scene + "_concat.txt"), lines.join("\n"));
fs.writeFileSync(path.join(outDir, scene + "_marks.json"), JSON.stringify(marks.map((m) => ({ name: m.name, t: +(m.t - t0).toFixed(3) })), null, 1));
console.log(scene, "frames", frames.length, "dur", (end - t0).toFixed(2));
console.log(marks.map((m) => `${m.name}@${(m.t - t0).toFixed(2)}`).join(" "));
await browser.close();
