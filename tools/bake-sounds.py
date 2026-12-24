"""Makes every sound in the game from physics-like parts: pressure waves, noise bursts and ringing modes.
Writes one file, src/media/sfx.wav, and src/sounds.js, which says where each sound starts. Needs numpy and scipy."""
import os, json, wave
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
SR = 32000; HERE = os.path.dirname(os.path.abspath(__file__)); R = np.random.default_rng(3)
n = lambda s: int(s * SR)
t = lambda s: np.arange(n(s)) / SR
def bp(x, lo, hi, o=2):
    ny = SR / 2 * .98; s = butter(o, [lo, min(hi, ny)], 'band', fs=SR, output='sos') if lo else butter(o, min(hi, ny), 'low', fs=SR, output='sos'); return sosfilt(s, x)
hp = lambda x, f, o=2: sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
noise = lambda s: R.standard_normal(n(s))
env = lambda s, a, d: np.minimum(1, t(s) / max(a, 1e-5)) * np.exp(-t(s) / d)
norm = lambda x, p=1: x / (np.abs(x).max() + 1e-9) * p
def at(L, *parts): # mix parts given as (start seconds, signal, gain)
    o = np.zeros(n(L))
    for s, x, g in parts: i = n(s); m = min(len(x), len(o) - i); o[i:i + m] += x[:m] * g if m > 0 else 0
    return o
def fade(x, s=.01): k = min(n(s), len(x)); x = x.copy(); x[-k:] *= np.linspace(1, 0, k) ** 1.5; return x
def modes(s, f, d, a=None, jit=.012, strike=.0006): # something solid being struck
    T = t(s); o = np.zeros(len(T)); a = a or [1] * len(f)
    for fi, di, ai in zip(f, d if hasattr(d, '__len__') else [d] * len(f), a):
        fi = fi * (1 + R.normal() * jit)
        if fi < SR * .48: o += ai * np.exp(-T / (di * R.uniform(.8, 1.2))) * np.sin(6.2832 * fi * T + R.random() * 6.28)
    return o * np.minimum(1, T / strike)
def blast(T): # the pressure wave of a muzzle: a sharp rise, then suction
    x = np.arange(n(T * 5)) / SR / T; return (1 - x) * np.exp(-1.4 * x)
def sweep(s, f0, f1, d, k=18): T = t(s); return np.sin(6.2832 * np.cumsum(f1 + (f0 - f1) * np.exp(-T * k)) / SR) * np.exp(-T / d)
def drive(x, g): return np.tanh(x * g) / np.tanh(g)
def metal(s=.12, base=2400, d=.018, k=9): return modes(s, [base * r for r in (1, 1.37, 1.83, 2.41, 2.93, 3.7, 4.6, .52, .73)][:k], d, [1, .8, .7, .6, .5, .35, .25, .5, .6][:k]) + .5 * hp(noise(s), 2500) * env(s, .0003, .004)

def shot(T, crack, body, low, lowf, length, bright, action, tail=.5):
    L = length; w = blast(T); o = np.zeros(n(L))
    o += at(L, (.0008, w, 1.0), (.0008 + R.uniform(.0021, .0033), w, -.42), (.0008 + R.uniform(.0048, .0075), bp(np.r_[w, np.zeros(n(.01))], 0, 2600), .5), (.013, bp(np.r_[w, np.zeros(n(.01))], 0, 1500), -.28)) * 2.6
    o += hp(noise(L), 1400) * env(L, .0002, crack) * bright * 2.6; o += bp(noise(L), 700, 4200) * env(L, .0004, crack * 2.8) * 3.2
    o += bp(noise(L), 160, 950) * env(L, .0008, body * .8) * 2.0; o += bp(noise(L), 80, 260) * env(L, .002, body * 1.2) * .75
    o += np.pad(sweep(L, lowf * 3.4, lowf, low * .8, 34), 0)[:n(L)] * .5
    o += bp(noise(L), 110, 480) * env(L, .0015, body * 1.35) * 2.3; o += np.pad(sweep(L, 210, 88, body * 1.1, 26), 0)[:n(L)] * .42 # weight in the chest, under the crack
    o = drive(o, 1.9); air = bp(noise(L), 250, 3000) * (np.exp(-t(L) / (body * 4.2)) - np.exp(-t(L) / .012)) * .24 * tail; o += air
    for d, g in ((.019, .3), (.031, .22), (.047, .17), (.068, .11)): # walls and floor nearby
        k = n(d * R.uniform(.9, 1.1)); e = bp(o, 90, 2800); o[k:] += e[:-k] * g * tail
    for s, base, g, d in action: o += at(L, (s * R.uniform(.94, 1.06), metal(.09, base * R.uniform(.95, 1.05), d), g))
    dark = np.exp(-t(L) / .010); o = o + .55 * bp(o, 0, 380) - sosfiltfilt(butter(1, 3600, 'high', fs=SR, output='sos'), o) * (.62 - .34 * dark) # bright only for the first instant
    o = hp(o, 34); return fade(norm(drive(o * (1 + .7 * np.exp(-t(L) / .006)), 1.1), .97), .05)
