"""Synthesizes an original march-style score and all sound effects, then mixes them under the narration.
Voice gets gain only. Output: audio/mix.wav (48 kHz stereo, 52.5 s).  Needs numpy + scipy."""
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly, butter, sosfilt, fftconvolve

HERE = Path(__file__).parent
import json
PTS = json.loads((HERE.parent / 'timing.json').read_text())
# storyboard seconds -> real narration seconds
R = lambda a: float(np.interp(a, [p[1] for p in PTS], [p[0] for p in PTS]))
SR, DUR = 48000, 52.5
N = int(SR * DUR)
rng = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR
noise = lambda d: rng.standard_normal(int(d * SR))
def filt(x, kind, f): return sosfilt(butter(2, f, kind, fs=SR, output='sos'), x)
def env(x, a=.005, r=.05):
    e = np.ones(len(x)); na, nr = int(a * SR), int(r * SR)
    e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return x * e
def add(bus, x, at, gain=1.0, pan=0.0):
    i = int(at * SR); n = min(len(x), N - i)
    if n <= 0: return
    bus[i:i + n, 0] += x[:n] * gain * np.sqrt((1 - pan) / 2)
    bus[i:i + n, 1] += x[:n] * gain * np.sqrt((1 + pan) / 2)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

# ---- instruments
def mallet(m, d=.45):
    t = T(d); f = hz(m)
    return env((np.sin(2*np.pi*f*t) + .35*np.sin(2*np.pi*f*3.9*t)*np.exp(-t*22)) * np.exp(-t*7), .003, .05)
def tuba(m, d=.3):
    t = T(d); f = hz(m)
    return env(sum(np.sin(2*np.pi*f*k*t)/k**1.6 for k in range(1, 6)), .02, .1) * .7
def pad(notes, d):
    t = T(d); x = sum(np.sin(2*np.pi*hz(m)*(1+s)*t) for m in notes for s in (-.003, .003))
    return env(x / (2*len(notes)), .5, .7)
def snare(): x = filt(noise(.1), 'bandpass', [1200, 6000]); return x * np.exp(-T(.1)*40)
def kick(): t = T(.22); return np.sin(2*np.pi*(48*t + 30*(1-np.exp(-t*25))/25*2)) * np.exp(-t*16)

music = np.zeros((N, 2))
BPM = 112; beat = 60 / BPM; bar = 4 * beat
# (end time, chords, melody density, drums)
def section(t):
    if t < R(7.8):  return [(50, [62, 65, 69]), (46, [58, 62, 65])], 'sparse', False     # temple mystery
    if t < R(17.7): return [(48, [60, 64, 67]), (53, [60, 65, 69]), (55, [59, 62, 67]), (48, [60, 64, 67])], 'march', True
    if t < R(26.9): return [(45, [57, 60, 64]), (45, [57, 60, 64]), (41, [57, 60, 65]), (40, [56, 59, 64])], 'storm', True
    if t < R(42.5): return [(50, [62, 65, 69]), (46, [58, 62, 65]), (48, [60, 64, 67]), (45, [57, 61, 64])], 'sparse', False
    return [(48, [60, 64, 67]), (53, [60, 65, 69]), (55, [59, 62, 67]), (48, [60, 64, 67])], 'march', t < R(49.4)
