#!/usr/bin/env python3
"""Guide-character overlay track for the 5-minute tutorials (owner 2026-12-12, OWNER-RULES §40 in follow-done-ops).

Draws the shared guide character small in a bottom corner of a finished tutorial video:
- the mouth follows the narration audio itself (Gemini TTS gives no word timings): loudness and spectrum per frame
  -> Preston Blair mouth shapes (the explainer kit's m_B..m_H, closed = base), Rhubarb-style smoothing
- blinks every 2.6-4.8 s, calm expressions per cue (intro / mistake / outro)
- at most two light moments a video (a small gesture at the intro and a thumbs-up at the outro); the body never sways
- moves to the other bottom corner (mirrored, so it always faces the screen) when the highlight ring, a callout box or
  other busy content comes near its corner; it never stays on top of the field being explained

Output: <out>.mov (RGBA box-sized frames, qtrle) + <out>.json ({x expression parts, box size}) for upload/avatar.js.

  python3 track.py --video in.mp4 --voice voice.wav --cues cues.json --kit kit_dir --out av
"""
import argparse, json, math, os, random, subprocess, sys
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('--video', required=True)
ap.add_argument('--voice', required=True, help='narration only (no music), any format ffmpeg reads')
ap.add_argument('--cues', required=True, help='json [{id, t, dur}] in ms on the video clock')
ap.add_argument('--kit', required=True, help='folder with base.png, m_*.png, e_*.png, w_*.png (640x640 RGBA)')
ap.add_argument('--out', required=True)
ap.add_argument('--size', type=int, default=0, help='box height in px (default 27%% of the video height)')
ap.add_argument('--corner', default='right', choices=['right', 'left'])
ap.add_argument('--seed', type=int, default=7)
a = ap.parse_args()
random.seed(a.seed)


def probe(path, entries):
    out = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', entries, '-of', 'json', path])
    return json.loads(out)


info = probe(a.video, 'stream=width,height,r_frame_rate:format=duration')
VW, VH = info['streams'][0]['width'], info['streams'][0]['height']
num, den = info['streams'][0]['r_frame_rate'].split('/')
FPS = float(num) / float(den)
DUR = float(info['format']['duration'])
N = int(DUR * FPS)
BOX = a.size or int(VH * 0.22) // 2 * 2
MARGIN = int(VW * 0.018)

# ---------------------------------------------------------------- kit
def load_kit(d):
    k = {}
    for f in sorted(os.listdir(d)):
        if f.endswith('.png'):
            im = Image.open(os.path.join(d, f)).convert('RGBA')
            k[f[:-4]] = im
    if 'base' not in k:
        sys.exit(f'kit {d}: base.png missing')
    return k


KIT = load_kit(a.kit)
# owner 2026-12-12: the character sits inside a round badge; only a gesture (arm / paw) may reach out of the circle.
# BOX = circle diameter; the canvas around it leaves room for a raised arm on both sides and above.
from PIL import ImageDraw, ImageFilter
D = BOX
CAN = int(D * 1.5) // 2 * 2
CCX, CCY = CAN / 2, CAN - D / 2 - 6                       # circle centre (bottom of the canvas)
bx = KIT['base'].getbbox()
SCALE = D * 0.82 / (bx[2] - bx[0])                         # head and shoulders fill the circle
KW = int(KIT['base'].width * SCALE)
OX = int(CCX - (bx[0] + bx[2]) / 2 * SCALE)              # kit → canvas offset: head centred, top of head near the rim
OY = int(CCY - D / 2 + D * 0.06 - bx[1] * SCALE)
yy, xx = np.mgrid[0:CAN, 0:CAN]
SS = 4                                                    # draw circles 4x larger, then shrink: smooth edges


def disc(r, fill=255):
    m = Image.new('L', (CAN * SS, CAN * SS), 0)
    ImageDraw.Draw(m).ellipse([(CCX - r) * SS, (CCY - r) * SS, (CCX + r) * SS, (CCY + r) * SS], fill=fill)
    return m.resize((CAN, CAN), Image.LANCZOS)


INSIDE = np.asarray(disc(D / 2 - 5)).astype(np.float32) / 255
OUT_OK = (INSIDE < 0.5) & (yy < CCY + D * 0.42)          # a gesture (raised hand at shoulder height) may leave the circle; only pixels that differ from the base pose