GUNS = {
    'pistol': lambda: shot(.00055, .0055, .030, .045, 72, .62, 1.0, [(.016, 2900, .07, .010), (.052, 2300, .10, .014)]),
    'heavy': lambda: shot(.00085, .0075, .046, .075, 56, .75, .95, [(.018, 2300, .07, .012), (.062, 1800, .11, .017)]),
    'revolver': lambda: shot(.00095, .0095, .052, .085, 52, .85, 1.1, [(.0, 3400, .03, .02)], .7),
    'smg': lambda: shot(.00045, .0045, .022, .034, 84, .45, 1.05, [(.011, 3100, .10, .009), (.034, 2500, .12, .011)], .4),
    'rifle': lambda: shot(.0007, .0085, .040, .062, 62, .75, 1.25, [(.014, 2700, .08, .010), (.046, 2050, .12, .015)], .65),
    'shotgun': lambda: shot(.0013, .011, .070, .115, 43, .95, .85, [(.0, 1500, .02, .02)], .8),
}
def far(x): N = n(1.0); y = np.pad(x, (0, N)); return fade(norm(bp(fftconvolve(y, R.standard_normal(n(.5)) * np.exp(-t(.5) / .11))[:N] * .05 + bp(y, 0, 1100)[:N], 45, 1500), .8), .2)
S = {}
for k, f in GUNS.items():
    for i in range(3): S[f'{k}{i}'] = f()
    S[k + 'Far'] = far(S[k + '0'])

# ---- Handling
clack = lambda b, g=1, s=.11: norm(metal(s, b, .013) + .7 * bp(noise(s), 500, 2600) * env(s, .0004, .008) + .5 * modes(s, [310, 520, 880], .012), g)
rub = lambda s, lo, hi: bp(noise(s), lo, hi) * np.sin(np.pi * np.linspace(0, 1, n(s))) ** 1.2 * (.6 + .4 * np.abs(bp(noise(s), 0, 60)) / .1).clip(0, 1.6)
S['dry'] = at(.12, (0, clack(3600), .8), (.018, clack(5200), .35))
S['magOut'] = fade(norm(at(.34, (0, clack(2700), .55), (.03, rub(.17, 900, 5200), .5), (.2, clack(1500), .35))), .03)
S['magIn'] = fade(norm(at(.36, (0, rub(.13, 800, 4600), .4), (.13, clack(1700), 1), (.145, modes(.2, [190, 330, 540], .022), .5), (.165, clack(3300), .4))), .03)
S['rack'] = fade(norm(at(.42, (0, clack(2500), .55), (.02, rub(.13, 1200, 6500), .6), (.17, clack(2000), .6), (.215, rub(.05, 1500, 7000), .5), (.25, clack(1700), 1), (.258, modes(.15, [240, 410], .02), .4))), .03)
S['pump'] = fade(norm(at(.5, (0, rub(.09, 500, 3600), .7), (.08, clack(1150), 1), (.09, modes(.2, [170, 290, 470], .025), .7), (.23, rub(.08, 500, 3600), .7), (.305, clack(1400), 1), (.312, modes(.2, [200, 330, 520], .025), .7))), .04)
S['cylinder'] = fade(norm(at(.55, (0, clack(3100), .6), *[(.09 + i * (.026 + i * .0025), clack(4300 + i * 60), .3 * (1 - i / 14)) for i in range(11)], (.47, clack(2100), 1))), .02)
S['shellIn'] = fade(norm(at(.22, (0, rub(.07, 700, 3800), .5), (.06, clack(1900), 1), (.07, modes(.12, [420, 700], .014), .5))), .02)
S['raise'] = fade(norm(at(.28, (0, bp(rub(.2, 250, 2600), 200, 3000), .8), (.1, clack(2600), .22), (.14, clack(3500), .15))), .03)
for i in range(4): # brass on concrete: a bright ring, a few bounces
    f = R.uniform(3900, 5200); b = [(0, 1), (.10 * R.uniform(.8, 1.3), .5), (.17 * R.uniform(.9, 1.3), .28), (.215 * R.uniform(1, 1.3), .15), (.25 * R.uniform(1, 1.25), .08)]
    S[f'brass{i}'] = fade(norm(at(.5, *[(s, modes(.16, [f, f * 1.52, f * 2.13, f * 2.71], .024, [1, .7, .5, .3]) + hp(noise(.16), 3000) * env(.16, .0002, .0016) * .6, g) for s, g in b]), .8), .03)
