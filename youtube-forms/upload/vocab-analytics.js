#!/usr/bin/env node
// Vocab comics viewer analysis (owner 2026-12-10: "사람들이 보고 어디서 나간지도"). Read-only.
// Every upload on the vocab channels (mdko, mdja, mdzh, testhub) since 2026-12-04: views, watch time, average % viewed,
// subscribers gained, traffic sources, subscribed vs not, the full retention curve (100 points, absolute and relative to
// similar videos) and the chapter timestamps from the description, so drop-offs can be matched to scenes.
// Writes seo/analytics/vocab-<today>.json, which the workflow links to the PRIVATE repo follow-done-ops (never this public repo).
const fs = require('fs'), path = require('path');
const { google } = require('googleapis');
const { authorize } = require('./auth');
const ROOT = path.join(__dirname, '..');
const KEYS = ['mdko', 'mdja', 'mdzh', 'testhub'];
const FROM = '2026-12-04', TO = new Date().toISOString().slice(0, 10);
const r2 = (x) => (x == null || !Number.isFinite(Number(x)) ? null : Math.round(Number(x) * 1000) / 1000);
const secs = (iso) => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || ''); return m ? (+(m[1] || 0)) * 86400 + (+(m[2] || 0)) * 3600 + (+(m[3] || 0)) * 60 + (+(m[4] || 0)) : null; };
const chapters = (desc) => (desc || '').split('\n').map((l) => /^\s*((?:\d+:)?\d{1,2}:\d{2})\s+(.+)$/.exec(l)).filter(Boolean)
  .map((m) => ({ t: m[1].split(':').reduce((a, b) => a * 60 + Number(b), 0), label: m[2].trim().slice(0, 60) }));

async function q(ya, metrics, dims, filters, extra = {}) {
  try {
    const r = await ya.reports.query({ ids: 'channel==MINE', startDate: FROM, endDate: TO, metrics, ...(dims ? { dimensions: dims } : {}), ...(filters ? { filters } : {}), ...extra });
    const names = (r.data.columnHeaders || []).map((h) => h.name);
    return (r.data.rows || []).map((row) => Object.fromEntries(names.map((n, i) => [n, typeof row[i] === 'number' ? r2(row[i]) : row[i]])));
  } catch (e) { return { error: (e?.response?.data?.error?.message || e.message || '').slice(0, 160) }; }
}

async function channel(key) {
  const auth = await authorize(key);
  const yt = google.youtube({ version: 'v3', auth }), ya = google.youtubeAnalytics({ version: 'v2', auth });
  const ch = (await yt.channels.list({ part: ['snippet', 'statistics', 'contentDetails'], mine: true })).data.items[0];
  const ids = []; let page;
  do {
    const r = await yt.playlistItems.list({ part: ['contentDetails'], playlistId: ch.contentDetails.relatedPlaylists.uploads, maxResults: 50, pageToken: page });
    for (const it of r.data.items || []) if ((it.contentDetails.videoPublishedAt || '9') >= FROM) ids.push(it.contentDetails.videoId);
    page = r.data.nextPageToken;
  } while (page && ids.length < 300);
  const vids = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await yt.videos.list({ part: ['snippet', 'contentDetails', 'status', 'statistics'], id: ids.slice(i, i + 50) });
    vids.push(...(r.data.items || []));
  }
  const out = { key, title: ch.snippet.title, subscribers: Number(ch.statistics.subscriberCount || 0), totals: await q(ya, 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost'),
    bySource: await q(ya, 'views,estimatedMinutesWatched', 'insightTrafficSourceType', null, { sort: '-views' }),
    bySubscribed: await q(ya, 'views,averageViewDuration,averageViewPercentage', 'subscribedStatus'),
    byCountry: await q(ya, 'views,averageViewPercentage', 'country', null, { sort: '-views', maxResults: 10 }),
    byAgeGender: await q(ya, 'viewerPercentage', 'ageGroup,gender'),
    videos: [] };
  for (const v of vids) {
    const f = `video==${v.id}`, d = secs(v.contentDetails.duration);
    const tot = await q(ya, 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,likes,comments,shares', null, f);
    const o = { id: v.id, title: v.snippet.title, published: v.snippet.publishedAt, privacy: v.status.privacyStatus, seconds: d, short: d != null && d <= 180 && /#shorts|shorts/i.test(`${v.snippet.title} ${v.snippet.description}`) || (d != null && d <= 60),
      madeForKids: v.status.madeForKids ?? null, publicViews: Number(v.statistics.viewCount || 0), totals: Array.isArray(tot) ? tot[0] || null : tot,
      chapters: chapters(v.snippet.description) };
    if (o.publicViews > 0) {
      o.sources = await q(ya, 'views,averageViewDuration', 'insightTrafficSourceType', f, { sort: '-views' });
      o.subscribed = await q(ya, 'views,averageViewPercentage', 'subscribedStatus', f);
      const ret = await q(ya, 'audienceWatchRatio,relativeRetentionPerformance', 'elapsedVideoTimeRatio', f);
      o.retention = Array.isArray(ret) ? ret.map((x) => [x.elapsedVideoTimeRatio, x.audienceWatchRatio, x.relativeRetentionPerformance]) : ret;
    }
    out.videos.push(o);
  }
  return out;
}

(async () => {
  const dir = path.join(ROOT, 'seo', 'analytics'); fs.mkdirSync(dir, { recursive: true });
  const data = { v: 1, from: FROM, to: TO, generatedAt: new Date().toISOString(), channels: [] };
  for (const k of KEYS) {
    if (!fs.existsSync(path.join(__dirname, 'secrets', `token-${k}.json`))) { data.channels.push({ key: k, error: 'no token' }); continue; }
    try { data.channels.push(await channel(k)); } catch (e) { data.channels.push({ key: k, error: (e?.response?.data?.error?.message || e.message || '').slice(0, 200) }); }
  }
  fs.writeFileSync(path.join(dir, `vocab-${TO}.json`), JSON.stringify(data, null, 1) + '\n');
  console.log(`wrote seo/analytics/vocab-${TO}.json (${data.channels.map((c) => `${c.key}:${c.videos ? c.videos.length : 'err'}`).join(' ')})`);
})().catch((e) => { console.error(e.message); process.exit(1); });
