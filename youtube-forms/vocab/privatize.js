#!/usr/bin/env node
// Set old vocab-comic videos to PRIVATE after their replacement is up (owner 2026-12-10/11: the 28 old videos are replaced by
// the v2 versions and the old ones go private). Used by vocab/publish-daily.js through the vocab-comic workflow (input privatize).
//   node vocab/privatize.js "mdko:VIDEOID,mdja:VIDEOID" --config upload/config.ci.json
// Guards: only the vocab channels (mdko, mdja, mdzh, testhub); the video's snippet.channelId must equal channelIds[channel];
// nothing else changes (status fields are kept; a scheduled publishAt is dropped). Prints "✔ private <id>" or "= already private <id>".
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const CHANNELS = ['mdko', 'mdja', 'mdzh', 'testhub'];
const parse = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [ch, id] = x.split(':'); return { ch, id }; });
function validate(items) {
  const errs = [];
  if (!items.length) errs.push('nothing to do');
  for (const it of items) {
    if (!CHANNELS.includes(it.ch)) errs.push(`${it.ch}:${it.id}: channel must be one of ${CHANNELS.join(', ')}`);
    if (!/^[A-Za-z0-9_-]{11}$/.test(it.id || '')) errs.push(`${it.ch}:${it.id}: not an 11-character video id`);
  }
  return errs;
}
function statusFor(st) {
  const s = { privacyStatus: 'private', embeddable: st.embeddable, license: st.license, publicStatsViewable: st.publicStatsViewable,
    selfDeclaredMadeForKids: st.selfDeclaredMadeForKids ?? st.madeForKids ?? false, containsSyntheticMedia: st.containsSyntheticMedia };
  for (const k of Object.keys(s)) if (s[k] === undefined) delete s[k];
  return s;
}
module.exports = { parse, validate, statusFor };
if (require.main === module) (async () => {
  const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, '..', 'upload', 'config.ci.json'), 'utf8'));
  const items = parse(argv.find((a) => !a.startsWith('--') && a !== opt('config')));
  const errs = validate(items); if (errs.length) { console.error(errs.join('\n')); process.exit(2); }
  const { google } = require('googleapis'); const { authorize } = require('../upload/auth');
  let failed = 0;
  for (const it of items) {
    try {
      const yt = google.youtube({ version: 'v3', auth: await authorize(it.ch) });
      const v = (await yt.videos.list({ part: ['snippet', 'status'], id: [it.id] })).data.items?.[0];
      if (!v) throw new Error('not found (deleted?)');
      if (v.snippet.channelId !== cfg.channelIds?.[it.ch]) throw new Error(`not on channel ${it.ch}`);
      if (v.status.privacyStatus === 'private' && !v.status.publishAt) { console.log(`= already private ${it.id}`); continue; }
      await yt.videos.update({ part: ['status'], requestBody: { id: it.id, status: statusFor(v.status) } });
      console.log(`✔ private ${it.id} (${it.ch}) «${v.snippet.title.slice(0, 60)}»`);
    } catch (e) { failed++; console.log(`✖ ${it.ch}:${it.id} ${String(e.message || e).split('\n')[0]}`); }
  }
  if (failed) process.exitCode = 1;
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