def badge():
    """circle backdrop: soft shadow, thin yellow ring, white rim, pale fill"""
    big = Image.new('RGBA', (CAN, CAN), (0, 0, 0, 0))
    sh = Image.new('L', (CAN, CAN), 0)
    ImageDraw.Draw(sh).ellipse([CCX - D / 2 + 2, CCY - D / 2 + 6, CCX + D / 2 + 2, CCY + D / 2 + 6], fill=90)
    big.paste((0, 0, 0, 255), (0, 0), sh.filter(ImageFilter.GaussianBlur(6)))
    for r, col in ((D / 2, (250, 204, 21, 255)), (D / 2 - 3, (255, 255, 255, 255)), (D / 2 - 6, (238, 242, 255, 255))):
        big.paste(col, (0, 0), disc(r))
    return np.asarray(big).astype(np.float32)


BADGE = badge()
BASE_A = None


def place(im):
    """kit-space RGBA (640x640) → canvas-space float array"""
    c = Image.new('RGBA', (CAN, CAN), (0, 0, 0, 0))
    r = im.resize((KW, KW), Image.LANCZOS)
    c.paste(r, (OX, OY), r)
    return np.asarray(c).astype(np.float32)


def over(dst, src, mask=None):
    a = src[..., 3:4] / 255.0
    if mask is not None:
        a = a * mask[..., None]
    out = dst.copy()
    out[..., :3] = src[..., :3] * a + dst[..., :3] * (1 - a)
    out[..., 3:4] = np.maximum(dst[..., 3:4], a * 255)
    return out


BASE_C = place(KIT['base'])
CACHE = {}


def compose(pose, eye, mouth, mirror):
    key = (pose, eye, mouth, mirror)
    if key in CACHE:
        return CACHE[key]
    im = KIT.get(pose or 'base', KIT['base']).copy()
    if eye and eye in KIT:
        im.alpha_composite(KIT[eye])
    if mouth and mouth in KIT:
        im.alpha_composite(KIT[mouth])
    ch = place(im)
    fr = over(BADGE, ch, INSIDE)
    if pose and pose in KIT:                              # the arm of a gesture may reach out of the badge
        moved = (np.abs(ch[..., :3] - BASE_C[..., :3]).sum(2) > 60) | ((ch[..., 3] > 128) & (BASE_C[..., 3] < 30))
        m = Image.fromarray((moved & OUT_OK).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))
        fr = over(fr, ch, np.asarray(m).astype(np.float32) / 255 * OUT_OK)
    arr = np.clip(fr, 0, 255).astype(np.uint8)
    if mirror:
        arr = arr[:, ::-1].copy()
    CACHE[key] = arr
    return arr

# ---------------------------------------------------------------- mouth from the voice
def read_audio(path, sr=16000):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 's16le', '-'])
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0, sr


audio, SR = read_audio(a.voice)
hop = SR / FPS
win = int(SR * 0.05)
rms = np.zeros(N)
cent = np.zeros(N)
low = np.zeros(N)
freqs = np.fft.rfftfreq(win, 1 / SR)
hann = np.hanning(win)
for i in range(N):
    s = int(i * hop)
    seg = audio[s:s + win]
    if len(seg) < win:
        seg = np.pad(seg, (0, win - len(seg)))
    rms[i] = math.sqrt(float(np.mean(seg * seg)) + 1e-12)
    sp = np.abs(np.fft.rfft(seg * hann))
    tot = sp.sum() + 1e-9
    cent[i] = float((sp * freqs).sum() / tot)
    low[i] = float(sp[(freqs > 150) & (freqs < 900)].sum() / tot)
db = 20 * np.log10(rms + 1e-9)
speech = db[db > -60]
peak = np.percentile(speech, 95) if len(speech) else -20
rel = db - peak                      # 0 = loud speech, -40 = silence


def mouth_of(i):
    r = rel[i]
    if r < -30:
        return None                  # closed (the base mouth = X)
    if cent[i] > 3400 and r < -8:
        return 'm_B'                 # s / sh / t: teeth together
    if r < -20:
        return 'm_B'
    if low[i] > 0.62 and cent[i] < 1100:
        return 'm_F' if r < -12 else 'm_E'   # oo / oh (rounded)
    if r > -7:
        return 'm_D'                 # wide open (ah)
    if r > -14:
        return 'm_C'
    return 'm_H' if (i % 7 == 3) else 'm_B'


