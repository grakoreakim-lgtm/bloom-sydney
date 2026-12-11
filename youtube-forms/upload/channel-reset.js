#!/usr/bin/env node
// Owner 2026-12-11 ("기존의 영상들은 양쪽 모두 지워 … 다시 시작하자", chose 1A): before the new explainer format starts, set the
// old videos of the Wren and Mockday channels to PRIVATE (reversible; nothing is deleted). Mockday (testhub) keeps the vocab-comic
// English editions: pass their ids with --keep.
//   node upload/channel-reset.js --channel wren|testhub [--keep id,id,…] [--apply] --config upload/config.ci.json
// Without --apply it only counts (dry run). Logs ids only (this repo is public), never titles.
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const flag = (k) => argv.includes(`--${k}`);
const ALLOWED = ['wren', 'testhub'];
(async () => {
  const ch = opt('channel');
  if (!ALLOWED.includes(ch)) throw new Error(`--channel must be one of ${ALLOWED.join(', ')}`);
  const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, 'config.ci.json'), 'utf8'));
  const keep = new Set(String(opt('keep') || '').split(',').map((s) => s.trim()).filter((s) => /^[A-Za-z0-9_-]{11}$/.test(s)));
  const { google } = require('googleapis'); const { authorize } = require('./auth');
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) });
  const me = (await yt.channels.list({ part: ['id', 'contentDetails'], mine: true })).data.items?.[0];
  if (!me || me.id !== cfg.channelIds?.[ch]) throw new Error(`token is not for channel ${ch}`);
  const ids = []; let pageToken;
  do {
    const r = await yt.playlistItems.list({ part: ['contentDetails'], playlistId: me.contentDetails.relatedPlaylists.uploads, maxResults: 50, pageToken });
    for (const it of r.data.items || []) ids.push(it.contentDetails.videoId);
    pageToken = r.data.nextPageToken;
  } while (pageToken);
  const { statusFor } = require('../vocab/privatize');
  let todo = 0, done = 0, kept = 0, already = 0, failed = 0;
  for (let i = 0; i < ids.length; i += 50) {
    const vs = (await yt.videos.list({ part: ['status'], id: ids.slice(i, i + 50) })).data.items || [];
    for (const v of vs) {
      if (keep.has(v.id)) { kept++; console.log(`= keep ${v.id}`); continue; }
      if (v.status.privacyStatus === 'private' && !v.status.publishAt) { already++; continue; }
      todo++;
      if (!flag('apply')) { console.log(`· would privatize ${v.id} (${v.status.privacyStatus})`); continue; }
      try { await yt.videos.update({ part: ['status'], requestBody: { id: v.id, status: statusFor(v.status) } }); done++; console.log(`✔ private ${v.id}`); }
      catch (e) { failed++; console.log(`✖ ${v.id} ${String(e.message || e).split('\n')[0]}`); }
    }
  }
  console.log(`\n${ch}: ${ids.length} uploads · keep ${kept} · already private ${already} · ${flag('apply') ? `privatized ${done}, failed ${failed}` : `would privatize ${todo} (dry run)`}`);
  if (failed) process.exitCode = 1;
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
