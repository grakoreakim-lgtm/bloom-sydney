#!/usr/bin/env python3
"""Build the guide-character kit for the tutorials with Gemini images (owner 2026-12-12, OWNER-RULES §40).
Same method as the explainer teachers (follow-done-ops explainer/FORMAT.md §4): one front-facing base image, every other
layer is an EDIT of that same base so the layers line up; then the eye / mouth parts are cut out as patches.

  GEMINI_API_KEY=... python3 kit.py concept OUTDIR [n]        # n candidate base images (base_1.png ...)
  GEMINI_API_KEY=... python3 kit.py layers BASE.png OUTDIR    # raw edits → OUTDIR/raw, patches → OUTDIR (kit)
"""
import base64, json, os, sys, time, urllib.request, urllib.error
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

MODELS = ['gemini-3-pro-image-preview', 'gemini-2.5-flash-image']
KEY = os.environ.get('GEMINI_API_KEY')

CHARACTER = (
    "a friendly cartoon sea otter travel guide: soft warm-brown fur, cream face and belly, small round dark eyes with a "
    "white shine, small black nose, a small navy-blue guide cap with a yellow (#facc15) paper-plane badge, a yellow "
    "neckerchief. Kind, calm, trustworthy, a little playful; for viewers of every country and age")
STYLE = ("Bold clean dark outlines, flat colours, soft simple shading, like a modern YouTube explainer mascot. "
         "Plain flat background colour #eef2ff, nothing else. No text, no labels, no letters.")
BASE = ("Draw {c}. Draw it ONCE, alone, head and upper body, perfectly front-facing and centred, head upright, calm "
        "friendly neutral expression, eyes open looking straight at the viewer, normal eyebrows, mouth CLOSED in a small "
        "relaxed smile, both arms (paws) resting down at the sides close to the body, not touching the face. The head "
        "fills the upper 55% of the square; the body is cut off at the bottom edge. ") + STYLE
KEEP = ("Edit this exact image. Keep EVERYTHING else pixel-identical: same character, same head position and size, same "
        "pose, same colours, same outlines, same background. Change ONLY this: ")
MOUTH = {
    'm_B': "the lips are slightly parted with the teeth together, as if saying 's' or 'ee'.",
    'm_C': "the mouth is open a medium amount as if saying 'eh', upper teeth and a little tongue visible.",
    'm_D': "the mouth is open WIDE as if saying 'ah', teeth and tongue visible.",
    'm_E': "the mouth is open in a ROUNDED 'oh' shape.",
    'm_F': "the lips are pursed small and pushed forward with a tiny opening, as if saying 'oo'.",
    'm_H': "the mouth is open a medium amount with the tongue tip raised behind the upper teeth, as if saying 'l'.",
    'm_S': "the mouth is open in a BIG happy smile while talking, teeth and tongue visible.",
}
EYES = {
    'e_happy': 'ONLY the eyes and eyebrows: eyes happily squinted into upward curves (smiling eyes), eyebrows raised.',
    'e_worried': 'ONLY the eyes and eyebrows: eyebrows tilted up in the middle, slightly concerned eyes (gentle, not scared).',
    'e_blink': 'ONLY the eyes: both eyes gently closed as curved lines in a blink, eyebrows relaxed.',
}
POSES = {
    'w_explain': "ONLY the arm on the viewer's left: raise it out to the side at shoulder height with an open paw, gesturing while explaining.",
    'w_thumbs': "ONLY the arm on the viewer's right: raise it beside the body giving a big thumbs-up.",
}


def generate(parts):
    body = {'contents': [{'parts': parts}], 'generationConfig': {'responseModalities': ['TEXT', 'IMAGE'], 'imageConfig': {'aspectRatio': '1:1', 'imageSize': '1K'}}}
    last = ''
    for model in MODELS:
        for attempt in range(5):
            req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
                                         data=json.dumps(body).encode(), headers={'content-type': 'application/json', 'x-goog-api-key': KEY})
            try:
                j = json.load(urllib.request.urlopen(req, timeout=240))
            except urllib.error.HTTPError as e:
                last = f'{model} {e.code}: {e.read()[:200]!r}'
                if e.code == 429 or e.code >= 500:
                    time.sleep(15 * (attempt + 1)); continue
                break
            except Exception as e:
                last = f'{model}: {e}'; continue
            for p in j.get('candidates', [{}])[0].get('content', {}).get('parts', []):
                d = p.get('inlineData') or p.get('inline_data')
                if d:
                    return base64.b64decode(d['data']), model
            last = f'{model}: no image'
    raise RuntimeError(last)


def img_part(path):
    return {'inline_data': {'mime_type': 'image/png', 'data': base64.b64encode(open(path, 'rb').read()).decode()}}


def gen(parts, out):
    if os.path.exists(out):
        return
    data, model = generate(parts)
    raw = out + '.tmp'
    open(raw, 'wb').write(data)
    Image.open(raw).convert('RGB').save(out)
    os.remove(raw)
    print('✔', os.path.basename(out), model, flush=True)

