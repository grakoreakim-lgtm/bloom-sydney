#!/usr/bin/env node
// One-off helper for the Wren / Mockday how-to videos (owner request 2026-12-06). Reads a manifest + the video files that the
// workflow downloaded from a temporary GitHub release, uploads them PUBLIC (max 3 per channel per run), then posts the
// channel's own first comment. Reuses upload.js (channel guard + duplicate-title guard).
//   node upload/promo-upload.js <manifest.json> <assetsDir> [--dry]
// manifest: { videos: [ { id, channel: 'wren'|'testhub', file, title, description, tags, lang, comment } ] }
// Never prints tokens. Results go to stdout and promo-results.json (uploaded as a workflow artifact, not committed).
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const { authorize } = require('./auth');
const { upload } = require('./upload');

const [manifestPath, assetsDir] = process.argv.slice(2);
const dry = process.argv.includes('--dry');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.ci.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const MAX_PER_CHANNEL = 3;
const LANGS = { en: 'en', ko: 'ko', ja: 'ja', hi: 'hi', vi: 'vi', zh: 'zh-Hans', 'zh-Hant': 'zh-Hant', 'zh-TW': 'zh-Hant' };

(async () => {
  const count = {}; const results = [];
  for (const v of manifest.videos) {
    if (!['wren', 'testhub'].includes(v.channel)) throw new Error(`unexpected channel ${v.channel}`);
    count[v.channel] = (count[v.channel] || 0) + 1;
    if (count[v.channel] > MAX_PER_CHANNEL) { console.log(`⏭ ${v.id}: over the ${MAX_PER_CHANNEL}-per-channel limit for this run — left in the queue`); results.push({ id: v.id, skipped: 'limit' }); continue; }
    const file = path.join(assetsDir, v.file);
    if (!fs.existsSync(file)) throw new Error(`missing ${v.file}`);
    const expectChannel = cfg.channelIds[v.channel];
    if (!expectChannel) throw new Error(`channelIds.${v.channel} is empty`);
    const meta = { title: v.title.slice(0, 100), description: v.description, tags: v.tags, categoryId: '27', defaultLanguage: LANGS[v.lang] || v.lang };
    console.log(`→ ${v.id} (${v.channel}, ${meta.defaultLanguage}) ${meta.title}`);
    const r = await upload(v.channel, meta, file, null, { dryRun: dry, expectChannel, publishNow: true });
    let commented = false;
    if (!dry && r.id && !r.duplicate && v.comment) {
      try {
        const yt = google.youtube({ version: 'v3', auth: await authorize(v.channel) });
        await yt.commentThreads.insert({ part: ['snippet'], requestBody: { snippet: { videoId: r.id, topLevelComment: { snippet: { textOriginal: v.comment } } } } });
        commented = true;
      } catch (e) { console.log(`  comment not posted (${String(e.message).slice(0, 120)}) — pinned text kept in the manifest`); }
    }
    results.push({ id: v.id, channel: v.channel, youtubeId: r.id, url: r.url, duplicate: !!r.duplicate, commented, title: meta.title });
    console.log(`  ✓ ${r.url}${r.duplicate ? ' (already on the channel)' : ''}${commented ? ' + comment' : ''}`);
  }
  fs.writeFileSync('promo-results.json', JSON.stringify(results, null, 1));
  console.log('RESULTS ' + JSON.stringify(results.map((x) => [x.id, x.url || x.skipped])));
})().catch((e) => { console.error('✖ ' + e.message); process.exit(1); });
