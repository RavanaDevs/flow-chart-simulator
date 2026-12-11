"""Post images, v2: flat, editorial, mixed Sinhala-English copy."""
from pathlib import Path

HERE = Path(__file__).parent


def page(title, body, css="", theme=""):
    return f"""<!doctype html><html lang="si"><head><meta charset="utf-8"><title>{title}</title>
<link rel="stylesheet" href="v2.css"><style>{theme}{css}</style></head><body>
<div class="top"><div class="word"><i></i>Flowchart Simulator</div><div class="meta">O/L ICT</div></div>
{body}
<div class="bottom"><span>Free · Browser එකේම run වෙනවා · සිංහල / English</span><span style="display:flex;align-items:center;gap:10px;color:var(--fg);font-weight:600"><i style="width:10px;height:10px;border-radius:50%;background:#3ddc84;display:block"></i>දැන් live</span></div>
</body></html>"""


ICON = {
    "step": '<path d="M6 5l9 7-9 7z"/><path d="M19 5v14"/>',
    "back": '<path d="M18 5l-9 7 9 7z"/><path d="M5 5v14"/>',
    "vars": '<path d="M8 4C6 4 5 5 5 7v3l-2 2 2 2v3c0 2 1 3 3 3"/><path d="M16 4c2 0 3 1 3 3v3l2 2-2 2v3c0 2-1 3-3 3"/><path d="M9.5 9l5 6M14.5 9l-5 6"/>',
    "speed": '<path d="M12 14l4.5-4.5"/><path d="M3.5 18a9.5 9.5 0 1 1 17 0"/>',
}


def icon(name, color):
    return (f'<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="{color}" '
            f'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{ICON[name]}</svg>')


# A textbook-style line drawing of the same pass/fail chart, for the "paper" side.
DRAWING = """<svg viewBox="0 0 456 560" width="456" height="560" fill="none" stroke="#a3a6ae" stroke-width="2.5" stroke-linejoin="round">
 <defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 1L9 5L0 9z" fill="#a3a6ae" stroke="none"/></marker></defs>
 <rect x="158" y="44" width="140" height="50" rx="25"/>
 <path d="M228 94v34" marker-end="url(#a)"/>
 <path d="M168 132h150l-30 56h-150z"/>
 <path d="M228 188v34" marker-end="url(#a)"/>
 <path d="M228 224l96 60-96 60-96-60z"/>
 <path d="M228 344v34" marker-end="url(#a)"/>
 <path d="M168 382h150l-30 56h-150z"/>
 <path d="M324 284h44v206h-72" marker-end="url(#a)"/>
 <path d="M228 438v28" marker-end="url(#a)"/>
 <rect x="158" y="468" width="140" height="50" rx="25"/>
 <g fill="#7d818b" stroke="none" font-family="Noto Sans Sinhala, Inter" font-weight="500" text-anchor="middle" font-size="19">
  <text x="228" y="75">ආරම්භය</text><text x="228" y="166" font-family="JetBrains Mono">marks</text>
  <text x="228" y="290" font-family="JetBrains Mono" font-size="17">marks &gt; 35</text>
  <text x="228" y="416" font-family="JetBrains Mono">"Pass"</text><text x="228" y="499">නැවතුම</text>
  <text x="352" y="276" font-size="15" font-family="Inter">no</text><text x="246" y="368" font-size="15" font-family="Inter">yes</text>
 </g></svg>"""

SKETCH = """
<svg viewBox="0 0 360 560" width="360" height="560">
 <defs><filter id="rough"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4"/>
   <feDisplacementMap in="SourceGraphic" scale="4.5"/></filter>
   <marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
   <path d="M0 0L10 5L0 10" fill="none" stroke="#24366b" stroke-width="2"/></marker></defs>
 <g filter="url(#rough)" stroke="#24366b" stroke-width="3" fill="none" stroke-linecap="round">
  <rect x="110" y="20" width="140" height="56" rx="28"/>
  <path d="M180 78v40" marker-end="url(#ah)"/>
  <path d="M120 124h150l-30 58h-150z"/>
  <path d="M180 184v40" marker-end="url(#ah)"/>
  <path d="M180 228l90 60-90 60-90-60z"/>
  <path d="M180 350v40" marker-end="url(#ah)"/>
  <path d="M120 396h150l-30 58h-150z"/>
  <path d="M180 456v30" marker-end="url(#ah)"/>
  <rect x="110" y="490" width="140" height="52" rx="26"/>
 </g>
 <g font-family="Abhaya Libre" font-weight="700" fill="#24366b" text-anchor="middle">
  <text x="180" y="55" font-size="22">ආරම්භය</text>
  <text x="180" y="160" font-size="22">marks</text>
  <text x="180" y="294" font-size="21">marks &gt; 35</text>
  <text x="180" y="432" font-size="22">"Pass"</text>
  <text x="180" y="523" font-size="22">නැවතුම</text>
 </g>
</svg>"""