S['hull0'] = fade(norm(at(.4, *[(s, modes(.1, [820, 1370, 2150], .010, [1, .6, .4]) + bp(noise(.1), 900, 4000) * env(.1, .0003, .003) * .6, g) for s, g in ((0, 1), (.12, .45), (.2, .2), (.25, .1))]), .7), .03)

# ---- Impacts
debris = lambda L, count, lo, hi, d: at(L, *[(abs(R.exponential(d)), bp(noise(.02), lo, hi) * env(.02, .0002, R.uniform(.001, .004)), R.uniform(.08, .5)) for _ in range(count)])
def concrete(): return fade(norm(drive(at(.42, (0, blast(.0005), 1), (0, bp(noise(.2), 900, 7000) * env(.2, .0002, .009), 1), (0, bp(noise(.2), 200, 1100) * env(.2, .0005, .022), .9), (.012, debris(.4, 26, 1400, 9000, .07), .8)), 1.6), .9), .05)
def steel(b): return fade(norm(drive(at(.75, (0, blast(.0004), .8), (0, hp(noise(.1), 1800) * env(.1, .0002, .005), 1), (0, modes(.75, [b, b * 1.61, b * 2.27, b * 3.11, b * 4.36, b * 5.6, b * 7.1], [.16, .13, .1, .075, .05, .035, .02], [1, .9, .8, .7, .5, .4, .3]), .55), (0, sweep(.2, 300, 120, .03), .4)), 1.5), .9), .1)
def wooden(): return fade(norm(drive(at(.35, (0, modes(.2, [210, 385, 640, 990, 1500], .017, [1, .9, .7, .5, .3]), 1), (0, bp(noise(.2), 600, 5200) * env(.2, .0002, .008), 1), (.008, debris(.32, 16, 900, 5200, .05), .6)), 1.5), .9), .05)
for i in range(3): S[f'concrete{i}'] = concrete(); S[f'metal{i}'] = steel([520, 690, 840][i]); S[f'wood{i}'] = wooden()
S['brick0'] = concrete(); S['brick1'] = concrete()
S['tile0'] = fade(norm(at(.5, (0, S['concrete0'], .6), (0, modes(.3, [3100, 4700, 6900, 9300], .02), .7), (.02, at(.45, *[(R.exponential(.09), modes(.06, [R.uniform(3000, 8500)], .012), R.uniform(.1, .4)) for _ in range(18)]), .8)), .9), .05)
S['gravel0'] = fade(norm(at(.5, (0, bp(noise(.2), 200, 2400) * env(.2, .0005, .024), 1), (.004, debris(.48, 60, 700, 6500, .075), 1.1)), .85), .05); S['card0'] = fade(norm(at(.25, (0, bp(noise(.15), 160, 1600) * env(.15, .0005, .018), 1), (0, bp(noise(.1), 2000, 7000) * env(.1, .0002, .003), .35)), .7), .04)
def ricochet(): L = R.uniform(.45, .7); T = t(L); f = R.uniform(3600, 5200) * np.exp(-T * R.uniform(1.6, 2.6)) * (1 + .03 * np.sin(6.28 * R.uniform(26, 44) * T)); return fade(norm((np.sin(6.2832 * np.cumsum(f) / SR) * .8 + bp(noise(L), 2500, 7000) * .12) * np.exp(-T / .14) * np.minimum(1, T / .004), .6), .1)
S['ric0'], S['ric1'] = ricochet(), ricochet()
for i in range(2): S[f'whip{i}'] = fade(norm(at(.3, (0, blast(.00022), 1), (.0006, -blast(.00022), .9), (0, hp(noise(.1), 2600) * env(.1, .0002, .0045), .9), (.003, bp(noise(.28), 900, 5200) * np.exp(-t(.28) / .05) * np.minimum(1, t(.28) / .012), .35)), .85), .08)
for i in range(2): S[f'flesh{i}'] = fade(norm(drive(at(.24, (0, sweep(.2, 210, 78, .032), 1), (0, bp(noise(.2), 120, 900) * env(.2, .001, .02), 1.2), (0, bp(noise(.1), 1500, 4200) * env(.1, .0005, .006), .25)), 1.4), .85), .04)  # a padded thump, nothing wet

