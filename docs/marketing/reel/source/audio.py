"""Original BGM + SFX for the reel, synthesized from scratch (no samples), timed to the scene events.

120 BPM, D - A - Bm - G, one chord per bar (2 s). Writes bgm.wav, sfx.wav and mix.wav.
"""
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

SR = 44100
DUR = 27.0
N = int(SR * DUR)
rng = np.random.default_rng(7)


def t_(d):
    return np.arange(int(SR * d)) / SR


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def lp(x, f, o=2):
    return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)


def bp(x, lo, hi, o=2):
    return sosfilt(butter(o, [lo, hi], "band", fs=SR, output="sos"), x)


def place(buf, at, sig, g=1.0):
    i = int(at * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(sig))
    buf[i:j] += sig[: j - i] * g


def adsr(n, a=0.005, d=0.1, s=0.0, r=0.05, hold=None):
    tt = np.arange(n) / SR
    env = np.ones(n)
    env = np.where(tt < a, tt / max(a, 1e-6), env)
    dd = (tt - a) / max(d, 1e-6)
    env = np.where((tt >= a) & (tt < a + d), 1 - (1 - s) * dd, env)
    env = np.where(tt >= a + d, s, env)
    if hold is not None:
        rel = (tt - hold) / max(r, 1e-6)
        env = np.where(tt >= hold, env * np.clip(1 - rel, 0, 1), env)
    return env


def saw(f, d):
    tt = t_(d)
    return 2 * ((f * tt) % 1.0) - 1


# ------------------------------------------------------------------ instruments
def kick():
    tt = t_(0.45)
    f = 45 + 95 * np.exp(-tt / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-tt / 0.16)
    click = lp(rng.standard_normal(len(tt)), 3000) * np.exp(-tt / 0.004) * 0.3
    return np.tanh((body + click) * 1.6)


def clap():
    tt = t_(0.3)
    n = bp(rng.standard_normal(len(tt)), 900, 4000)
    env = np.zeros(len(tt))
    for k, off in enumerate([0, 0.011, 0.022]):
        env += np.where(tt >= off, np.exp(-(tt - off) / (0.012 if k < 2 else 0.12)), 0)
    return n * env * 0.8


def hat(open_=False):
    tt = t_(0.35 if open_ else 0.08)
    n = hp(rng.standard_normal(len(tt)), 7500, 4)
    return n * np.exp(-tt / (0.09 if open_ else 0.022)) * 0.5


def pluck(m, d=0.45):
    f = mtof(m)
    tt = t_(d)
    x = np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt) + 0.12 * np.sin(6 * np.pi * f * tt)
    return x * np.exp(-tt / 0.16) * np.minimum(1, tt / 0.003)


def pad(notes, d):
    x = np.zeros(int(SR * d))
    for m in notes:
        for det in (-0.08, 0.0, 0.08):
            x += saw(mtof(m + det), d)
    x = lp(x / (3 * len(notes)), 1400, 2)
    return x * adsr(len(x), a=0.25, d=0.4, s=0.75, r=0.35, hold=d - 0.35)


def bass(m, d):
    f = mtof(m)
    tt = t_(d)
    x = np.sin(2 * np.pi * f * tt) + 0.3 * lp(saw(f, d), 400)
    return x * adsr(len(x), a=0.004, d=0.12, s=0.6, r=0.05, hold=d - 0.05)


# ------------------------------------------------------------------ music
CHORDS = [  # (pad notes, bass root)
    ([62, 66, 69], 38),  # D
    ([57, 61, 64, 69], 33),  # A
    ([59, 62, 66], 35),  # Bm
    ([55, 59, 62, 67], 31),  # G
]
ARP = [0, 1, 2, 3, 2, 1, 2, 3]

drums = np.zeros(N)
padbus = np.zeros(N)
bassbus = np.zeros(N)
arpbus = np.zeros(N)
fx = np.zeros(N)
kicks = []


def section(t):
    if t < 4:
        return "intro"
    if t < 14:
        return "full"
    if t < 18:
        return "half"
    if t < 25:
        return "full"
    return "outro"


K, C, H, HO = kick(), clap(), hat(), hat(True)
for bar in range(14):
    t0 = bar * 2.0
    notes, root = CHORDS[bar % 4]
    if t0 < DUR:
        place(padbus, t0, pad(notes, 2.05), 0.55 if t0 < 25 else 0.0)
    tones = sorted(notes)[:3] + [sorted(notes)[0] + 12]
    for i in range(8):  # eighth notes
        t = t0 + i * 0.25
        if t >= DUR:
            break
        sec = section(t)
        beat = i // 2
        if sec in ("full",) or (sec == "half" and beat in (0, 2)):
            if i % 2 == 0:
                place(drums, t, K, 0.95)
                kicks.append(t)
        if sec == "full" and i in (2, 6):
            place(drums, t, C, 0.55)
        if sec == "half" and i == 6:
            place(drums, t, C, 0.5)
        if (sec == "intro" and t >= 2.0) or sec in ("full", "half"):
            place(drums, t, HO if i % 2 == 1 and sec == "full" else H, 0.35 if i % 2 else 0.22)
        if sec in ("full", "half"):
            place(bassbus, t, bass(root + (12 if i % 2 else 0), 0.24), 0.5)
        if sec != "outro" or t < 26.0:
            place(arpbus, t, pluck(tones[ARP[i]] + 12), 0.22 if sec != "intro" else 0.16)

# final chord ring for the CTA
place(padbus, 25.0, pad([62, 66, 69, 74], 2.0), 0.6)

