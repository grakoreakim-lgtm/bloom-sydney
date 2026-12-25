// Read-only: what YouTube says about a channel's upload standing. node upload/channel-status.js mdko [videoId,videoId]
const { google } = require('googleapis'); const { authorize } = require('./auth');
(async () => {
  const yt = google.youtube({ version: 'v3', auth: await authorize(process.argv[2]) });
  const c = (await yt.channels.list({ part: ['snippet', 'status', 'statistics'], mine: true })).data.items?.[0];
  console.log('CHANNEL', JSON.stringify({ id: c?.id, title: c?.snippet?.title, handle: c?.snippet?.customUrl, created: c?.snippet?.publishedAt, status: c?.status, videos: c?.statistics?.videoCount }));
  const ids = (process.argv[3] || '').split(',').filter(Boolean);
  if (ids.length) for (const v of (await yt.videos.list({ part: ['status', 'snippet'], id: ids })).data.items) console.log('VIDEO', v.id, v.status.privacyStatus, v.status.publishAt || '', v.status.uploadStatus, v.status.rejectionReason || '', Object.keys(v.snippet.thumbnails).join('/'));
})().catch((e) => { console.error('ERR', String(e.message).split('\n')[0]); process.exit(1); });