MEL = [0, 1, 2, 1, 2, 3, 2, 1]
b = 0; t = 0.0
while t < DUR - .3:
    chords, style, drums = section(t + .01); root, ch = chords[b % len(chords)]
    add(music, pad(ch, min(bar + .4, DUR - t)), t, .16)
    for i in range(8):
        at = t + i * beat / 2; tones = ch + [ch[0] + 12]
        if style == 'march':
            if i % 2 == 0: add(music, tuba(root - 12 + (7 if i % 4 == 2 else 0)), at, .32)
            if i in (0, 2, 3, 4, 6, 7): add(music, mallet(tones[MEL[(i + b) % 8]] + 12), at, .17, .25)
        elif style == 'storm':
            add(music, tuba(root - 12, .24), at, .24 if i % 2 == 0 else .16)
            if i % 2 == 0: add(music, mallet(tones[MEL[(i // 2 + b) % 8]] + 12, .3), at, .13, -.2)
        else:
            if i in (0, 3, 6): add(music, mallet(tones[(i // 3 + b) % 4] + 12, 1.1), at, .15, .3 if i == 3 else -.3)
            if i == 0: add(music, tuba(root - 12, 1.4), at, .17)
        if drums:
            if i % 4 == 0: add(music, kick(), at, .28)
            if i % 4 == 2: add(music, snare(), at, .11, .1)
    t += bar; b += 1
add(music, pad([48, 60, 64, 67, 72], 1.4), R(51.1), .3)

# ---- effects
sfx = np.zeros((N, 2))
def whoosh(at, g=.22): at = R(at); x = noise(.5); t = T(.5); y = filt(x, 'bandpass', [300, 2500]) * np.sin(np.pi*t/.5)**2; add(sfx, y, at - .25, g)
def bed(a, b, lo, hi, g, a_in=.5, r=.6, wob=3.0):
    a, b = R(a), R(b); d = b - a; t = T(d)
    for pan in (-.7, .7):
        x = filt(noise(d), 'bandpass', [lo, hi]) * (1 + .25*np.sin(2*np.pi*wob*t + pan*4))
        add(sfx, env(x, a_in, r), a, g, pan)
def drip(at, g=.09, pan=0.): at = R(at); t = T(.18); add(sfx, np.sin(2*np.pi*(900*t + 2600*t*t)) * np.exp(-t*30), at, g, pan)
def pop(at, g=.2): at = R(at); t = T(.14); add(sfx, np.sin(2*np.pi*(320*t + 1800*t*t)) * np.exp(-t*24), at, g)
def bubbles(a, b, g=.07):
    for at in np.arange(a, b, .07): drip(at + rng.random()*.05, g * (.4 + rng.random()), rng.random()*1.4 - .7)
def splash(at, g=.5):
    at = R(at); t = T(.9); add(sfx, filt(noise(.9), 'bandpass', [500, 7000]) * np.exp(-t*5), at, g*.5); add(sfx, kick(), at, g*.7)
def bong(at, m, g=.14): at = R(at); t = T(1.2); f = hz(m); add(sfx, (np.sin(2*np.pi*f*t) + .5*np.sin(2*np.pi*f*2.76*t))*np.exp(-t*4), at, g)

for at, p in [(.5, -.6), (1.7, .5), (2.9, -.2), (3.4, .7), (36.0, .4), (38.6, -.5)]: drip(at, .1, p)
for at in [3.75, 7.8, 12.25, 17.7, 21.75, 23.4, 26.95, 35.7, 42.55, 45.7, 49.45]: whoosh(at)
bed(4.9, 7.8, 2500, 11000, .025); bubbles(5.2, 7.8, .04)                 # first rain
pop(9.45); pop(9.75, .17); bong(10.3, 79, .07)                           # engineers
bed(12.25, 17.7, 200, 1400, .05); bubbles(12.6, 17.4, .045)              # hidden river
bed(17.7, 21.75, 2000, 11000, .07); bed(18.6, 21.75, 120, 900, .07, 1.5) # storm and river
t_ = T(2.4); add(sfx, env(filt(noise(2.4), 'lowpass', 140) * np.exp(-t_*1.3), .08, .4), R(18.0), .9)   # thunder
splash(21.1, .45)
bed(21.6, 23.5, 150, 3000, .16, .2); bed(23.35, 27.0, 90, 1800, .17, .15, .5, 6)
for at in (24.3, 25.9): t_ = T(.22); add(sfx, env(np.sign(np.sin(2*np.pi*(620*t_ - 500*t_*t_))) * .3, .01, .08), R(at), .09)  # duck
bed(27.0, 31.4, 100, 1200, .1, .2, 1.5)
bong(33.0, 50, .12); bong(34.7, 45, .12)                                 # pillars
bong(36.0, 74, .12); splash(36.9, .8); pop(37.1, .25)                    # not a temple
bed(38.35, 41.4, 150, 2500, .11, .2, 1.4); bubbles(40.8, 42.4, .05)      # rush, then calm
d = 3.2; t_ = T(d); f = 55 + 75*np.clip(t_/1.2, 0, 1); ph = 2*np.pi*np.cumsum(f)/SR
add(sfx, env((np.sin(ph) + .4*np.sin(2*ph) + .2*np.sin(3*ph)) * (1 + .3*np.sin(2*np.pi*14*t_)), .3, .5), R(42.6), .09)
bed(43.2, 45.7, 300, 4000, .08)
d = 1.7; t_ = T(d); f = 500 - 340*(t_/d); add(sfx, env(np.sin(2*np.pi*np.cumsum(f)/SR) * (.5 + .5*np.sin(2*np.pi*(9 + 8*t_)*t_)), .1, .15), R(46.9), .11)
bed(46.9, 48.6, 200, 2200, .1, .1, .2); pop(48.65, .35); bong(48.75, 81, .1)
for at, m in [(50.9, 72), (51.05, 76), (51.2, 79), (51.35, 84)]: bong(at, m, .08)

# cathedral reverb on effects and music
ir_t = T(1.6); ir = filt(noise(1.6), 'lowpass', 4000) * np.exp(-ir_t*3.4); ir /= np.sqrt(np.sum(ir**2))
for bus, wet in ((sfx, .22), (music, .14)):
    for c in (0, 1): bus[:, c] += wet * fftconvolve(bus[:, c], ir)[:N]

# ---- voice (gain only) and mix
sr, v = wavfile.read(HERE / 'voice.wav')
v = v.astype(float) / (32768 if v.dtype == np.int16 else 1)
if v.ndim > 1: v = v.mean(1)
v = resample_poly(v, SR, sr)[:N]; v = np.pad(v, (0, N - len(v)))
rms = lambda x: np.sqrt(np.mean(x[np.abs(x) > np.abs(x).max()*.02]**2))
v *= .15 / rms(v)
# duck the bed while the narrator speaks
e = np.abs(v); k = int(.12 * SR); e = np.convolve(e, np.ones(k)/k, 'same'); duck = 1 - .45*np.clip(e / .08, 0, 1)
music *= .042 / rms(music.mean(1)); sfx *= .036 / rms(sfx.mean(1))
mix = v[:, None] + (music * 1.2 + sfx) * duck[:, None]
fade = int(.35 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
mix = np.tanh(mix * 1.15 / .93) * .89            # soft limiter
wavfile.write(HERE / 'mix.wav', SR, (mix * 32767).astype(np.int16))
