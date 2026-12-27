#!/usr/bin/env node
// Travel-language series (Japanese, Thai, Chinese, Malay) on the KO channel: tonight's long videos and Shorts.
// Decides with travel-plan.js, builds each one with phrases.js in its own process — one failing language never stops the others.
//   node upload/travel-day.js --date YYYY-MM-DD --budget N --upload [--config upload/config.ci.json]     (no --upload = print the plan)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const TP = require('./travel-plan');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const ROOT = path.join(__dirname, '..');
const CONFIG = opt('config') || path.join(__dirname, 'config.ci.json');
const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8')), T = cfg.travel;
const DATE = opt('date'), UP = argv.includes('--upload');
let budget = opt('budget') != null ? Number(opt('budget')) : 99;
if (!T) { console.log('TRAVEL off (no config.travel)'); process.exit(0); }
if (!/^\d{4}-\d\d-\d\d$/.test(DATE || '')) { console.error('--date YYYY-MM-DD is needed'); process.exit(1); }
const read = (f) => { const p = path.join(ROOT, 'plan', f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}; };
const episodes = Object.fromEntries([...TP.travelIds(cfg)].map((id) => [id, path.join(ROOT, 'phrases', `${id}.json`)]).filter(([, f]) => fs.existsSync(f)).map(([id, f]) => [id, JSON.parse(fs.readFileSync(f, 'utf8'))]));

// ok = at least one video went up; quota = YouTube refused for today, so nothing else is tried
function run(args) {
  const r = spawnSync('node', [path.join(__dirname, 'phrases.js'), ...args, '--upload', '--date', DATE, '--config', CONFIG], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = `${r.stdout || ''}${r.stderr || ''}`; process.stdout.write(out);
  return { ok: /^✔ (main|short) /m.test(out), qa: /QA FAIL/.test(out), quota: /quotaExceeded|uploadLimitExceeded|exceeded your .*quota|exceeded the number of videos/i.test(out) };
}
let quota = false, failed = 0;
const at = (key, kind, id) => TP.publishIso(DATE, T.langs[key][kind], `${DATE}|${kind}|${id}`);

for (const d of TP.duePlan(T, read('produced.json'), DATE)) {
  if (!UP) { console.log(`PLAN ${DATE} ${d.key} main ${d.queue[0]} at ${at(d.key, 'mainAt', d.queue[0])}`); continue; }
  if (quota || budget < 1) { console.log(`TRAVEL ${d.key}: main skipped (${quota ? 'YouTube limit' : 'no upload budget'})`); continue; }
  for (const id of d.queue.slice(0, 2)) {   // an episode that fails its checks must not block the language: try the next one once
    console.log(`▶ travel ${d.key} main ${id}`);
    const r = run([path.join(ROOT, 'phrases', `${id}.json`), '--sched', '--no-shorts', '--at', at(d.key, 'mainAt', id)]);
    if (r.ok) { budget--; break; }
    failed++; quota = quota || r.quota; if (!r.qa) break;
  }
}
for (const s of TP.shortPlan(T, read('produced.json'), read('shorts.json'), episodes, DATE)) {
  if (!UP) { console.log(`PLAN ${DATE} ${s.key} short ${s.id} #${s.idx + 1} at ${at(s.key, 'shortAt', s.id)}`); continue; }
  if (quota || budget < 1) { console.log(`TRAVEL ${s.key}: Short skipped (${quota ? 'YouTube limit' : 'no upload budget'})`); continue; }
  console.log(`▶ travel ${s.key} short ${s.id} #${s.idx + 1}`);
  const r = run([path.join(ROOT, 'phrases', `${s.id}.json`), '--only-short', String(s.idx), '--at', at(s.key, 'shortAt', s.id)]);
  if (r.ok) budget--; else { failed++; quota = quota || r.quota; }
}
const produced = read('produced.json');
for (const [key, L] of Object.entries(T.langs)) { const n = TP.left(L, produced).length; console.log(`${n <= (T.lowStock || 5) ? 'TRAVEL_LOW' : 'TRAVEL stock'} ${key}: ${n} long videos left (${n * (T.everyDays || 3)} days)`); }
if (failed) console.log(`TRAVEL_FAILED ${failed}`);
