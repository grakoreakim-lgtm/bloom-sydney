#!/usr/bin/env node
// Upload explainer videos (Wren / Mockday worked-question format, follow-done-ops explainer/FORMAT.md) that the Mac rendered
// and put on the release "explainer-queue" of this repo: for each <slug>.mp4 there is <slug>.json
//   { channel: 'wren'|'testhub', title, description, tags, madeForKids, thumb?: '<slug>.jpg', srt?: '<slug>.srt', lang: 'en',
//     privacy?: 'unlisted' }   (owner 2026-12-12: site explainer videos go up unlisted and are embedded on wrenprep.com; picked ones public)
// Usage: node upload/explainer-upload.js <dir> [--only slug,slug] --config upload/config.ci.json
// A Wren Short (<slug> ending in -short) longer than 25 s is refused (short-cap.js) and stays in the queue.
// Prints "✔ <slug> https://youtu.be/<id>" per upload (the Mac reads these lines into the ledger); the workflow then deletes
// the uploaded assets from the release.
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const dir = argv.find((a) => !a.startsWith('--') && a !== opt('only') && a !== opt('config'));
const ALLOWED = ['wren', 'testhub'];
const { mp4Duration, shortCapProblem } = require('./short-cap');
(async () => {
  const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, 'config.ci.json'), 'utf8'));
  const { upload } = require('./upload');
  const only = opt('only') ? opt('only').split(',') : null;
  const metas = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((s) => !only || only.includes(s)).sort();
  let failed = 0;
  for (const slug of metas) {
    const m = JSON.parse(fs.readFileSync(path.join(dir, `${slug}.json`), 'utf8'));
    const video = path.join(dir, `${slug}.mp4`);
    try {
      if (!ALLOWED.includes(m.channel)) throw new Error(`channel ${m.channel} not allowed`);
      if (!fs.existsSync(video)) throw new Error('mp4 missing');
      const tooLong = shortCapProblem(m.channel, slug, m, mp4Duration(video));
      if (tooLong) throw new Error(tooLong);
      const r = await upload(m.channel, { title: m.title, description: m.description, tags: m.tags || [], categoryId: '27', defaultLanguage: m.lang || 'en' },
        video, m.thumb ? path.join(dir, m.thumb) : null, { publishNow: true, privacy: m.privacy === 'unlisted' ? 'unlisted' : undefined, madeForKids: Boolean(m.madeForKids), expectChannel: cfg.channelIds?.[m.channel] });
      if (m.srt && fs.existsSync(path.join(dir, m.srt)) && !r.duplicate) {
        try {
          const { google } = require('googleapis'); const { authorize } = require('./auth');
          const yt = google.youtube({ version: 'v3', auth: await authorize(m.channel) });
          await yt.captions.insert({ part: ['snippet'], requestBody: { snippet: { videoId: r.id, language: m.lang || 'en', name: 'English' } }, media: { mimeType: 'application/x-subrip', body: fs.createReadStream(path.join(dir, m.srt)) } });
        } catch (e) { console.log(`  captions failed for ${slug}: ${String(e.message || e).split('\n')[0]}`); }
      }
      console.log(`✔ ${slug} ${r.url}${r.duplicate ? ' (already there)' : ''}`);
    } catch (e) { failed++; console.log(`✖ ${slug} ${String(e.message || e).split('\n')[0]}`); }
  }
  if (failed) process.exitCode = 1;
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