# ---- What the player needs to hear
S['hit'] = fade(norm(at(.09, (0, modes(.09, [2350, 3520, 5300], .010, [1, .7, .35], 0, .0003), 1), (0, hp(noise(.02), 4000) * env(.02, .0001, .0012), .7)), .8), .02)
S['headshot'] = fade(norm(at(.2, (0, S['hit'], .9), (.006, modes(.19, [3140, 4710, 6280], .034, [1, .55, .3], 0, .0004), .9)), .85), .04)
S['kill'] = fade(norm(at(.55, (0, drive(sweep(.3, 190, 58, .075), 1.8), 1), (0, bp(noise(.1), 700, 4200) * env(.1, .0002, .007), .8), (.0, modes(.5, [622, 933, 1244, 1866], [.12, .11, .08, .05], [1, .8, .5, .3], 0, .001), .45), (.075, modes(.45, [932, 1398, 1864, 2796], [.15, .13, .09, .05], [1, .8, .5, .3], 0, .001), .6)), .92), .1)
S['hurt'] = fade(norm(drive(at(.4, (0, sweep(.35, 150, 48, .07), 1), (0, bp(noise(.3), 90, 620) * env(.3, .002, .04), .9)), 1.5), .9), .08)
S['down'] = fade(norm(at(1.5, (0, drive(sweep(1.4, 120, 30, .34, 5), 1.6), 1), (0, bp(noise(1.4), 60, 420) * env(1.4, .004, .22), .7), (.05, modes(1.4, [220, 233, 330], .4, [1, .8, .5], 0, .05), .18)), .9), .4)
S['spawn'] = fade(norm(at(.6, (0, bp(noise(.5), 300, 3800) * np.sin(np.pi * np.linspace(0, 1, n(.5))) ** 2, .5), (.22, clack(2300), .5), (.3, clack(1700), .7)), .7), .08)
S['ui'] = fade(norm(at(.05, (0, modes(.05, [1650, 2480], .006, [1, .5], 0, .0004), 1)), .5), .01); S['ok'] = fade(norm(at(.16, (0, clack(2100), .7), (.03, modes(.13, [740, 1110], .03, [1, .6], 0, .001), .5)), .7), .03)
S['begin'] = fade(norm(at(1.3, (0, drive(sweep(1.2, 110, 41, .3, 8), 1.7), 1), (0, S['metal0'], .5), (.0, modes(1.2, [164.8, 246.9, 329.6, 493.9], .34, [1, .8, .5, .3], 0, .004), .4)), .92), .4)
S['over'] = fade(norm(at(2.4, *[(i * .2, modes(2, [f, f * 1.5, f * 2, f * 3], .5, [1, .6, .4, .15], 0, .004), .5) for i, f in enumerate((164.8, 196, 246.9))], (.0, drive(sweep(1.6, 100, 41, .4, 6), 1.5), .8), (.4, drive(sweep(1.6, 90, 41, .5, 6), 1.5), .7)), .92), .7)

