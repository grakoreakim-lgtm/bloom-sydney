#!/usr/bin/env python3
"""English voice clips for the exam sentences of one unit (vocab-comic.js --flow short).
  <vocab-comics>/.venv/bin/python vocab/exam_audio.py <unit folder> [--force] [--dry]
Reads <ID>.json + <ID>.exam.json in the folder, writes audio/exam/E1.mp3 … and audio/exam/lines.json (what each clip says,
so --check can tell a clip that no longer matches its sentence). Clips already made for the same text are kept: no new call.
Voices, model and loudness come from the vocab-comics pipeline (scripts/make_audio.py, tts_config.json), the same as the unit's
English lines; the unit's characters take turns. The pipeline folder is $VOCAB_COMICS, default ~/code/mec/vocab-comics.
The exam texts are checked first, so a bad file costs nothing."""
import json, os, re, sys, time

args = [a for a in sys.argv[1:] if not a.startswith('--')]
force, dry = '--force' in sys.argv, '--dry' in sys.argv
if len(args) != 1:
    sys.exit(__doc__)
unit = os.path.abspath(args[0])
ids = [f[:-5] for f in os.listdir(unit) if re.fullmatch(r'[A-Z]{2}_U\d+\.json', f)]
if len(ids) != 1:
    sys.exit(f'no single <CODE>_U<nn>.json in {unit}')
ID = ids[0]
U = json.load(open(os.path.join(unit, f'{ID}.json'), encoding='utf-8'))
X = json.load(open(os.path.join(unit, f'{ID}.exam.json'), encoding='utf-8'))
words, bad = {w['word'] for w in U['words']}, []
if X.get('unit') != ID:
    bad.append(f'"unit" is {X.get("unit")}, expected {ID}')
if len(X['lines']) != 4:
    bad.append(f'{len(X["lines"])} lines, expected 4')
for i, l in enumerate(X['lines'], 1):
    if l['word'] not in words:
        bad.append(f'E{i}: "{l["word"]}" is not a word of the unit')
    if not 8 <= len(l['en'].split()) <= 16:
        bad.append(f'E{i}: {len(l["en"].split())} words (8-16)')
if bad:
    sys.exit('exam file not usable:\n' + '\n'.join('  ✖ ' + b for b in bad))

sys.path.insert(0, os.path.join(os.environ.get('VOCAB_COMICS') or os.path.expanduser('~/code/mec/vocab-comics'), 'scripts'))
sys.dont_write_bytecode = True
import make_audio as M

cast = [c['id'] for c in U['characters'] if (M.CFG['voices'].get(c['id']) or M.CFG['extras'].get(c['id']) or {}).get('voice')]
if not cast:
    sys.exit('no character of this unit has an English voice in tts_config.json')


def synth(text, voice, tries=4):   # a dropped connection must not stop a batch of units; any other error does
    from google.api_core.exceptions import DeadlineExceeded, ServiceUnavailable
    for n in range(1, tries + 1):
        try:
            return M.synth(text, voice)
        except (DeadlineExceeded, ServiceUnavailable) as e:
            if n == tries:
                raise
            print(f'  no connection, try {n + 1}/{tries}: {str(e)[:80]}'); time.sleep(5 * n)


out = os.path.join(unit, 'audio', 'exam')
os.makedirs(out, exist_ok=True)
log = os.path.join(out, 'lines.json')
done = json.load(open(log, encoding='utf-8')) if os.path.exists(log) else {}
made = 0
for i, l in enumerate(X['lines'], 1):
    k, v = f'E{i}', M.voice_for(cast[(i - 1) % len(cast)])
    f, want = os.path.join(out, f'{k}.mp3'), {'text': l['en'], 'voice': v['voice']}
    if not force and os.path.exists(f) and {x: done.get(k, {}).get(x) for x in want} == want:
        print(f'{k}: kept'); continue
    if dry:
        print(f'{k}: would make ({v["voice"]}) {l["en"]}'); continue
    sec = M.finish(synth(l['en'], v), f)
    done[k] = {**want, 'sec': sec}
    M.save_json(log, done)   # after every clip: an interrupted run does not pay twice
    made += 1
    print(f'{k}: {sec} s ({v["voice"]})')
print(f'{ID}: {made} clip(s) made, {M.chars_used} characters sent (retries included)')
