"""Makes every sound in the game from scratch, so there's nothing to license.

A crowd here is a few hundred separate synthetic voices, each with its own pitch, vowel, timing and distance.
Usage: python scripts/make_sounds.py src/ui/sound   (needs numpy, scipy and ffmpeg)
"""
import subprocess, sys
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

OUT, SR = sys.argv[1], 32000
rng = np.random.default_rng(1845)
u = lambda a, b: rng.uniform(a, b)
VOWELS = {'a': (760, 1250, 2600), 'e': (560, 1850, 2550), 'o': (480, 870, 2450), 'u': (340, 780, 2300), 'i': (320, 2250, 3000)}

def band(x, lo, hi, order=2): return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)
def low(x, hz, order=2): return sosfilt(butter(order, hz, 'low', fs=SR, output='sos'), x)
def high(x, hz, order=2): return sosfilt(butter(order, hz, 'high', fs=SR, output='sos'), x)
def resonate(x, f, bw):
    r = np.exp(-np.pi * bw / SR); th = 2 * np.pi * f / SR
    return lfilter([1 - r], [1, -2 * r * np.cos(th), r * r], x)

def voice(dur, f0, f1, vowel, rough=0.25, scale=1.0):
    """One person holding a vowel while the pitch slides from f0 to f1."""
    n = int(dur * SR); t = np.arange(n) / SR
    arch = np.sin(np.pi * np.clip(t / dur, 0, 1) ** 0.6)
    pitch = f0 + (f1 - f0) * arch
    pitch = pitch * (1 + 0.012 * np.sin(2 * np.pi * u(4.5, 6.5) * t + u(0, 6)) + 0.02 * low(rng.normal(size=n), 18) * 8)
    phase = 2 * np.pi * np.cumsum(pitch) / SR
    # A clipped sine stands in for vocal folds: bright, and brighter when shouting.
    src = np.tanh(3.2 * np.sin(phase) + 1.1 * np.sin(2 * phase)) + rough * rng.normal(size=n)
    src = np.diff(src, prepend=0)
    out = sum(g * resonate(src, f * scale * u(0.96, 1.04), bw) for f, bw, g in zip(VOWELS[vowel], (90, 120, 180), (1, 0.7, 0.35)))
    env = np.minimum(1, t / u(0.03, 0.12)) * np.minimum(1, (dur - t) / (dur * u(0.25, 0.5)))
    out *= np.clip(env, 0, 1)
    return out / (np.sqrt(np.mean(out ** 2)) + 1e-9)

def place(bus, x, at, gain, wrap=False):
    """Mixes a sound in, somewhere left to right and somewhere near to far."""
    pan = u(0.12, 0.88); i = int(at * SR); n = bus.shape[1]
    for ch, g in ((0, np.cos(pan * np.pi / 2)), (1, np.sin(pan * np.pi / 2))):
        if wrap:
            idx = (i + np.arange(len(x))) % n; np.add.at(bus[ch], idx, x * gain * g)
        else:
            k = min(len(x), n - i)
            if k > 0: bus[ch, i:i + k] += x[:k] * gain * g

def claps(bus, people, start, length, gain, wrap=False):
    for _ in range(people):
        t, period, tone, loud = start + rng.exponential(0.25), u(0.17, 0.27), u(900, 2300), gain * u(0.3, 1)
        end = start + length * u(0.55, 1); hit = band(rng.normal(size=int(0.03 * SR)), tone * 0.7, tone * 1.5) * np.exp(-np.arange(int(0.03 * SR)) / (0.0055 * SR))
        while t < end:
            place(bus, hit, t, loud * min(1, (end - t) / (length * 0.4)), wrap); t += period * u(0.9, 1.1)

def roar(length, attack, decay, gain):
    n = int(length * SR); t = np.arange(n) / SR
    env = np.minimum(1, t / attack) * np.exp(-np.maximum(0, t - attack * 2) / decay)
    return np.stack([(band(rng.normal(size=n), 350, 1500) + 0.5 * band(rng.normal(size=n), 1200, 3600)) * env * gain for _ in range(2)])

def space(bus, seconds, wet, wrap=False):
    """The echo of a big open bowl."""
    n = int(seconds * SR); out = []
    for ch in bus:
        ir = low(rng.normal(size=n), 2600) * np.exp(-np.arange(n) / (n / 5.5)); ir[:int(0.02 * SR)] = 0; ir /= np.sqrt(np.sum(ir ** 2))
        tail = fftconvolve(ch, ir)
        if wrap: body = tail[:len(ch)].copy(); rest = tail[len(ch):]; body[:len(rest)] += rest; tail = body
        else: tail = tail[:len(ch)]
        out.append(ch * (1 - wet * 0.5) + tail * wet)
    return np.stack(out)

