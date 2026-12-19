#!/usr/bin/env node
// One-off (approval 12-18 #12): show the chapter lines of a video's description, and optionally set a new chapter block.
//   node upload/desc-chapters.js --channel ko --video <id> [--from <id>] [--chapters <file>] [--apply]
// Dry run (default) prints the current description of --video and the chapter lines of --from. Only the description changes
// (title, tags, category, language are sent back as they are). Never uploads, never deletes.
const fs = require('fs');
const { google } = require('googleapis');
const { authorize } = require('./auth');
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : null; };
const CH = /^\s*(\d{1,2}:)?\d{1,2}:\d{2}\s+\S/;
(async () => {
  const ch = arg('channel') || 'ko', id = arg('video'), from = arg('from'), file = arg('chapters'), apply = process.argv.includes('--apply');
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) });
  const get = async (v) => (await yt.videos.list({ part: ['snippet', 'status', 'contentDetails'], id: [v] })).data.items?.[0];
  const t = await get(id); if (!t) throw new Error('video not found on channel ' + ch);
  console.log(`TARGET ${id} privacyStatus=${t.status.privacyStatus} duration=${t.contentDetails.duration}\nTITLE ${t.snippet.title}\n----- DESCRIPTION -----\n${t.snippet.description}\n-----------------------`);
  if (from) { const s = await get(from); console.log(`SOURCE ${from} privacyStatus=${s?.status.privacyStatus} duration=${s?.contentDetails.duration}\n${(s?.snippet.description || '').split('\n').filter((l) => CH.test(l)).join('\n')}`); }
  if (!file) return;
  const block = fs.readFileSync(file, 'utf8').trim().split('\n');
  if (!block.length || !/^0?0:00\s/.test(block[0])) throw new Error('chapter file must start with 00:00');
  const lines = t.snippet.description.split('\n');
  if (lines.some((l) => /^\s*0?0:00\s/.test(l)) && lines.filter((l) => CH.test(l)).length >= 3) throw new Error('target already has chapters — nothing changed');
  const hi = lines.findIndex((l) => /^⏱/.test(l));
  let out;
  if (hi >= 0) { let e = hi + 1; while (e < lines.length && CH.test(lines[e])) e++; out = [...lines.slice(0, hi + 1), ...block, ...lines.slice(e)]; }
  else out = [...lines.slice(0, 1), '', '⏱ 구간', ...block, '', ...lines.slice(1)];
  const desc = out.join('\n');
  if (Buffer.byteLength(desc) > 5000) throw new Error('description would exceed 5000 bytes');
  console.log(`----- NEW DESCRIPTION -----\n${desc}\n---------------------------`);
  if (!apply) return console.log('DRY RUN — nothing changed');
  const sn = t.snippet;
  await yt.videos.update({ part: ['snippet'], requestBody: { id, snippet: { title: sn.title, description: desc, categoryId: sn.categoryId, tags: sn.tags, defaultLanguage: sn.defaultLanguage, defaultAudioLanguage: sn.defaultAudioLanguage } } });
  const after = await get(id);
  console.log(`✔ UPDATED ${id} title-unchanged=${after.snippet.title === sn.title} privacyStatus=${after.status.privacyStatus}\n${after.snippet.description.split('\n').filter((l) => CH.test(l)).join('\n')}`);
})().catch((e) => { console.error('✖ ' + e.message); process.exit(1); });
