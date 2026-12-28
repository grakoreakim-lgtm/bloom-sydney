// Delete a hidden video whose corrected copy is already up (owner's yes for each video first; a deleted video cannot come back).
// node upload/delete-replaced.js mdko "oldId=newId,oldId=newId" [--apply]   without --apply it only shows what it would do
// Refuses unless: both are on this channel, same title, the old one is still private and scheduled with 0 views,
// and the new one is newer, uploaded without error and scheduled for the same minute. All pairs must pass before anything is deleted.
const { google } = require('googleapis'); const { authorize } = require('./auth');
const cfg = require('./config.ci.json'), [, , ch, list] = process.argv, APPLY = process.argv.includes('--apply');

function problems(o, n, me, now = Date.now()) {
  const bad = []; if (!o || !n) return [`${!o ? 'old' : 'new'} video not found`]; if (o.id === n.id) return ['same video twice'];
  if (o.snippet.channelId !== me || n.snippet.channelId !== me) bad.push('not on this channel');
  if (o.snippet.title !== n.snippet.title) bad.push('titles differ');
  if (o.status.privacyStatus !== 'private' || !(Date.parse(o.status.publishAt) > now)) bad.push('the old video is not hidden and waiting');
  if (Number(o.statistics?.viewCount || 0) > 0) bad.push('the old video has views');
  if (n.status.privacyStatus !== 'private' || Math.abs(Date.parse(n.status.publishAt) - Date.parse(o.status.publishAt)) >= 60e3 || !n.status.publishAt) bad.push('the new video is not scheduled for the same time');
  if (!['uploaded', 'processed'].includes(n.status.uploadStatus)) bad.push(`new upload state: ${n.status.uploadStatus}`);
  if (!(Date.parse(n.snippet.publishedAt) > Date.parse(o.snippet.publishedAt))) bad.push('the new video is not newer');
  return bad;
}
module.exports = { problems };

if (require.main === module) (async () => {
  const pairs = String(list || '').split(',').map((x) => x.trim().split('=')), ID = /^[A-Za-z0-9_-]{11}$/, me = cfg.channelIds?.[ch];
  if (!me || !pairs.every((p) => p.length === 2 && p.every((v) => ID.test(v)))) throw new Error('usage: delete-replaced.js <channel> "oldId=newId,..." [--apply]');
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) });
  const get = async (ids) => Object.fromEntries((await yt.videos.list({ part: ['snippet', 'status', 'statistics'], id: ids })).data.items.map((v) => [v.id, v]));
  const V = await get(pairs.flat()); let bad = 0;
  for (const [o, n] of pairs) { const p = problems(V[o], V[n], me); bad += p.length; console.log(`${p.length ? '✖' : 'ok'} old ${o} → new ${n} "${V[o]?.snippet.title}" ${V[o]?.status.publishAt}${p.length ? `: ${p.join('; ')}` : ''}`); }
  if (bad) throw new Error('nothing deleted'); if (!APPLY) { console.log(`would delete ${pairs.length}`); return; }
  for (const [o] of pairs) await yt.videos.delete({ id: o });
  const left = await get(pairs.flat()); pairs.forEach(([o, n]) => console.log(`${!left[o] && left[n] ? '✔ deleted' : '✖ check by hand'} ${o}, kept ${n}`));
})().catch((e) => { console.error('ERR', String(e.message).split('\n')[0]); process.exit(1); });