def save(name, bus, peak, rate, fade=0.35, wrap=0):
    if wrap: bus = np.concatenate([bus, bus[:, :int(wrap * SR)]], axis=1)
    bus = np.stack([high(c, 70) for c in bus])
    if fade: k = int(fade * SR); bus[:, -k:] *= np.linspace(1, 0, k) ** 1.5
    bus = np.tanh(bus / np.percentile(np.abs(bus), 99.7) * 1.1); bus *= peak / np.abs(bus).max()
    pcm = (bus.T * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', str(bus.shape[0]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, f'{OUT}/{name}.mp3'], input=pcm, check=True)

def cheer(length, people, whoops, clappers, attack, decay, whistles):
    bus = np.zeros((2, int(length * SR)))
    for i in range(people):
        woman = rng.random() < 0.45; f = u(270, 430) if woman else u(150, 270)
        d = u(0.7, 2.2); at = min(length - d - 0.05, attack * abs(rng.normal(0.4, 0.5)) + rng.exponential(decay * 0.55) * (rng.random() < 0.65))
        place(bus, low(voice(d, f, f * u(1.15, 1.6), rng.choice(['a', 'a', 'e', 'o']), u(0.3, 0.8), 1.14 if woman else 1.0), u(1800, 5200)), max(0, at), u(0.1, 0.55) * np.exp(-max(0, at) / (decay * 1.6)))
    for _ in range(whoops):
        f = u(300, 520); d = u(0.5, 1.1); place(bus, low(voice(d, f, f * u(1.5, 2.1), 'u', 0.15, 1.1), 4200), u(0.15, length * 0.55), u(0.4, 0.8))
    for _ in range(whistles):
        d = u(0.35, 0.8); t = np.arange(int(d * SR)) / SR; f = u(1900, 2700); p = 2 * np.pi * np.cumsum(f + u(400, 1100) * np.sin(np.pi * t / d)) / SR
        place(bus, (np.sin(p) + 0.12 * rng.normal(size=len(t))) * np.sin(np.pi * t / d) ** 0.7, u(0.4, length * 0.6), u(0.12, 0.3))
    claps(bus, clappers, attack, length - 0.4, 1.5)
    bus /= np.sqrt(np.mean(bus ** 2)); return space(bus + roar(length, attack, decay, 2.6), 1.6, 0.55)

# --- Crowd ------------------------------------------------------------------------------------------------
L = 16.0
amb = np.zeros((2, int(L * SR)))
for _ in range(210):  # people talking: short runs of syllables
    woman = rng.random() < 0.5; f = u(180, 260) if woman else u(95, 165); at, far = u(0, L), u(700, 2600); g = u(0.05, 0.3)
    for _ in range(rng.integers(4, 12)):
        d = u(0.09, 0.26); place(amb, low(voice(d, f * u(0.9, 1.1), f * u(0.95, 1.25), rng.choice(list(VOWELS)), 0.35, 1.12 if woman else 1), far), at % L, g, True); at += d + u(0.0, 0.12)
for _ in range(16):  # someone calling out
    f = u(170, 340); place(amb, low(voice(u(0.4, 1.0), f, f * u(1.2, 1.5), rng.choice(['e', 'a', 'o']), 0.4), u(1400, 2600)), u(0, L), u(0.4, 0.85), True)
claps(amb, 9, 3.2, 3.0, 0.8, True); claps(amb, 7, 10.5, 2.4, 0.7, True)
amb /= np.sqrt(np.mean(amb ** 2)); bed = np.stack([band(rng.normal(size=amb.shape[1]), 180, 900) for _ in range(2)])
k = int(0.5 * SR); ramp = np.linspace(0, 1, k); bed[:, :k] = bed[:, :k] * ramp + bed[:, -k:] * (1 - ramp)
amb = space(amb + 0.4 * bed / bed.std(), 1.8, 0.45, True)
save('ambience', amb, 0.5, '72k', fade=0, wrap=1.5)
save('cheer-small', cheer(3.0, 70, 4, 60, 0.12, 0.9, 1), 0.7, '64k')
save('cheer-medium', cheer(4.4, 170, 14, 110, 0.18, 1.6, 4), 0.8, '64k')
save('cheer-big', cheer(7.5, 420, 44, 190, 0.32, 3.4, 11), 0.92, '72k', fade=1.4)
g = np.zeros((2, int(2.6 * SR)))
for _ in range(210):  # the home crowd when it goes wrong: a falling "ohhh"
    woman = rng.random() < 0.45; f = u(210, 300) if woman else u(115, 190); d = u(0.8, 1.6)
    v = voice(d, f * 1.12, f * 0.8, rng.choice(['o', 'o', 'u', 'a']), 0.3, 1.12 if woman else 1); place(g, low(v, u(1100, 2600)), abs(rng.normal(0.14, 0.12)), u(0.15, 0.6))
g /= np.sqrt(np.mean(g ** 2)); save('groan', space(g + roar(2.6, 0.2, 0.6, 0.8), 1.5, 0.6), 0.7, '64k')

# --- The field ----------------------------------------------------------------------------------------------
def strike(modes, noise, length, thump=0.0):
    n = int(length * SR); t = np.arange(n) / SR
    x = sum(a * np.sin(2 * np.pi * f * t + u(0, 1)) * np.exp(-t / d) for f, a, d in modes)
    burst = rng.normal(size=n) * np.exp(-t / noise[2]); x = x + noise[1] * high(burst, noise[0])
    if thump: x = x + thump * np.sin(2 * np.pi * 95 * t * np.exp(-t * 6)) * np.exp(-t / 0.05)
    return x
def field(name, x, wet, peak):
    n = int(0.9 * SR); x = np.pad(x, (0, max(0, n - len(x))))[:n]; save(name, space(np.stack([x, x]), 0.7, wet), peak, '56k', 0.2)
# An ash bat rings around 1.2 and 2.3 kHz for a few hundredths of a second. Square contact is brighter.
field('crack', strike([(1180, 1, 0.016), (2280, 0.8, 0.010), (3650, 0.45, 0.006), (560, 0.5, 0.014)], (1800, 1.1, 0.0022), 0.4, 0.5), 0.07, 0.85)
field('crack-big', strike([(1240, 1, 0.024), (2420, 1.0, 0.016), (3900, 0.7, 0.009), (610, 0.7, 0.02)], (1500, 1.5, 0.003), 0.5, 0.9), 0.1, 0.97)
field('glove', strike([(310, 1, 0.022), (640, 0.7, 0.014), (1050, 0.35, 0.008)], (700, 0.9, 0.0045), 0.3, 0.8), 0.06, 0.7)