# ---------------------------------------------------------------- 1: problem -> it's live
P1 = page("1", f"""
<div style="position:absolute;left:72px;top:170px;right:72px">
  <div style="display:flex;gap:12px"><span class="pill"><span class="live"></span>දැන් live</span><span class="pill ghost">100% Free</span></div>
  <h1 style="font-size:84px;margin-top:34px">
    <span class="l">පොතේ ඇඳපු flowchart එක</span>
    <span class="l ac">run කරලා බලන්න.</span>
  </h1>
</div>
<div class="paper">{SKETCH}</div>
<div class="shot p-b"><img src="shots/c_input.png"></div>
<div class="cap c-a"><span>පොතේ</span><span class="mono" style="font-size:17px">static</span></div>
<div class="cap c-b"><span>Simulator එකේ</span><span class="mono" style="font-size:17px;color:var(--blue)">● running</span></div>
""", """
.panel{position:absolute;background:#fbfaf7;border:1.5px dashed #cfccc2;border-radius:20px;overflow:hidden}
.paper{position:absolute;left:78px;top:560px;width:446px;height:590px;transform:rotate(-2.5deg);border-radius:6px;overflow:hidden;
 background:#fffdf6 repeating-linear-gradient(transparent 0 33px,#dfe6f3 33px 35px);box-shadow:0 18px 40px rgba(17,19,24,.12),0 0 0 1px rgba(17,19,24,.06)}
.paper::before{content:"";position:absolute;left:48px;top:0;bottom:0;width:2px;background:#f2b3b3}
.paper svg{display:block;height:540px;width:auto;margin:30px auto 0;position:relative}
.pcap{position:absolute;right:22px;top:14px;font:700 26px "Abhaya Libre",serif;color:#b0453f;transform:rotate(-3deg)}
.p-b{left:552px;top:560px;width:456px;height:590px}
.p-b img{height:100%;object-fit:cover;object-position:50% 20%}
.c-a{position:absolute;left:76px;top:1170px;width:448px}
.c-b{position:absolute;left:556px;top:1170px;width:448px;color:var(--fg)}
""", ":root{--accent:var(--blue)}")

# ---------------------------------------------------------------- 2: draw / run / watch
P2 = page("2", """
<div style="position:absolute;left:72px;top:168px;right:72px">
  <h1 class="steps" style="font-size:108px;letter-spacing:-2.5px;line-height:1.08">
    <span class="l"><em>01</em>අඳින්න.</span>
    <span class="l"><em>02</em><span class="ac">Run</span> කරන්න.</span>
    <span class="l"><em>03</em>බලන්න.</span>
  </h1>
</div>
<p class="lead">ඔබ අඳින flowchart එක<br>block එකෙන් block එක<br>run වෙන හැටි live බලන්න.</p>
<ul class="rows">
  <li><span>Free</span><span>Rs. 0</span></li>
  <li><span>Login / Install</span><span>ඕනේ නෑ</span></li>
  <li><span>භාෂාව</span><span>සිංහල · English</span></li>
  <li><span>Save</span><span>Auto</span></li>
</ul>
<div class="shot s2"><img src="shots/c_done.png"></div>
""", """
.steps em{font:600 26px var(--mono);font-style:normal;opacity:.6;display:inline-block;width:78px;vertical-align:top;margin-top:26px;letter-spacing:0}
.lead{position:absolute;left:72px;top:600px;width:420px;font:500 30px/1.5 var(--body);color:#c9cdd6}
.rows{position:absolute;left:72px;top:800px;width:420px;list-style:none}
.rows li{display:flex;justify-content:space-between;padding:20px 0;border-top:1.5px solid var(--rule);font:600 25px var(--body)}
.rows li:last-child{border-bottom:1.5px solid var(--rule)}
.rows li span:last-child{color:var(--sub);font-weight:500}
.s2{left:536px;top:580px;width:472px;border:none}
""", ":root{--accent:var(--amber);--bg:#111318;--fg:#fff;--sub:#9a9fab;--rule:#2a2d36}.word i::after{background:#111318}")

