// Change only the title of IELTS main videos already up (owner 2026-12-25). node upload/set-title.js <channel> "videoId=unit,…" [--apply]
// Reads each video first, refuses other channels and Shorts, sends the rest of the snippet back unchanged; privacy and publish time are
// not part of the call. A localized copy of the title in the video's own language is changed too. Without --apply it only prints.
const path = require('path'); const { google } = require('googleapis'); const { authorize } = require('./auth');
const cfg = require('./config.ci.json'), S = require('../vocab/strings.json').ko, TOPICS = require('../vocab/short-topics.ko.json').IE;
const [ch, list] = process.argv.slice(2), APPLY = process.argv.includes('--apply');
(async () => {
  const want = new Map(list.split(',').filter(Boolean).map((x) => { const i = x.lastIndexOf('='), n = Number(x.slice(i + 1)), topic = TOPICS[String(n).padStart(2, '0')];
    if (!topic) throw new Error(`no short topic for unit ${x}`); return [x.slice(0, i).trim(), S.sfTitleBySeries.IE.replace('{n}', n).replace('{topic}', topic)]; }));
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) }); let bad = 0; const written = new Set();
  const read = async () => new Map((await yt.videos.list({ part: ['snippet', 'status', 'localizations'], id: [...want.keys()] })).data.items.map((v) => [v.id, v]));
  const before = await read();
  for (const [id, title] of want) {
    const v = before.get(id), sn = v?.snippet;
    if (!v || sn.channelId !== cfg.channelIds?.[ch] || /#shorts/i.test(sn.title)) { console.log(`✖ ${id}: not found, another channel or a Short — skipped`); bad++; continue; }
    console.log(`${APPLY ? '→' : 'would'} ${id} ${v.status.privacyStatus} ${v.status.publishAt || ''}\n   old: ${sn.title}\n   new: ${title} (${[...title].length})\n   localized titles: ${Object.entries(v.localizations || {}).map(([l, x]) => `${l}: ${x.title}`).join(' / ') || 'none'}`);
    if (!APPLY || sn.title === title) continue;
    const { description, tags, categoryId, defaultLanguage, defaultAudioLanguage } = sn, part = ['snippet'], requestBody = { id, snippet: { title, description, tags, categoryId, defaultLanguage, defaultAudioLanguage } };
    if (defaultLanguage && v.localizations?.[defaultLanguage]) { part.push('localizations'); requestBody.localizations = { ...v.localizations, [defaultLanguage]: { ...v.localizations[defaultLanguage], title } }; }
    try { await yt.videos.update({ part, requestBody }); written.add(id); } catch (e) { console.log(`✖ ${id}: ${String(e.message).split('\n')[0]}`); bad++; }
  }
  // YouTube returns the old title for a few seconds after a write: read again, up to 5 times, before calling it a failure
  const wait = Number(process.env.SET_TITLE_WAIT_MS || 5000); let after = before;
  if (APPLY) for (let k = 0; k < 5; k++) { if (written.size) await new Promise((r) => setTimeout(r, wait)); after = await read(); if ([...written].every((id) => after.get(id)?.snippet.title === want.get(id))) break; }
  if (APPLY) { for (const [id, title] of want) { const a = after.get(id), b = before.get(id); if (!a || !b) continue;
    const same = a.snippet.description === b.snippet.description && JSON.stringify(a.snippet.tags) === JSON.stringify(b.snippet.tags) && a.status.privacyStatus === b.status.privacyStatus && a.status.publishAt === b.status.publishAt && Object.keys(a.localizations || {}).length === Object.keys(b.localizations || {}).length;
    console.log(`CHECK ${id} title ${a.snippet.title === title ? 'ok' : 'NOT CHANGED: ' + a.snippet.title} | rest ${same ? 'unchanged' : 'CHANGED — look'}`); if (a.snippet.title !== title || !same) bad++; } }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', String(e.message).split('\n')[0]); process.exit(1); });
