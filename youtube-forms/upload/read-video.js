#!/usr/bin/env node
// Read-only check after an upload: node upload/read-video.js <channel> <videoId>
// Prints title, channel, privacy, publish time, thumbnail sizes and caption tracks. Changes nothing.
const { google } = require('googleapis'); const { authorize } = require('./auth');
(async () => {
  const [channel, id] = process.argv.slice(2);
  if (!/^[\w-]{11}$/.test(id || '')) throw new Error('bad video id');
  const yt = google.youtube({ version: 'v3', auth: await authorize(channel) });
  const v = (await yt.videos.list({ part: ['snippet', 'status', 'contentDetails'], id: [id] })).data.items?.[0];
  if (!v) throw new Error('video not found with this channel token');
  const s = v.snippet, st = v.status;
  console.log(`title: ${s.title}`); console.log(`channel: ${s.channelId} (${s.channelTitle})`);
  console.log(`privacy: ${st.privacyStatus}  publishAt: ${st.publishAt || '-'}  upload: ${st.uploadStatus}  kids: ${st.selfDeclaredMadeForKids}`);
  console.log(`duration: ${v.contentDetails.duration}  category: ${s.categoryId}  lang: ${s.defaultLanguage}  tags: ${(s.tags || []).length}`);
  console.log(`thumbnails: ${Object.entries(s.thumbnails || {}).map(([k, t]) => `${k} ${t.width}x${t.height}`).join(', ')}`);
  console.log(`description: ${s.description.length} chars, first line: ${s.description.split('\n')[0]}`);
  const c = (await yt.captions.list({ part: ['snippet'], videoId: id })).data.items || [];
  console.log(`captions: ${c.map((x) => `${x.snippet.language} "${x.snippet.name}" ${x.snippet.status}`).join(', ') || 'none'}`);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
