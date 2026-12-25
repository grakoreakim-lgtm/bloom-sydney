#!/usr/bin/env node
// Copy one finished vocab-comic unit from the Mac pipeline output into vocab/units/<SERIES>/U<nn> (run on the Mac).
//   node vocab/import-unit.js ~/code/mec/vocab-comics/output/JR/U02
// Gate (producer contract, 2026-12-05): use a unit only if READY.json exists, NOT_READY.md does not, and every path in
// READY.json "files" exists with exactly that size in bytes. Otherwise the unit is still syncing or being redone: stop.
// Copies the unit JSON, audio (Pnn / Pnn_a / Pnn_b / W_*; *_slow left out — the renderer does not use them; audio/ko/Pnn = Round 1
// Korean sentence clips from ./vc kovoice, owner 2026-12-10) and panels as
// JPEG q85 (macOS sips). The <ID>.ja/.zh/.en.json text files are written separately (same format as JR/U01).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const src = path.resolve(process.argv[2] || '');
const die = (m) => { console.error('✖ ' + m); process.exit(1); };
if (!fs.existsSync(path.join(src, 'READY.json'))) die(`no READY.json in ${src} — not finished, do not use`);
if (fs.existsSync(path.join(src, 'NOT_READY.md'))) die(`NOT_READY.md in ${src} — failed sheets, do not use`);
const ready = JSON.parse(fs.readFileSync(path.join(src, 'READY.json'), 'utf8'));
const bad = Object.entries(ready.files || {}).filter(([p, n]) => !fs.existsSync(path.join(src, p)) || fs.statSync(path.join(src, p)).size !== n);
if (!Object.keys(ready.files || {}).length) die('READY.json has no files list');
if (bad.length) die(`${bad.length} file(s) missing or a different size (still syncing?): ${bad.slice(0, 5).map(([p]) => p).join(', ')}`);
const m = /^([A-Z]{2})_U(\d+)$/.exec(ready.unit || ''); if (!m) die(`unexpected unit name ${ready.unit}`);
const dst = path.join(__dirname, 'units', m[1], 'U' + m[2]);
fs.mkdirSync(path.join(dst, 'panels'), { recursive: true }); fs.mkdirSync(path.join(dst, 'audio'), { recursive: true });
let n = 0;
for (const p of Object.keys(ready.files)) {
  const from = path.join(src, p);
  if (p === `${ready.unit}.json` || p === `${ready.unit}.hook.json`) fs.copyFileSync(from, path.join(dst, p));   // hook.json: owner 2026-12-12 §38 contrast question
  else if (/^audio\/(?:[a-z]{2}\/)?[^/]+\.mp3$/.test(p) && !/_slow\.mp3$/.test(p)) { fs.mkdirSync(path.dirname(path.join(dst, p)), { recursive: true }); fs.copyFileSync(from, path.join(dst, p)); }
  else if (/^panels\/[^/]+\.png$/.test(p)) execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', from, '--out', path.join(dst, p.replace(/\.png$/, '.jpg'))], { stdio: 'ignore' });
  else continue;
  n++;
}
// exam sentences for --flow short (text only; the voice clips are made in the imported folder by vocab/exam_audio.py). Not in READY.json.
{ const x = `${ready.unit}.exam.json`; if (fs.existsSync(path.join(src, x))) fs.copyFileSync(path.join(src, x), path.join(dst, x)); }
// next unit of the same series (owner 2026-12-09): its title goes on the end card as a teaser, if that unit is already written
{ const nn = String(Number(m[2]) + 1).padStart(2, '0'), nf = path.join(src, '..', `U${nn}`, `${m[1]}_U${nn}.json`);
  try { const N = JSON.parse(fs.readFileSync(nf, 'utf8'));
    if (N.title_ko && N.title_en) fs.writeFileSync(path.join(dst, `${ready.unit}.next.json`), JSON.stringify({ unit: `${m[1]}_U${nn}`, title_ko: N.title_ko, title_en: N.title_en }, null, 1) + '\n'); } catch { /* not written yet: no teaser */ } }
console.log(`✔ ${ready.unit}: ${Object.keys(ready.files).length} files matched READY.json, ${n} copied → ${path.relative(process.cwd(), dst)}`);
const missing = ['ja', 'zh', 'en'].filter((l) => !fs.existsSync(path.join(dst, `${ready.unit}.${l}.json`)));
if (missing.length) console.log(`  next: write ${missing.map((l) => `${ready.unit}.${l}.json`).join(', ')} (format: units/JR/U01)`);
