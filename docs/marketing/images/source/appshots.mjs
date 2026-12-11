// Sharp (2x) screenshots of the app for the post designs.
import { chromium } from "../rec/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("shots");
fs.mkdirSync(OUT, { recursive: true });
const EXE = path.join(process.env.HOME, "Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");
const edge = (id, s, t, sh, th) => ({ id, source: s, target: t, sourceHandle: sh, targetHandle: th });
const DOCS = {
  loop: { version: 2, nodes: [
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
  ] },
  error: { version: 2, nodes: [
    { id: "s", kind: "start", position: { x: 240, y: 48 }, data: {} },
    { id: "p", kind: "process", position: { x: 224, y: 160 }, data: { source: "total = 72 + 65\naverage = totl / 2" } },
    { id: "o", kind: "output", position: { x: 224, y: 304 }, data: { source: "average" } },
    { id: "e", kind: "stop", position: { x: 240, y: 416 }, data: {} },
  ], edges: [
    edge("e1", "s", "p", "port-bottom", "port-top"), edge("e2", "p", "o", "port-bottom", "port-top"),
    edge("e3", "o", "e", "port-bottom", "port-top"),
  ] },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: EXE });

async function open(docKey, viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const doc = docKey ? JSON.stringify(DOCS[docKey]) : null;
  await ctx.addInitScript(([doc]) => {
    localStorage.setItem("flowchart-sim:locale", "si");
    localStorage.setItem("flowchart-sim:theme", "light");
    if (doc) localStorage.setItem("flowchart-sim:doc:v1", doc); else localStorage.removeItem("flowchart-sim:doc:v1");
  }, [doc]);
  const page = await ctx.newPage();
  await page.goto("http://localhost:3000", { waitUntil: "networkidle" });
  await page.locator(".react-flow__node").first().waitFor();
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.getByRole("button", { name: "බ්ලොක් එක හඹා යන්න", exact: true }).click();
  await sleep(500);
  return { ctx, page };
}
const btn = (page, name) => page.getByRole("button", { name, exact: true });
const fit = async (page, out = 0) => {
  await page.locator(".react-flow__controls-fitview").click();
  for (let i = 0; i < out; i++) await page.locator(".react-flow__controls-zoomout").click();
  await sleep(500);
};
const hideControls = (page) => page.addStyleTag({ content: ".react-flow__controls,.react-flow__attribution{display:none!important}" });

if (process.argv[2] === "loop") { /* skip to loop */ } else {
// 1) Starter chart, paused at the input prompt with 72 typed (post 1 + 2).
{
  const { ctx, page } = await open(null, { width: 1280, height: 860 });
  await page.screenshot({ path: path.join(OUT, "ui_idle.png") });
  await btn(page, "ධාවනය").click();
  const field = page.locator('input[placeholder*="Enter"]');
  await field.waitFor();
  await sleep(300);
  await fit(page, 1);
  await field.fill("72");
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, "ui_input.png") });
  await hideControls(page);
  await page.locator(".react-flow").screenshot({ path: path.join(OUT, "canvas_input.png") });
  await page.locator(".react-flow__controls,.react-flow__attribution").evaluateAll(() => {});
  await field.press("Enter");
  await page.locator(".react-flow__pane").click({ position: { x: 20, y: 700 } });
  await sleep(4000);
  await page.screenshot({ path: path.join(OUT, "ui_done.png") });
  await page.locator(".react-flow").screenshot({ path: path.join(OUT, "canvas_done.png") });
  await ctx.close();
}

}
// 2) Loop finished (post 4).
{
  const { ctx, page } = await open("loop", { width: 1160, height: 1100 });
  await page.locator("select").first().selectOption({ label: "සැණෙකින්" });
  await btn(page, "ධාවනය").click();
  await sleep(2500);
  await fit(page, 1);
  await hideControls(page);
  await page.locator(".react-flow").screenshot({ path: path.join(OUT, "canvas_loop.png") });
  await page.screenshot({ path: path.join(OUT, "ui_loop.png") });
  await ctx.close();
}

if (process.argv[2] !== "loop") {
// 3) Error (post 3): the failing block and the message card.
{
  const { ctx, page } = await open("error", { width: 1280, height: 900 });
  await btn(page, "ධාවනය").click();
  await sleep(2500);
  await page.locator('button[title*="Checks"]').click();
  await sleep(500);
  await page.getByRole("tab", { name: /ප්‍රතිදානය/ }).click();
  await sleep(500);
  await fit(page, 1);
  const node = page.locator(".react-flow__node[data-id='p']");
  const b = await node.boundingBox();
  const m = 26;
  await page.screenshot({ path: path.join(OUT, "err_block.png"), clip: { x: b.x - m, y: b.y - m, width: b.width + 2 * m, height: b.height + 2 * m } });
  const card = page.getByText("විචල්‍යය තවම සාදා නැත").first().locator("xpath=ancestor::div[contains(@class,'border')][1]");
  await card.screenshot({ path: path.join(OUT, "err_card.png") });
  await page.screenshot({ path: path.join(OUT, "ui_error.png") });
  await ctx.close();
}
}
await browser.close();
console.log(fs.readdirSync(OUT).join(" "));
