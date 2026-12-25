// Playlists of one channel: node upload/playlist-item.js <channel>  → print every playlist with its videos in order (read only)
// node upload/playlist-item.js <channel> "<playlistId>:<videoId>:<position>" → add that video there, only if it is not in the list yet, then print the list
const { google } = require('googleapis'); const { authorize } = require('./auth'); const cfg = require('./config.ci.json');
const [ch, add] = process.argv.slice(2);
(async () => {
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) }), me = cfg.channelIds[ch];
  const items = async (id) => { const out = []; let pageToken; do { const r = await yt.playlistItems.list({ part: ['snippet'], playlistId: id, maxResults: 50, pageToken }); out.push(...r.data.items); pageToken = r.data.nextPageToken; } while (pageToken); return out; };
  const show = async (p) => { console.log(`LIST ${p.id} ${p.status.privacyStatus} "${p.snippet.title}"`); (await items(p.id)).forEach((x) => console.log(`  ITEM ${x.snippet.position + 1} ${x.snippet.resourceId.videoId} ${x.snippet.title}`)); };
  const pls = []; let pageToken; do { const r = await yt.playlists.list({ part: ['snippet', 'status'], mine: true, maxResults: 50, pageToken }); pls.push(...r.data.items); pageToken = r.data.nextPageToken; } while (pageToken);
  if (!add) { for (const p of pls) await show(p); return; }
  const [pid, vid, pos] = add.split(':'), p = pls.find((x) => x.id === pid); if (!p) throw new Error('playlist is not on this channel');
  const v = (await yt.videos.list({ part: ['snippet', 'status'], id: [vid] })).data.items[0]; if (v?.snippet.channelId !== me || v.status.privacyStatus !== 'public') throw new Error('video is not a public video of this channel');
  if ((await items(pid)).some((x) => x.snippet.resourceId.videoId === vid)) console.log('ALREADY in the list'); else { await yt.playlistItems.insert({ part: ['snippet'], requestBody: { snippet: { playlistId: pid, position: Number(pos), resourceId: { kind: 'youtube#video', videoId: vid } } } }); console.log('ADDED'); }
  await new Promise((r) => setTimeout(r, 5000)); await show(p);
})().catch((e) => { console.error('ERR', String(e.message).split('\n')[0]); process.exit(1); });