# ---------------------------------------------------------------- 3: errors in Sinhala
P3 = page("3", """
<div style="position:absolute;left:72px;top:170px;right:72px">
  <h1 style="font-size:90px">
    <span class="l">Error එකක් ආවද?</span>
    <span class="l ac">බය වෙන්න එපා.</span>
  </h1>
  <p class="sub" style="margin-top:26px">වැරැද්ද මොකක්ද, fix කරන්නේ කොහොමද කියලා<br>app එකම සිංහලෙන් කියනවා.</p>
</div>
<div class="stage">
  <img class="blk" src="shots/err_block.png">
  <div class="typo"><span class="bad">totl</span><span class="arr">→</span><span class="good">total</span></div>
  <img class="card" src="shots/err_card.png">
</div>
<div class="legend">
  <div><b>1</b><span><strong>Error එක</strong>මොකක්ද වැරදුනේ</span></div>
  <div><b>2</b><span><strong>Hint එක</strong>Fix කරන්නේ කොහොමද</span></div>
</div>
""", """
.stage{position:absolute;left:72px;right:72px;top:560px;height:470px;background:#f8f9fb;border:1.5px solid var(--line);border-radius:24px;overflow:hidden}
.blk{position:absolute;left:56px;top:30px;width:440px;-webkit-mask-image:radial-gradient(ellipse 62% 66% at 50% 50%,#000 70%,transparent 100%)}
.typo{position:absolute;left:560px;top:120px;display:flex;align-items:center;gap:16px;font:600 34px var(--mono);background:#fff;border:1.5px solid var(--line);border-radius:14px;padding:14px 22px}
.typo .bad{color:var(--red);text-decoration:line-through;text-decoration-thickness:3px}
.typo .good{color:var(--green)} .typo .arr{color:var(--muted)}
.card{position:absolute;left:26px;right:26px;bottom:28px;width:calc(100% - 52px);border-radius:12px}
.legend{position:absolute;left:72px;right:72px;top:1060px;display:grid;grid-template-columns:1fr 1fr;gap:24px}
.legend div{display:flex;gap:16px;align-items:flex-start}
.legend b{flex:none;width:40px;height:40px;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;font:700 20px var(--head)}
.legend strong{display:block;font:700 28px var(--head);color:var(--ink);margin-bottom:2px}
.legend span{font:500 23px var(--body);color:var(--muted)}
""", ":root{--accent:var(--red)}")

# ---------------------------------------------------------------- 4: loops, for teachers
P4 = page("4", f"""
<div style="position:absolute;left:72px;top:168px;right:72px">
  <span class="pill" style="background:var(--amber);color:#111">Teachers ලට</span>
  <h1 style="font-size:80px;margin-top:30px">
    <span class="l">Loop එකක් කියන්නේ</span>
    <span class="l ac">ආපසු යන ඊතලයක්</span>
    <span class="l">විතරයි.</span>
  </h1>
</div>
<ul class="feat">
  <li>{icon("step", "#f5a524")}<div><strong>Step</strong>එක block එකක් ගානේ යන්න</div></li>
  <li>{icon("back", "#f5a524")}<div><strong>Step back</strong>එක step එකක් ආපස්සට</div></li>
  <li>{icon("vars", "#f5a524")}<div><strong>Values</strong>Variables වෙනස් වෙන හැටි live</div></li>
  <li>{icon("speed", "#f5a524")}<div><strong>Speed</strong>Slow ඉඳන් instant දක්වා</div></li>
</ul>
<div class="shot s4"><img src="shots/c_loop.png"><div class="ring"></div><div class="tagl">loop</div></div>
""", """
.feat{position:absolute;left:72px;top:610px;width:440px;list-style:none}
.feat li{display:flex;gap:22px;align-items:flex-start;padding:24px 0;border-top:1.5px solid var(--rule)}
.feat li:last-child{border-bottom:1.5px solid var(--rule)}
.feat svg{flex:none;margin-top:4px}
.feat strong{display:block;font:700 30px var(--head);color:#fff;margin-bottom:4px;letter-spacing:-.4px}
.feat div{font:500 23px/1.4 var(--body);color:var(--sub)}
.s4{left:560px;top:560px;width:448px;border:none}
.ring{position:absolute;left:212px;top:290px;width:66px;height:180px;border-radius:18px;border:3px solid var(--amber)}
.tagl{position:absolute;left:226px;top:484px;font:700 20px var(--mono);color:#111;background:var(--amber);padding:3px 10px;border-radius:8px}
""", ":root{--accent:var(--amber);--bg:#111318;--fg:#fff;--sub:#9a9fab;--rule:#2a2d36}.word i::after{background:#111318}")

for i, html in enumerate([P1, P2, P3, P4], 1):
    (HERE / f"v2_post{i}.html").write_text(html, encoding="utf-8")
print("built")
