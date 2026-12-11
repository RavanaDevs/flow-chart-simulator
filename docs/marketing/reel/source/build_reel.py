"""Builds reel.html: a time-driven 1080x1920 animation. window.render(t) draws the frame at t seconds."""
from pathlib import Path

HERE = Path(__file__).parent
SKETCH = (HERE / "assets/sketch.svg.html").read_text()

HTML = r"""<!doctype html><html lang="si"><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/v2.css">
<style>
html,body{width:1080px;height:1920px;overflow:hidden;margin:0}
body{background:#111318}
.scene{position:absolute;inset:0;overflow:hidden;visibility:hidden}
.a{position:absolute;opacity:0;will-change:transform,opacity}
h1,.h{font-family:var(--head);font-weight:700;letter-spacing:-2px;line-height:1.08;white-space:nowrap;margin:0}
.paper{background:#f4f3ef;color:#111318}.dark{background:#111318;color:#fff}.blue{background:#2e5bff;color:#fff}
.mono{font-family:var(--mono)}
#wipe{position:absolute;left:0;right:0;height:1920px;z-index:50;transform:translateY(100%)}

/* s1 */
.sk{left:250px;top:930px;width:580px;height:700px;border-radius:8px;overflow:hidden;
 background:#fffdf6 repeating-linear-gradient(transparent 0 39px,#dfe6f3 39px 41px);box-shadow:0 24px 60px rgba(17,19,24,.14),0 0 0 1px rgba(17,19,24,.06)}
.sk::before{content:"";position:absolute;left:58px;top:0;bottom:0;width:2.5px;background:#f2b3b3}
.sk svg{position:relative;display:block;height:640px;width:auto;margin:34px auto 0}
.tag{font:600 30px var(--mono);padding:10px 22px;border-radius:14px;border:2.5px solid #cfccc2;color:#6b6f7a;background:#fff}

/* s2 */
.logo{width:150px;height:150px;border-radius:40px;background:#fff;left:465px;top:560px}
.logo::after{content:"";position:absolute;inset:40px;background:#111318;transform:rotate(45deg);border-radius:10px}
.pill{font:700 36px var(--head);padding:16px 30px;border-radius:999px;display:inline-flex;align-items:center;gap:14px;white-space:nowrap}
.dot{width:16px;height:16px;border-radius:50%;background:#3ddc84;display:block}

/* footage cards */
.card{background:#fff;border-radius:30px;overflow:hidden}
.card img{display:block;width:100%;height:100%;object-fit:cover}
.idx{font:600 34px var(--mono);color:#9a9fab}

/* s4 */
.stage{left:70px;top:620px;width:940px;height:860px;border-radius:32px;background:#f8f9fb;border:2px solid #dddbd3}
.chip{font:600 48px var(--mono);padding:18px 32px;border-radius:20px;background:#fff;border:2px solid #dddbd3;display:flex;gap:22px;align-items:center;white-space:nowrap}

/* s6 */
.row{left:110px;width:860px;display:flex;justify-content:space-between;font:600 40px var(--body);padding:30px 0;border-top:2px solid rgba(255,255,255,.3)}
.row span:last-child{color:rgba(255,255,255,.75);font-weight:500}
</style></head><body>

<!-- S1: paper hook -->
<div class="scene paper" id="s1">
  <div class="a h" id="s1l1" style="left:80px;top:300px;font-size:82px">පොතේ ඇඳපු flowchart එක</div>
  <div class="a h" id="s1l2" style="left:80px;top:420px;font-size:170px;color:#2e5bff;letter-spacing:-4px">run වෙනවා</div>
  <div class="a h" id="s1l3" style="left:80px;top:640px;font-size:104px">දැකලා තියෙනවද?</div>
  <div class="a sk" id="s1sk">__SKETCH__</div>
  <div class="a tag" id="s1tag" style="left:700px;top:880px">static</div>
</div>

<!-- S2: reveal -->
<div class="scene dark" id="s2">
  <div class="a logo" id="s2logo"></div>
  <div class="a h" id="s2t1" style="left:0;right:0;text-align:center;top:780px;font-size:150px;letter-spacing:-5px">Flowchart</div>
  <div class="a h" id="s2t2" style="left:0;right:0;text-align:center;top:940px;font-size:150px;letter-spacing:-5px">Simulator</div>
  <div class="a" id="s2p" style="left:0;right:0;top:1170px;display:flex;justify-content:center;gap:18px">
    <span class="pill" style="background:#fff;color:#111318"><i class="dot"></i>දැන් live</span>
    <span class="pill" style="border:2.5px solid #3a3e4a;color:#fff">100% Free</span>
    <span class="pill" style="border:2.5px solid #3a3e4a;color:#fff">O/L ICT</span>
  </div>
</div>

<!-- S3: demo -->
<div class="scene dark" id="s3">
  <div class="a idx" id="s3i1" style="left:84px;top:250px">01 / 03</div>
  <div class="a idx" id="s3i2" style="left:84px;top:250px">02 / 03</div>
  <div class="a idx" id="s3i3" style="left:84px;top:250px">03 / 03</div>
  <div class="a h" id="s3t1" style="left:80px;top:300px;font-size:140px">අඳින්න.</div>
  <div class="a h" id="s3t2" style="left:80px;top:300px;font-size:140px"><span style="color:#f5a524">Run</span> කරන්න.</div>
  <div class="a h" id="s3t3" style="left:80px;top:300px;font-size:140px">බලන්න.</div>
  <div class="a card" id="s3card" style="left:120px;top:520px;width:840px;height:1050px"><img id="foot1"></div>
  <div class="a pill" id="s3pass" style="left:690px;top:480px;background:#14a06b;color:#fff;font-size:40px">✓ Pass</div>
</div>

<!-- S4: errors -->
<div class="scene paper" id="s4">
  <div class="a h" id="s4t1" style="left:80px;top:280px;font-size:108px">Error එකක් ආවද?</div>
  <div class="a h" id="s4t2" style="left:80px;top:410px;font-size:108px;color:#e5484d">බය වෙන්න එපා.</div>
  <div class="a stage" id="s4stage"></div>
  <img class="a" id="s4blk" src="assets/err_block.png" style="left:230px;top:690px;width:620px">
  <img class="a" id="s4card" src="assets/err_card.png" style="left:110px;top:1110px;width:860px;border-radius:14px">
  <div class="a chip" id="s4chip" style="left:0;right:0;margin:auto;width:max-content;top:1330px">
    <span id="s4bad" style="color:#e5484d">totl</span><span style="color:#9a9fab">→</span><span id="s4good" style="color:#14a06b">total</span></div>
  <div class="a" id="s4sub" style="left:0;right:0;text-align:center;top:1520px;font:500 40px var(--body);color:#6b6f7a">Error එකයි, fix එකයි — දෙකම සිංහලෙන්</div>
</div>

<!-- S5: loop -->
<div class="scene dark" id="s5">
  <div class="a h" id="s5t1" style="left:80px;top:230px;font-size:92px">Loop එකක් කියන්නේ</div>
  <div class="a h" id="s5t2" style="left:80px;top:340px;font-size:92px;color:#f5a524">ආපසු යන ඊතලයක්</div>
  <div class="a h" id="s5t3" style="left:80px;top:450px;font-size:92px">විතරයි.</div>
  <div class="a card" id="s5card" style="left:70px;top:620px;width:700px;height:875px"><img id="foot2"></div>
  <div class="a mono" id="s5lab" style="left:800px;top:700px;font-size:34px;color:#9a9fab">count</div>
  <div class="a h" id="s5num" style="left:796px;top:740px;font-size:260px;color:#f5a524;letter-spacing:-6px">1</div>
  <div class="a" id="s5hint" style="left:800px;top:1060px;width:220px;font:500 34px/1.35 var(--body);color:#9a9fab">1 සිට 5 දක්වා, එකම block එකෙන්</div>
</div>

<!-- S6: CTA -->
<div class="scene blue" id="s6">
  <div class="a" id="s6logo" style="left:110px;top:380px;width:110px;height:110px;border-radius:30px;background:#fff"><div style="position:absolute;inset:30px;background:#2e5bff;transform:rotate(45deg);border-radius:7px"></div></div>
  <div class="a h" id="s6t" style="left:110px;top:530px;font-size:130px;letter-spacing:-4px;line-height:1">Flowchart<br>Simulator</div>
  <div class="a h" id="s6s" style="left:110px;top:820px;font-size:64px;letter-spacing:-1px;color:rgba(255,255,255,.85)">අඳින්න. Run කරන්න. බලන්න.</div>
  <div class="a row" id="s6r1" style="top:980px"><span>Free</span><span>Rs. 0</span></div>
  <div class="a row" id="s6r2" style="top:1090px"><span>Install / Login</span><span>ඕනේ නෑ</span></div>
  <div class="a row" id="s6r3" style="top:1200px;border-bottom:2px solid rgba(255,255,255,.3)"><span>O/L ICT</span><span>සිංහල · English</span></div>
  <div class="a pill" id="s6cta" style="left:110px;top:1370px;background:#fff;color:#2e5bff;font-size:46px;padding:24px 40px">Link එක comment එකේ ↓</div>
</div>

<div id="wipe"></div>

<script>
const $ = (id) => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const outCubic = (p) => 1 - Math.pow(1 - p, 3);
const outBack = (p) => { const c = 1.9; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
const inCubic = (p) => p * p * p;

// show element el between tin and tout with an entrance style
function show(id, t, tin, tout, kind = "up", dur = 0.4) {
  const el = $(id); if (!el) return;
  const pi = clamp((t - tin) / dur), po = tout == null ? 0 : clamp((t - (tout - 0.22)) / 0.22);
  let op = clamp(pi * 3) * (1 - po), tr = "";
  if (kind === "up") tr = `translateY(${(1 - outCubic(pi)) * 60 - inCubic(po) * 40}px)`;
  if (kind === "pop") tr = `scale(${pi < 1 ? 0.5 + 0.5 * outBack(pi) : 1 - po * 0.1})`;
  if (kind === "stamp") tr = `scale(${pi < 1 ? 1.6 - 0.6 * outCubic(pi) : 1})`;
  if (kind === "rise") tr = `translateY(${(1 - outCubic(pi)) * 500}px) rotate(${-3 + (1 - outCubic(pi)) * 6}deg)`;
  if (kind === "fade") tr = "";
  el.style.opacity = op; el.style.transform = tr;
}
function scene(id, t, a, b) { $(id).style.visibility = t >= a && t < b ? "visible" : "hidden"; }

// footage: 30 fps jpg sequences
const FOOT = { foot1: { dir: "out/pass_30/", n: 271 }, foot2: { dir: "out/loop_30/", n: 218 } };
async function footage(id, t, start) {
  const f = FOOT[id]; const i = clamp(Math.floor((t - start) * 30) + 1, 1, f.n);
  const src = f.dir + String(i).padStart(4, "0") + ".jpg"; const img = $(id);
  if (!img.src.endsWith(src)) { img.src = src; await img.decode().catch(() => {}); }
}

const CUTS = [[6.0, "#111318"], [14.0, "#f4f3ef"], [18.0, "#111318"], [23.0, "#2e5bff"]];
const PRINTS = [19.94, 20.43, 20.89, 21.39, 21.86];

window.render = async function (t) {
  scene("s1", t, 0, 4.0); scene("s2", t, 3.8, 6.0); scene("s3", t, 6.0, 14.0);
  scene("s4", t, 14.0, 18.0); scene("s5", t, 18.0, 23.0); scene("s6", t, 23.0, 99);

  // S1
  show("s1l1", t, 0.2, null, "up"); show("s1l2", t, 0.9, null, "stamp", 0.3); show("s1l3", t, 1.6, null, "up");
  show("s1sk", t, 0.4, null, "rise", 0.7); show("s1tag", t, 2.6, null, "pop", 0.35);
  const wob = t > 2.6 && t < 3.8 ? Math.sin((t - 2.6) * 18) * 1.2 * (1 - (t - 2.6) / 1.2) : 0;
  if (t > 1.1) $("s1sk").style.transform = `rotate(${-3 + wob}deg)`;

  // S2 circle reveal
  const r = outCubic(clamp((t - 3.8) / 0.45)) * 2300;
  $("s2").style.clipPath = `circle(${r}px at 540px 960px)`;
  show("s2logo", t, 4.05, null, "pop", 0.4); show("s2t1", t, 4.3, null, "up"); show("s2t2", t, 4.45, null, "up");
  show("s2p", t, 4.85, null, "up");

  // S3
  show("s3card", t, 6.0, null, "up", 0.5);
  show("s3i1", t, 6.1, 7.47, "fade"); show("s3t1", t, 6.1, 7.47, "up");
  show("s3i2", t, 7.47, 11.27, "fade"); show("s3t2", t, 7.47, 11.27, "up");
  show("s3i3", t, 11.27, null, "fade"); show("s3t3", t, 11.27, null, "up");
  show("s3pass", t, 11.32, null, "pop", 0.35);
  if (t >= 5.9 && t < 14.1) await footage("foot1", t, 6.0);

  // S4
  show("s4t1", t, 14.15, null, "up"); show("s4t2", t, 15.0, null, "stamp", 0.3);
  show("s4stage", t, 14.2, null, "fade", 0.3);
  show("s4blk", t, 14.45, null, "pop", 0.35);
  if (t > 14.6 && t < 14.95) $("s4blk").style.transform = `translateX(${Math.sin((t - 14.6) * 70) * 14 * (1 - (t - 14.6) / 0.35)}px)`;
  show("s4card", t, 15.4, null, "up", 0.4); show("s4chip", t, 16.2, null, "pop", 0.35); show("s4sub", t, 16.8, null, "up");
  $("s4bad").style.textDecoration = t > 16.5 ? "line-through" : "none"; $("s4bad").style.textDecorationThickness = "5px";
  $("s4good").style.opacity = t > 16.5 ? 1 : 0.25;

  // S5
  show("s5t1", t, 18.1, null, "up"); show("s5t2", t, 18.5, null, "up"); show("s5t3", t, 18.9, null, "up");
  show("s5card", t, 18.2, null, "up", 0.5); show("s5lab", t, 19.2, null, "fade"); show("s5hint", t, 20.2, null, "up");
  let k = 0; PRINTS.forEach((p) => { if (t >= p) k++; });
  $("s5num").textContent = String(Math.max(k, 1));
  const lastP = PRINTS[Math.max(k - 1, 0)];
  show("s5num", t, 19.94, null, "pop", 0.3);
  if (k > 1) $("s5num").style.transform = `scale(${1 + 0.35 * Math.exp(-(t - lastP) * 9)})`;
  if (t >= 17.9 && t < 23.1) await footage("foot2", t, 18.0);

  // S6
  show("s6logo", t, 23.1, null, "pop"); show("s6t", t, 23.25, null, "up"); show("s6s", t, 23.7, null, "up");
  show("s6r1", t, 24.0, null, "up"); show("s6r2", t, 24.15, null, "up"); show("s6r3", t, 24.3, null, "up");
  show("s6cta", t, 24.8, null, "pop", 0.4);
  if (t > 25.4) $("s6cta").style.transform = `scale(${1 + 0.04 * Math.sin((t - 25.4) * 6)})`;

  // wipes
  const w = $("wipe"); w.style.transform = "translateY(100%)";
  for (const [c, col] of CUTS) {
    const p = (t - (c - 0.22)) / 0.44;
    if (p >= 0 && p <= 1) { w.style.background = col; w.style.transform = `translateY(${100 - 200 * p}%)`; }
  }
};
window.render(0);
</script></body></html>"""

(HERE / "reel.html").write_text(HTML.replace("__SKETCH__", SKETCH), encoding="utf-8")
print("built")