# ---------------------------------------------------------------- patches (port of explainer/src/kit-parts.py)
def load(p):
    return np.asarray(Image.open(p).convert('RGB').resize((1024, 1024))).astype(int)


def key_out(a, out, size=640):
    bg = np.median(np.concatenate([a[:8].reshape(-1, 3), a[:, :8].reshape(-1, 3), a[:, -8:].reshape(-1, 3)]), axis=0)
    near = (np.abs(a - bg).sum(2) < 38)
    m = Image.fromarray((near * 255).astype('uint8'))
    for x in range(0, 1024, 16):
        for (px, py) in [(x, 0), (x, 1023), (0, x), (1023, x)]:
            if m.getpixel((px, py)) == 255:
                ImageDraw.floodfill(m, (px, py), 128, thresh=0)
    bgm = np.asarray(m) == 128
    alpha = Image.fromarray(((~bgm) * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    Image.fromarray(np.dstack([a.astype('uint8'), np.asarray(alpha)])).resize((size, size), Image.LANCZOS).save(out)


def bbox(mask):
    ys, xs = np.nonzero(mask)
    return (xs.min(), ys.min(), xs.max(), ys.max()) if len(xs) else None


def parts(raw, out):
    base = load(f'{raw}/base.png')
    names = [f[:-4] for f in sorted(os.listdir(raw)) if f[:2] in ('m_', 'e_', 'w_') and f.endswith('.png')]
    diffs = {n: (np.abs(load(f'{raw}/{n}.png') - base).sum(2) > 45) for n in names}

    def roi(prefix, pad):
        bs = [bbox(np.asarray(Image.fromarray((v * 255).astype('uint8')).filter(ImageFilter.MinFilter(5))) > 0) for n, v in diffs.items() if n.startswith(prefix)]
        bs = np.array([b for b in bs if b])
        x0, y0, x1, y1 = np.median(bs, axis=0).astype(int)
        return max(0, x0 - pad), max(0, y0 - pad), min(1023, x1 + pad), min(1023, y1 + pad)
    mR, eR = roi('m_', 30), roi('e_', 30)
    eR = (eR[0], eR[1], eR[2], min(eR[3], mR[1] - 4))      # eyes never reach into the mouth box
    print('mouth box', mR, 'eye box', eR)
    for n, v in diffs.items():
        if n.startswith('w_'):
            key_out(load(f'{raw}/{n}.png'), f'{out}/{n}.png'); continue
        x0, y0, x1, y1 = mR if n.startswith('m_') else eR
        win = np.zeros_like(v); win[y0:y1, x0:x1] = True
        mask = Image.fromarray(((v & win) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(3))
        al = np.asarray(mask).astype(float) * np.asarray(Image.fromarray((win * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(6))).astype(float) / 255
        Image.fromarray(np.dstack([load(f'{raw}/{n}.png').astype('uint8'), al.astype('uint8')])).resize((640, 640), Image.LANCZOS).save(f'{out}/{n}.png')
    key_out(base, f'{out}/base.png')
    # review sheet over a dark background
    combos = [('base', None, None), ('base', None, 'm_D'), ('base', None, 'm_E'), ('base', 'e_blink', None),
              ('base', 'e_worried', 'm_C'), ('w_explain', 'e_happy', 'm_S'), ('w_thumbs', 'e_happy', None)]
    W = Image.new('RGB', (300 * len(combos), 300))
    for i, (p, e, m) in enumerate(combos):
        b = Image.open(f'{out}/{p}.png').convert('RGBA')
        for n in (e, m):
            if n and os.path.exists(f'{out}/{n}.png'):
                b.alpha_composite(Image.open(f'{out}/{n}.png'))
        bg = Image.new('RGBA', b.size, (60, 60, 60, 255)); bg.alpha_composite(b)
        W.paste(bg.convert('RGB').resize((300, 300)), (300 * i, 0))
    W.save(f'{out}/review.jpg', quality=85)


if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'parts':
        parts(sys.argv[2], sys.argv[3]); sys.exit()
    if not KEY:
        sys.exit('GEMINI_API_KEY is not set')
    if mode == 'concept':
        out = sys.argv[2]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 3
        os.makedirs(out, exist_ok=True)
        for i in range(1, n + 1):
            gen([{'text': BASE.format(c=CHARACTER)}], f'{out}/base_{i}.png')
    elif mode == 'layers':
        src, out = sys.argv[2], sys.argv[3]
        raw = f'{out}/raw'; os.makedirs(raw, exist_ok=True)
        if not os.path.exists(f'{raw}/base.png'):
            Image.open(src).convert('RGB').save(f'{raw}/base.png')
        for name, instr in {**MOUTH, **EYES, **POSES}.items():
            if name.startswith('m_'):
                instr = 'ONLY the mouth: ' + instr + ' The eyes and eyebrows stay exactly as they are.'
            try:
                gen([img_part(f'{raw}/base.png'), {'text': KEEP + instr + ' No text.'}], f'{raw}/{name}.png')
            except Exception as e:
                print('✖', name, e, flush=True)
        parts(raw, out)
