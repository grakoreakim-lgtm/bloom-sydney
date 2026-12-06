#!/usr/bin/env node
// One-off helper for the Wren / Mockday how-to videos (owner request 2026-12-06). Reads a manifest + the video files that the
// workflow downloaded from a temporary GitHub release, uploads them PUBLIC (max 3 per channel per run), then posts the
// channel's own first comment. Reuses upload.js (channel guard + duplicate-title guard).
//   node upload/promo-upload.js <manifest.json> <assetsDir> [--dry]
// manifest: { videos: [ { id, channel: 'wren'|'testhub', file, title, description, tags, lang, comment } ] }
// Never prints tokens. Results go to stdout and promo-results.json (uploaded as a workflow artifact, not committed).
// Writes remaining=<n> and failed=<n> to $GITHUB_OUTPUT: the workflow deletes the temporary release only when both are 0.
// Guards: manifest text is checked for private-looking content; no video may be over 15 minutes (channel not phone-verified);
// uploads are refused between 10:15 and 13:00 UTC (the daily-videos cron runs at 11:20 UTC) unless --allow-window.
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const { authorize } = require('./auth');
const { upload } = require('./upload');
const { createSlots } = require('./promo-slots');

const [manifestPath, assetsDir] = process.argv.slice(2);
const dry = process.argv.includes('--dry');
const allowWindow = process.argv.includes('--allow-window');
const MAX_SEC = 900;
const PRIVATE = /\/private\/|\/Users\/|scratchpad|sk_live|sk_test|whsec_|FIRSTTEST|SUMMER|\bowner\b|대표님|password|secret|token|api[_-]?key/i;
const setOut = (k, v) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
// mp4 duration from the mvhd box (files are written with +faststart, so moov is near the start)
function mp4Seconds(file) { const fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(4 << 20); const n = fs.readSync(fd, buf, 0, buf.length, 0); fs.closeSync(fd); const i = buf.slice(0, n).indexOf('mvhd'); if (i < 0) throw new Error('cannot read duration of ' + path.basename(file)); const ver = buf[i + 4]; const o = i + 8 + (ver === 1 ? 16 : 8); const scale = buf.readUInt32BE(o); const dur = ver === 1 ? Number(buf.readBigUInt64BE(o + 4)) : buf.readUInt32BE(o + 4); return dur / scale; }
function checkWindow() { const d = new Date(); const m = d.getUTCHours() * 60 + d.getUTCMinutes(); if (!allowWindow && m >= 10 * 60 + 15 && m < 13 * 60) throw new Error('refusing to upload between 10:15 and 13:00 UTC (daily-videos cron at 11:20 UTC) — run earlier or later'); }
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.ci.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const MAX_PER_CHANNEL = 3;
const LANGS = { en: 'en', ko: 'ko', ja: 'ja', hi: 'hi', vi: 'vi', zh: 'zh-Hans', 'zh-Hant': 'zh-Hant', 'zh-TW': 'zh-Hant' };

(async () => {
  const slots = createSlots(MAX_PER_CHANNEL); const results = []; let remaining = 0, failed = 0;
  try {
    if (!dry) checkWindow();
    for (const v of manifest.videos) {
      try {
        if (!['wren', 'testhub'].includes(v.channel)) throw new Error(`unexpected channel ${v.channel}`);
        const allowed = ['id', 'channel', 'file', 'title', 'description', 'tags', 'lang', 'comment'];
        for (const k of Object.keys(v)) if (!allowed.includes(k)) throw new Error(`manifest key "${k}" not allowed`);
        const text = [v.title, v.description, (v.tags || []).join(' '), v.comment || ''].join('\n');
        const hit = PRIVATE.exec(text); if (hit) throw new Error(`manifest text for ${v.id} contains "${hit[0]}" — refusing`);
        if (!slots.take(v.channel)) { console.log(`⏭ ${v.id}: over the ${MAX_PER_CHANNEL}-per-channel limit for this run — left in the queue`); results.push({ id: v.id, skipped: 'limit' }); remaining++; continue; }
        const file = path.join(assetsDir, v.file);
        if (!fs.existsSync(file)) throw new Error(`missing ${v.file}`);
        const secs = mp4Seconds(file); if (!(secs > 0 && secs <= MAX_SEC)) throw new Error(`${v.file} is ${Math.round(secs)} s — over the 15-minute limit for an unverified channel`);
        const expectChannel = cfg.channelIds[v.channel];
        if (!expectChannel) throw new Error(`channelIds.${v.channel} is empty`);
        const meta = { title: v.title.slice(0, 100), description: v.description, tags: v.tags, categoryId: '27', defaultLanguage: LANGS[v.lang] || v.lang };
        console.log(`→ ${v.id} (${v.channel}, ${meta.defaultLanguage}, ${Math.round(secs)} s) ${meta.title}`);
        const r = await upload(v.channel, meta, file, null, { dryRun: dry, expectChannel, publishNow: true });
        let commented = false;
        if (!dry && r.id && !r.duplicate && v.comment) {
          try {
            const yt = google.youtube({ version: 'v3', auth: await authorize(v.channel) });
            await yt.commentThreads.insert({ part: ['snippet'], requestBody: { snippet: { videoId: r.id, topLevelComment: { snippet: { textOriginal: v.comment } } } } });
            commented = true;
          } catch (e) { console.log(`  comment not posted (${String(e.message).slice(0, 120)}) — pinning stays a Studio step`); }
        }
        if (r.duplicate) slots.release(v.channel);   // already on the channel: not a real upload, give the slot back
        results.push({ id: v.id, channel: v.channel, youtubeId: r.id, url: r.url, duplicate: !!r.duplicate, commented, title: meta.title });
        console.log(`  ✓ ${r.url}${r.duplicate ? ' (already on the channel)' : ''}${commented ? ' + comment' : ''}`);
      } catch (e) { failed++; console.error(`✖ ${v.id}: ${String(e.message).slice(0, 200)}`); results.push({ id: v.id, failed: String(e.message).slice(0, 200) }); }
    }
  } catch (e) { failed++; console.error('✖ ' + e.message); }
  finally {
    fs.writeFileSync('promo-results.json', JSON.stringify(results, null, 1));
    setOut('remaining', remaining); setOut('failed', failed);
    console.log(`RESULTS remaining=${remaining} failed=${failed} ` + JSON.stringify(results.map((x) => [x.id, x.url || x.skipped || x.failed])));
  }
  if (failed) process.exit(1);
})();
