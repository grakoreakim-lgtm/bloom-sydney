// Give Korean vocab main videos already up their own cover (owner 2026-12-25). node upload/set-cover.js <channel> "videoId=IE4,videoId=JR1,…" [--apply]
// Draws each cover from the unit (vocab-comic.js --thumb-only), refuses another channel, a Short, or a video whose title is not that unit's title,
// then reads back YouTube's own "has a custom thumbnail" mark. Stops at the first refusal. Without --apply it only draws and prints.
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process'); const { google } = require('googleapis'); const { authorize } = require('./auth');
const cfg = require('./config.ci.json'), STD = require('./vocab-standard');
const [ch, list] = process.argv.slice(2), APPLY = process.argv.includes('--apply'), ROOT = path.join(__dirname, '..');
(async () => {
  const want = list.split(',').filter(Boolean).map((x) => { const i = x.lastIndexOf('='), [, s = 'IE', n] = x.slice(i + 1).match(/^([A-Z]{2})?(\d+)$/) || [], topic = n && STD.topic(s, n, '');
    if (!topic) throw new Error(`no short topic for ${x}`); const u = `U${String(n).padStart(2, '0')}`; return { id: x.slice(0, i).trim(), title: STD.titleOf(s, n, topic), dir: `vocab/units/${s}/${u}`, png: path.join(ROOT, `out/vocab/${s}_${u}-ko/${s}_${u}.thumb.png`) }; });
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) });
  const read = async () => new Map((await yt.videos.list({ part: ['snippet', 'status', 'contentDetails'], id: want.map((w) => w.id) })).data.items.map((v) => [v.id, v]));
  const pic = async (v) => { const t = v?.snippet.thumbnails || {}, u = (t.maxres || t.standard || t.high)?.url; if (!u) return ''; try { const q = await fetch(`${u}?t=${Date.now()}`); return q.ok ? require('crypto').createHash('md5').update(Buffer.from(await q.arrayBuffer())).digest('hex') : ''; } catch { return ''; } };
  const before = await read(), was = {}; let bad = 0; const done = [];
  for (const w of want) {
    const v = before.get(w.id), sn = v?.snippet;
    if (!v || sn.channelId !== cfg.channelIds?.[ch] || sn.title !== w.title) { console.log(`✖ ${w.id}: not found, another channel or not the title of ${w.dir} (${sn?.title || '-'}) — skipped`); bad++; continue; }
    execFileSync('node', ['upload/vocab-comic.js', w.dir, '--lang', 'ko', '--thumb-only', '--config', 'upload/config.ci.json'], { cwd: ROOT, stdio: 'pipe' });
    const kb = Math.round(fs.statSync(w.png).size / 1024); console.log(`${APPLY ? '→' : 'would'} ${w.id} ${v.status.privacyStatus} custom=${v.contentDetails.hasCustomThumbnail} ${kb} KB  ${sn.title}`);
    if (kb > 2048) { console.log(`✖ ${w.id}: over 2 MB`); bad++; continue; }
    if (!APPLY) continue;
    was[w.id] = await pic(v);
    try { await yt.thumbnails.set({ videoId: w.id, media: { mimeType: 'image/png', body: fs.createReadStream(w.png) } }); done.push(w.id); } catch (e) { console.log(`✖ ${w.id}: ${String(e.message).split('\n')[0]} — stopped`); bad++; break; }
  }
  if (done.length) { let after; for (let k = 0; k < 6; k++) { await new Promise((r) => setTimeout(r, 5000)); after = await read(); const now = await Promise.all(done.map((id) => pic(after.get(id)))); if (done.every((id, i) => after.get(id)?.contentDetails.hasCustomThumbnail && now[i] && now[i] !== was[id])) break; }
    for (const id of done) { const seen = await pic(after.get(id)), a = after.get(id), b = before.get(id), ok = a?.contentDetails.hasCustomThumbnail, same = a?.snippet.title === b.snippet.title && a?.status.privacyStatus === b.status.privacyStatus && a?.status.publishAt === b.status.publishAt;
      console.log(`CHECK ${id} cover ${ok ? 'ok' : 'NOT SEEN'} | picture ${!seen ? 'not readable' : seen !== was[id] ? 'changed' : 'same as before (YouTube may still show the old one)'} | rest ${same ? 'unchanged' : 'CHANGED — look'}`); if (!ok || !same) bad++; } }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', String(e.message).split('\n')[0]); process.exit(1); });