mouth = [mouth_of(i) for i in range(N)]
LEAD = max(1, round(0.04 * FPS))     # the mouth moves a little before the sound
mouth = mouth[LEAD:] + [None] * LEAD
# merge one-frame flickers, hold every open shape at least 2 frames
for i in range(1, N - 1):
    if mouth[i] != mouth[i - 1] and mouth[i] != mouth[i + 1]:
        mouth[i] = mouth[i - 1]
# a closed gap of one frame inside speech stays closed only if it is real silence
# C between closed and D (softer jaw)
for i in range(1, N):
    if mouth[i] == 'm_D' and mouth[i - 1] is None:
        mouth[i] = 'm_C'
for m in list(mouth):
    pass
if 'm_H' not in KIT:
    mouth = ['m_C' if m == 'm_H' else m for m in mouth]

# ---------------------------------------------------------------- cues → expressions, poses
cues = json.load(open(a.cues))
eye = [None] * N
pose = [None] * N


def span(t0, t1, arr, val):
    for i in range(max(0, int(t0 * FPS)), min(N, int(t1 * FPS))):
        arr[i] = val


light = 0
for c in cues:
    t = c['t'] / 1000
    d = (c.get('dur') or 2000) / 1000
    cid = c['id']
    if cid == 'card-intro':
        span(t, t + min(d, 2.2), eye, 'e_happy')
        if 'w_explain' in KIT and light < 2:
            span(t + 0.3, t + 2.3, pose, 'w_explain'); light += 1
    elif cid == 'card-outro':
        span(t, t + d, eye, 'e_happy')
        if 'w_thumbs' in KIT and light < 2:
            span(t + max(0, d - 2.6), t + d, pose, 'w_thumbs'); light += 1
    elif cid.endswith('-mistake'):
        span(t, t + min(d, 1.4), eye, 'e_worried')
    elif cid.endswith('-tip') and random.random() < 0.18:
        span(t + d * 0.6, t + d * 0.6 + 1.0, eye, 'e_happy')

# blinks where no other eye state is set
t = random.uniform(1.0, 2.5)
while t < DUR:
    i = int(t * FPS)
    if i + 2 < N and eye[i] is None and eye[i + 1] is None:
        eye[i] = eye[i + 1] = 'e_blink'
        if random.random() < 0.12 and i + 5 < N:   # an occasional double blink
            eye[i + 4] = 'e_blink'
    t += random.uniform(2.6, 4.8)
# with happy eyes, talking mouths become the smiling talk mouth
if 'm_S' in KIT:
    for i in range(N):
        if eye[i] == 'e_happy' and mouth[i] in ('m_C', 'm_D', 'm_E', 'm_H'):
            mouth[i] = 'm_S'

# ---------------------------------------------------------------- corner: stay off busy screen parts
AW, AH = 320, int(320 * VH / VW)
sx, sy = AW / VW, AH / VH
bx0 = int((VW - MARGIN - (CAN + D) / 2 - 24) * sx)        # the badge area of the right corner (with a margin)
lx1 = int((MARGIN + (CAN + D) / 2 + 24) * sx)
by0 = int((VH - MARGIN - D - 24) * sy)
AFPS = 5
proc = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', a.video, '-vf', f'fps={AFPS},scale={AW}:{AH}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
busyR, busyL, yelR, yelL = [], [], [], []
fsz = AW * AH * 3
while True:
    buf = proc.stdout.read(fsz)
    if len(buf) < fsz:
        break
    f = np.frombuffer(buf, np.uint8).reshape(AH, AW, 3).astype(np.int16)
    def score(reg):
        r, g, b = reg[..., 0], reg[..., 1], reg[..., 2]
        yellow = ((r > 200) & (g > 160) & (b < 110)).mean()            # highlight ring / arrow / click ring (#facc15)
        red = ((r > 200) & (g < 90) & (b < 90)).mean()                 # the red "mistake" tag of a callout
        gray = reg.mean(axis=2)
        ex = np.abs(np.diff(gray, axis=1)) > 40
        ey = np.abs(np.diff(gray, axis=0)) > 40
        # any line or text inside the box (a callout edge, a field, a caption): share of rows / columns that cross one
        struct = (ex.any(axis=1).mean() + ey.any(axis=0).mean()) / 2
        return yellow * 40 + red * 20 + struct, yellow * 40
    sr, yr = score(f[by0:, bx0:])
    sl, yl = score(f[by0:, :lx1])
    busyR.append(sr); busyL.append(sl); yelR.append(yr); yelL.append(yl)