# ---- Feet
def step(kind):
    heel = sweep(.12, 160, 70, .014) ; scuff = lambda lo, hi, d: bp(noise(.16), lo, hi) * env(.16, .004, d)
    if kind == 'concrete': x = at(.22, (0, heel, .8), (0, scuff(500, 4200, .012), .7), (.055, scuff(900, 6000, .018), .32))
    if kind == 'metal': x = at(.4, (0, heel, .7), (0, scuff(600, 5000, .009), .6), (0, modes(.4, [168, 291, 437, 702, 1130, 1790], [.09, .08, .06, .04, .03, .02], [1, .9, .7, .5, .3, .2]), .55), (.06, scuff(1200, 6000, .012), .2))
    if kind == 'gravel': x = at(.3, (0, heel, .5), (0, debris(.28, 46, 900, 7000, .05), 1.1), (0, scuff(400, 3000, .035), .5))
    if kind == 'wood': x = at(.25, (0, heel, .8), (0, modes(.2, [140, 236, 390, 610], .026, [1, .8, .5, .3]), .8), (0, scuff(500, 3600, .010), .5))
    return fade(norm(x, .8), .04)
for k in ('concrete', 'metal', 'gravel', 'wood'):
    for i in range(3): S[f'step_{k}{i}'] = step(k)
S['land'] = fade(norm(at(.3, (0, sweep(.25, 140, 55, .035), 1), (0, bp(noise(.2), 200, 2600) * env(.2, .002, .025), .8), (.03, rub(.18, 500, 3000), .25)), .85), .05)

# ---- Loops (the ends are cross-faded so they repeat cleanly)
def loop(x, c=.7): k = n(c); w = np.linspace(0, 1, k); y = x[:-k].copy(); y[:k] = y[:k] * np.sqrt(w) + x[-k:] * np.sqrt(1 - w); return y
L = 6.7; T = t(L)
S['room~'] = loop(norm(bp(noise(L), 40, 320) * .9 + bp(noise(L), 300, 1600) * .10 + sum(a * np.sin(6.2832 * f * T) for f, a in ((60, .05), (120, .16), (180, .05), (240, .07), (360, .03))), .5))
gust = 1 + .5 * bp(np.repeat(R.standard_normal(64), len(T) // 64 + 1)[:len(T)], 0, .7) * 6; S['tunnel~'] = loop(norm(bp(noise(L), 70, 420) * gust + bp(noise(L), 380, 620) * .18 * gust + .06 * np.sin(6.2832 * 60 * T), .55))
beat = np.zeros(len(T)); per = SR / 21.5
for i in range(int(len(T) / per)): j = int(i * per + R.normal() * 14); g = (1, .72, .9, .66)[i % 4]; p = bp(noise(.05), 60, 900) * env(.05, .001, .009) * g; m = min(len(p), len(T) - j); beat[j:j + m] += p[:m] if j >= 0 else 0
S['engine~'] = loop(norm(beat + .22 * np.sin(6.2832 * 43 * T) * 2 + bp(noise(L), 900, 3400) * .05 + .05 * np.sin(6.2832 * 512 * T + .8 * np.sin(6.2832 * 21.5 * T)), .7))
S['drip0'] = fade(norm(at(.3, (0, np.sin(6.2832 * np.cumsum(1150 + 900 * (1 - np.exp(-t(.2) * 60))) / SR) * np.exp(-t(.2) / .022), 1), (0, hp(noise(.02), 3000) * env(.02, .0002, .001), .3)), .5), .05)

out, at_, table = [], 0, {}
for k, x in S.items(): x = np.clip(x, -1, 1); table[k.rstrip('~')] = [at_, len(x)] + ([1] if k.endswith('~') else []); out.append(x); out.append(np.zeros(64)); at_ += len(x) + 64
a = np.concatenate(out); w = wave.open(HERE + '/../src/media/sfx.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a * 32767).astype('<i2').tobytes()); w.close()
open(HERE + '/../src/sounds.js', 'w').write('// Made by tools/bake-sounds.py: [first sample, length, 1 if it loops] of every sound in media/sfx.wav.\nexport const RATE = %d;\nexport const SOUNDS = %s;\n' % (SR, json.dumps(table).replace('"', "'").replace("], '", "],\n  '")))
print(len(S), 'sounds', round(len(a) / SR, 1), 's', round(len(a) * 2 / 1e6, 2), 'MB')
