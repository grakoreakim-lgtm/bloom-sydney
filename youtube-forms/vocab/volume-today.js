#!/usr/bin/env node
// Once a day (workflow vocab-volume-daily): for each volume in vocab/volumes.json with shortsFrom, upload today's ONE Short
// (unit = first unit + days since shortsFrom, Malaysia date), public, pointing to the volume. Nothing to do → exits 0.
//   node vocab/volume-today.js [--date 2026-12-19] [--dry] --config upload/config.ci.json
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const today = opt('date') || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);   // MYT
const { volumes } = JSON.parse(fs.readFileSync(path.join(__dirname, 'volumes.json'), 'utf8'));
let todo = 0;
for (const v of volumes) {
  if (!v.shortsFrom || !v.main) continue;
  const [a, b] = v.units.split('-').map(Number), d = Math.round((Date.parse(today) - Date.parse(v.shortsFrom)) / 864e5), n = a + d;
  if (d < 0 || n > b) { console.log(`- ${v.series} vol ${v.vol}: no Short today (${today}, day ${d})`); continue; }
  todo++;
  const args = [path.join(__dirname, '..', 'upload', 'vocab-volume.js'), v.series, `${n}-${n}`, '--vol', String(v.vol), '--lang', v.lang || 'ko', '--shorts', '--main', v.main, '--upload', '--public', '--config', opt('config') || path.join(__dirname, '..', 'upload', 'config.ci.json')];
  console.log(`▶ ${v.series} vol ${v.vol}: unit ${n} Short (${today})`);
  if (!argv.includes('--dry')) execFileSync(process.execPath, args, { stdio: 'inherit' });
}
if (!todo) console.log('nothing to do today');
