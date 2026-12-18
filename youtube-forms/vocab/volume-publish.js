#!/usr/bin/env node
// Vocab "권" videos after the owner's OK (OWNER-RULES §29/§45-5, owner 2026-12-18 "1~4번을 진행"): make a volume video public
// and put it in its situation playlist ("잠들기 전 영단어", "등굣길 영단어", "출퇴근길 영단어"; created public when missing).
//   node vocab/volume-publish.js "mdko:VIDEOID=잠들기 전 영단어,mdko:VIDEOID2=등굣길 영단어" --config upload/config.ci.json
// Guards: vocab channels only; the video must be on that channel; status fields are kept as they are — above all the
// made-for-kids flag (JR volumes are made for kids; upload/set-public.js would clear it, so it is not used here).
const fs = require('fs'), path = require('path');
const { validate, statusFor } = require('./privatize');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const parse = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [a, playlist = ''] = x.split('='); const [ch, id] = a.split(':'); return { ch, id, playlist: playlist.trim() }; });

async function ensurePlaylist(yt, title, lang) {
  let pageToken;
  do { const r = await yt.playlists.list({ part: ['snippet'], mine: true, maxResults: 50, pageToken });
    const hit = r.data.items.find((p) => p.snippet.title === title); if (hit) return hit.id; pageToken = r.data.nextPageToken; } while (pageToken);
  const r = await yt.playlists.insert({ part: ['snippet', 'status'], requestBody: { snippet: { title, description: `${title} — 이야기로 외우는 만화 영단어 긴 영상 모음`, defaultLanguage: lang }, status: { privacyStatus: 'public' } } });
  console.log(`  + playlist "${title}" ${r.data.id}`); return r.data.id;
}
async function inPlaylist(yt, playlistId, videoId) {
  let pageToken;
  do { const r = await yt.playlistItems.list({ part: ['snippet'], playlistId, maxResults: 50, pageToken });
    if (r.data.items.some((it) => it.snippet.resourceId.videoId === videoId)) return true; pageToken = r.data.nextPageToken; } while (pageToken);
  return false;
}
async function publishOne(yt, cfg, it) {
  const v = (await yt.videos.list({ part: ['snippet', 'status'], id: [it.id] })).data.items?.[0];
  if (!v) throw new Error('not found');
  if (v.snippet.channelId !== cfg.channelIds?.[it.ch]) throw new Error(`not on channel ${it.ch}`);
  if (v.status.privacyStatus === 'public') console.log(`= already public ${it.id}`);
  else { const status = { ...statusFor(v.status), privacyStatus: 'public' }; delete status.publishAt;
    await yt.videos.update({ part: ['status'], requestBody: { id: it.id, status } });
    console.log(`✔ public ${it.id} (${it.ch}, made for kids: ${Boolean(status.selfDeclaredMadeForKids)}) «${v.snippet.title.slice(0, 70)}»`); }
  if (it.playlist) { const pl = await ensurePlaylist(yt, it.playlist, v.snippet.defaultLanguage || 'ko');
    if (await inPlaylist(yt, pl, it.id)) console.log(`= already in "${it.playlist}"`);
    else { await yt.playlistItems.insert({ part: ['snippet'], requestBody: { snippet: { playlistId: pl, resourceId: { kind: 'youtube#video', videoId: it.id } } } }); console.log(`✔ added to "${it.playlist}" https://www.youtube.com/playlist?list=${pl}`); } }
}
module.exports = { publishOne, parse };
if (require.main === module) (async () => {
  const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, '..', 'upload', 'config.ci.json'), 'utf8'));
  const items = parse(argv.find((a) => !a.startsWith('--') && a !== opt('config')));
  const errs = validate(items); if (errs.length) { console.error(errs.join('\n')); process.exit(2); }
  const { google } = require('googleapis'); const { authorize } = require('../upload/auth');
  let failed = 0;
  for (const it of items) { try { await publishOne(google.youtube({ version: 'v3', auth: await authorize(it.ch) }), cfg, it); }
    catch (e) { failed++; console.log(`✖ ${it.ch}:${it.id} ${String(e.message || e).split('\n')[0]}`); } }
  if (failed) process.exitCode = 1;
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