proc.wait()
busyR, busyL, yelR, yelL = map(np.array, (busyR, busyL, yelR, yelL))
M = len(busyR)
LOOK = int(1.0 * AFPS)          # look ahead: leave before the highlight arrives
HOLD = int(3.0 * AFPS)          # stay at least 3 s in a corner (no ping-pong) unless the highlight itself comes
THR = 0.2
B = {'right': busyR, 'left': busyL}
Y = {'right': yelR, 'left': yelL}
cur = a.corner
side_at = []
last = -HOLD
# title / chapter / end cards: the character stays in the right corner over the ticket edge (it greets and closes there)
card_at = np.zeros(M, bool)
for c in cues:
    if c['id'].startswith('card-'):
        card_at[int(c['t'] / 1000 * AFPS):int((c['t'] + (c.get('dur') or 2000) + 600) / 1000 * AFPS)] = True
for j in range(M):
    w = slice(j, min(M, j + LOOK + 1))
    if card_at[j]:
        if cur != 'right':
            cur = 'right'; last = j
        side_at.append(cur); continue
    free = {c: B[c][w].max() <= THR for c in ('right', 'left')}
    if cur != 'hidden' and free[cur]:
        pass
    elif cur == 'hidden':
        if j - last >= AFPS and (free['right'] or free['left']):        # back as soon as a corner stays clear
            cur = 'right' if free['right'] else 'left'; last = j
    else:
        urgent = Y[cur][w].max() > 0.3                                    # the field being explained is coming here
        if j - last >= HOLD or urgent:
            other = 'left' if cur == 'right' else 'right'
            cur = other if free[other] else 'hidden'                     # never sit on top of it: step out instead
            last = j
    side_at.append(cur)
corner = [side_at[min(M - 1, int(i / FPS * AFPS))] if M else a.corner for i in range(N)]

# ---------------------------------------------------------------- render
FADE = max(2, round(0.2 * FPS))
alpha = np.array([0.0 if c == 'hidden' else 1.0 for c in corner])
switches = [i for i in range(1, N) if corner[i] != corner[i - 1]]
for s in switches:
    for k in range(FADE):
        if 0 <= s - 1 - k < N and corner[s - 1 - k] != 'hidden':
            alpha[s - 1 - k] = min(alpha[s - 1 - k], k / FADE)
        if s + k < N and corner[s + k] != 'hidden':
            alpha[s + k] = min(alpha[s + k], k / FADE)
for k in range(FADE):                 # fade in at the start, out at the end
    alpha[k] = min(alpha[k], k / FADE)
    alpha[N - 1 - k] = min(alpha[N - 1 - k], k / FADE)

out_mov = a.out + '.mov'
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{CAN}x{CAN}', '-r', f'{FPS}', '-i', '-',
                        '-c:v', 'qtrle', out_mov], stdin=subprocess.PIPE)
for i in range(N):
    fr = compose(pose[i], eye[i], mouth[i], corner[i] == 'left')
    if alpha[i] <= 0:
        fr = np.zeros_like(fr)
    elif alpha[i] < 1:
        fr = fr.copy()
        fr[..., 3] = (fr[..., 3] * alpha[i]).astype(np.uint8)
    enc.stdin.write(fr.tobytes())
enc.stdin.close()
enc.wait()

# x position: right by default, left inside these spans (seconds)
spans, start = [], None
for i in range(N):
    if corner[i] == 'left' and start is None:
        start = i
    if corner[i] != 'left' and start is not None:
        spans.append((start / FPS, i / FPS)); start = None
if start is not None:
    spans.append((start / FPS, N / FPS))
xR, xL = VW - MARGIN - CAN, MARGIN
hidden_s = sum(1 for c in corner if c == 'hidden') / FPS
json.dump({'hiddenSeconds': round(hidden_s, 1), 'box': BOX, 'xRight': xR, 'xLeft': xL, 'y': VH - MARGIN - CAN, 'leftSpans': spans, 'frames': N, 'fps': FPS,
           'mouthOpenShare': round(sum(1 for m in mouth if m) / max(1, N), 3), 'switches': len(switches)},
          open(a.out + '.json', 'w'), indent=1)
print(f'avatar track: {N} frames, {len(switches)} corner moves, box {BOX}px -> {out_mov}')