# intro filtered; side-chain duck on the kicks
tt = np.arange(N) / SR
duck = np.ones(N)
for k in kicks:
    m = tt >= k
    duck[m] = np.minimum(duck[m], 1 - 0.55 * np.exp(-(tt[m] - k) / 0.13))
intro_mask = tt < 4.0
padbus[intro_mask] = lp(padbus, 700)[intro_mask]
arpbus[intro_mask] = lp(arpbus, 1800)[intro_mask]
music = drums * 0.9 + (padbus * 0.8 + bassbus + arpbus) * duck
# riser into the reveal
rt = t_(1.0)
riser = bp(rng.standard_normal(len(rt)), 300, 6000) * (rt / 1.0) ** 2 * 0.35
riser += np.sin(2 * np.pi * np.cumsum(200 + 900 * rt ** 2) / SR) * (rt ** 2) * 0.12
place(fx, 3.0, riser)
# fade out the last second
fade = np.clip((DUR - tt) / 1.2, 0, 1)
music = (music + fx) * fade

# ------------------------------------------------------------------ sfx
sfx = np.zeros(N)


def pop(f=700, d=0.09):
    tt = t_(d)
    ff = f * (1 + 0.8 * np.exp(-tt / 0.012))
    return np.sin(2 * np.pi * np.cumsum(ff) / SR) * np.exp(-tt / 0.03)


def whoosh(d=0.45, lo=300, hi=3500):
    tt = t_(d)
    n = rng.standard_normal(len(tt))
    a = bp(n, lo, lo * 2.5)
    b = bp(n, hi / 2.5, hi)
    mix = np.sin(np.pi * tt / d)  # bell
    sweep = tt / d
    return (a * (1 - sweep) + b * sweep) * mix ** 2 * 0.9


def click(f=2600):
    tt = t_(0.03)
    return (np.sin(2 * np.pi * f * tt) * 0.6 + hp(rng.standard_normal(len(tt)), 2000) * 0.5) * np.exp(-tt / 0.006)


def bell(f, d=0.8):
    tt = t_(d)
    x = np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * f * 2.76 * tt) * np.exp(-tt / 0.08)
    return x * np.exp(-tt / 0.28) * np.minimum(1, tt / 0.002)


def chime():
    x = np.zeros(int(SR * 1.0))
    place(x, 0.0, bell(1318.5), 0.5)
    place(x, 0.085, bell(1975.5), 0.45)
    return x


def buzz():
    x = np.zeros(int(SR * 0.4))
    for off in (0.0, 0.16):
        tt = t_(0.12)
        sq = np.sign(np.sin(2 * np.pi * 150 * tt)) * 0.5 + np.sign(np.sin(2 * np.pi * 155 * tt)) * 0.5
        place(x, off, lp(sq, 1800) * np.minimum(1, (0.12 - tt) / 0.02) * 0.55)
    return x


def impact():
    tt = t_(1.2)
    boom = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-tt / 0.08)) / SR) * np.exp(-tt / 0.45)
    hit = lp(rng.standard_normal(len(tt)), 2500) * np.exp(-tt / 0.05) * 0.5
    return np.tanh((boom + hit) * 1.4) * 0.9


def blip(f):
    tt = t_(0.12)
    return np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.045) * np.minimum(1, tt / 0.002)


EVENTS = [
    # S1 hook
    (0.2, pop(620), 0.5), (0.4, whoosh(0.5, 200, 2500), 0.35), (0.9, impact()[: int(SR * 0.4)], 0.45),
    (1.6, pop(760), 0.5), (2.6, pop(980, 0.07), 0.45),
    # S2 reveal
    (4.0, impact(), 0.9), (4.05, pop(520), 0.4), (4.3, pop(700), 0.35), (4.85, pop(900), 0.35),
    # S3 demo (footage marks + 6.0)
    (5.78, whoosh(), 0.55), (7.47, click(), 0.8), (9.61, click(2200), 0.6),
    (9.77, click(3200), 0.5), (9.98, click(3000), 0.5), (10.43, click(2000), 0.7), (11.27, chime(), 0.8),
    # S4 errors
    (13.78, whoosh(), 0.55), (14.15, pop(640), 0.4), (14.45, pop(520), 0.4), (14.6, buzz(), 0.7),
    (15.0, impact()[: int(SR * 0.35)], 0.4), (15.4, whoosh(0.3, 600, 4000), 0.3), (15.5, bell(1046.5), 0.4),
    (16.2, pop(800), 0.4), (16.5, chime(), 0.5),
    # S5 loop
    (17.78, whoosh(), 0.55), (18.1, pop(600), 0.3), (18.5, pop(700), 0.3), (18.9, pop(800), 0.3),
    (19.39, click(), 0.8),
    *[(p, blip(mtof(74 + 2 * i if i < 3 else 74 + [0, 2, 4, 5, 7][i])), 0.55)
      for i, p in enumerate([19.94, 20.43, 20.89, 21.39, 21.86])],
    (22.34, chime(), 0.7),
    # S6 CTA
    (22.78, whoosh(), 0.55), (23.0, impact(), 0.8), (23.1, pop(520), 0.35), (24.8, pop(900), 0.45),
    (24.85, bell(1760, 0.6), 0.3),
]
for at, sig, g in EVENTS:
    place(sfx, at, sig, g)


def norm(x, peak=0.9):
    return x / (np.max(np.abs(x)) + 1e-9) * peak


music = norm(music, 0.8)
sfx = norm(sfx, 0.9)
mix = np.tanh(music * 0.62 + sfx * 0.72)
for name, x in (("bgm", music), ("sfx", sfx), ("mix", mix)):
    st = np.stack([x, x], axis=1).astype(np.float32)
    wavfile.write(f"{name}.wav", SR, st)
print("ok", len(mix) / SR, "s")
