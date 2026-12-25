// Move IELTS units still waiting to the times of vocab/schedule.js. node upload/set-times.js mdko "videoId=IE6,videoId=IE7,…" [--apply]
// Changes only publishAt: the main video, and every waiting Short whose description links to it, both to vocab/schedule.js. Refuses another channel,
// a wrong title, a video that is not private + scheduled, and a time less than 20 minutes away. Reads everything back. Safe to run twice.
const { google } = require('googleapis'); const { authorize } = require('./auth');
const cfg = require('./config.ci.json'), STD = require('./vocab-standard'), { at, shortAt, base, shortHours } = require('../vocab/schedule');
const [ch, list] = process.argv.slice(2), APPLY = process.argv.includes('--apply'), H = 3600e3, OLD = [0.5, 2.5, 4.5];
const iso = (t) => new Date(t).toISOString().replace('.000', ''), my = (t) => new Date(Date.parse(t) + 8 * H).toISOString().slice(5, 16).replace('T', ' ');
(async () => {
  const want = list.split(',').filter(Boolean).map((x) => { const m = x.trim().match(/^([\w-]{11})=IE(\d+)$/); if (!m) throw new Error(`bad entry ${x}`); return { id: m[1], n: Number(m[2]), title: STD.titleOf('IE', Number(m[2]), STD.topic('IE', Number(m[2]), '')) }; });
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) }), me = cfg.channelIds[ch];
  const get = async (ids) => { const m = new Map(); for (let k = 0; k < ids.length; k += 50) for (const v of (await yt.videos.list({ part: ['snippet', 'status'], id: ids.slice(k, k + 50) })).data.items) m.set(v.id, v); return m; };
  const up = (await yt.channels.list({ part: ['contentDetails'], id: [me] })).data.items[0].contentDetails.relatedPlaylists.uploads, ids = new Set(want.map((w) => w.id)); let pageToken;
  do { const r = await yt.playlistItems.list({ part: ['contentDetails'], playlistId: up, maxResults: 50, pageToken }); r.data.items.forEach((i) => ids.add(i.contentDetails.videoId)); pageToken = r.data.nextPageToken; } while (pageToken);
  const all = await get([...ids]), todo = []; let bad = 0;
  for (const w of want) {
    const v = all.get(w.id), to = Date.parse(at(w.n));
    if (!v || v.snippet.channelId !== me || v.snippet.title !== w.title) { console.log(`✖ U${w.n} ${w.id}: not found, another channel or another title (${v?.snippet.title || '-'})`); bad++; continue; }
    if (v.status.privacyStatus !== 'private' || !v.status.publishAt) { console.log(`✖ U${w.n} ${w.id}: ${v.status.privacyStatus}, not scheduled — left alone`); bad++; continue; }
    const old = Date.UTC(2026, 11, 26 + w.n - 5, 9, 30), sh = [...all.values()].filter((s) => s.id !== w.id && s.snippet.channelId === me && s.snippet.description.includes(w.id) && /#shorts/i.test(`${s.snippet.title} ${s.snippet.description}`));
    todo.push({ v, to, label: `U${w.n} main` });
    for (const s of sh) {
      if (s.status.privacyStatus !== 'private' || !s.status.publishAt) { console.log(`· U${w.n} Short ${s.id} ${s.status.privacyStatus} ${s.status.publishAt || 'no time'} — left alone: ${s.snippet.title}`); continue; }
      const p = Date.parse(s.status.publishAt), near = shortHours(w.n).findIndex((h) => Math.abs(p - base(w.n) - h * H) <= H / 2), k = near >= 0 ? near : OLD.findIndex((h) => p === old + h * H);
      if (k < 0) { console.log(`✖ U${w.n} Short ${s.id} at ${s.status.publishAt}: not at one of the three Short times of its main video — left alone`); bad++; continue; }
      todo.push({ v: s, to: Date.parse(shortAt(w.n, k)), label: `U${w.n} Short ${k + 1}` });
    }
  }
  const move = todo.filter((t) => Date.parse(t.v.status.publishAt) !== t.to), sent = [];
  for (const t of todo) console.log(`${move.includes(t) ? (APPLY ? '→' : 'would') : 'same'} ${t.label} ${t.v.id} ${my(t.v.status.publishAt)} → ${my(iso(t.to))} MYT  ${t.v.snippet.title}`);
  const slots = new Map(); for (const t of todo) { const k = `${t.to}|${t.label}`; if (slots.has(k)) { bad++; console.log(`! same slot twice: ${t.label} ${slots.get(k)} ${t.v.id}`); } slots.set(k, t.v.id); }
  if (APPLY && slots.size !== todo.length) throw new Error('two videos for one slot — nothing written');
  if (APPLY) {
    for (const t of move) {
      if (t.to < Date.now() + 20 * 60e3) { console.log(`✖ ${t.label} ${t.v.id}: new time is too close`); bad++; continue; }
      const { embeddable, license, publicStatsViewable, containsSyntheticMedia, selfDeclaredMadeForKids } = t.v.status;
      try { await yt.videos.update({ part: ['status'], requestBody: { id: t.v.id, status: { privacyStatus: 'private', publishAt: iso(t.to), embeddable, license, publicStatsViewable, containsSyntheticMedia, selfDeclaredMadeForKids } } }); sent.push(t); } catch (e) { console.log(`✖ ${t.label} ${t.v.id}: ${String(e.message).split('\n')[0]} — stopped`); bad++; break; }
    }
    let after = new Map(); for (let k = 0; k < 5 && sent.length; k++) { await new Promise((r) => setTimeout(r, 4000)); after = await get(sent.map((t) => t.v.id)); if (sent.every((t) => Date.parse(after.get(t.v.id)?.status.publishAt) === t.to)) break; }
    for (const t of sent) { const a = after.get(t.v.id), b = t.v, time = Date.parse(a?.status.publishAt) === t.to, rest = a?.snippet.title === b.snippet.title && a?.snippet.description === b.snippet.description && ['privacyStatus', 'embeddable', 'license', 'publicStatsViewable', 'containsSyntheticMedia', 'selfDeclaredMadeForKids'].every((k) => a?.status[k] === b.status[k]);
      console.log(`CHECK ${t.label} ${b.id} time ${time ? 'ok ' + my(a.status.publishAt) : 'NOT CHANGED ' + a?.status.publishAt} | private ${a?.status.privacyStatus === 'private'} | rest ${rest ? 'unchanged' : 'CHANGED — look'}`); if (!time || !rest) bad++; }
  }
  console.log(`${todo.length} videos, ${move.length} to move, ${sent.length} moved, ${bad} problems`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', String(e.message).split('\n')[0]); process.exit(1); });
