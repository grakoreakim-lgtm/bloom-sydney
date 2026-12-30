#!/usr/bin/env node
// Weekly channel numbers for the Monday data review (owner-approved 2026-12-05, the same loop Wren and Mockday use).
//
//   node upload/weekly-analytics.js --config upload/config.ci.json            # writes seo/analytics/<to>.json + .md
//   node upload/weekly-analytics.js --config upload/config.ci.json --stdout   # also prints the Korean summary
//   … --ops ../_ops      # private ops repo: explainer timelines for "what was said when viewers left" (exit-lines.js)
//   … --market-now       # read the other channels again even if the last result is under 6 days old (market-winners.js)
//
// Read-only: YouTube Data API (video titles, length, publish date), YouTube Analytics API (views, watch time,
// average % viewed, subscribers, likes/comments/shares, traffic sources, countries, audience retention) and, when
// seo-review.js has already created the reach job, the YouTube Reporting API (thumbnail impressions + CTR). It never
// creates a reporting job, never edits a video and never posts anything.
//
// Window: the 7 days ending 2 days ago (analytics lag), compared with the 7 days before. Channels: every token suffix
// in cfg.channels plus every cfg.channelIds key with a non-empty id, as long as upload/secrets/token-<ch>.json exists.
// The JSON is read by the Monday cloud review (it proposes the next videos, hooks and title tests from it).

const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const { authorize } = require('./auth');
const { exitWindows, addExitLines, exitMarkdown } = require('./exit-lines');
const { refreshMarket, marketMarkdown, shortList } = require('./market-winners');

const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, 'config.ci.json'), 'utf8'));

const DAY = 864e5;
const day = (d) => d.toISOString().slice(0, 10);
const end = new Date(Date.now() - 2 * DAY);
const start = new Date(end.getTime() - 6 * DAY);
const prevEnd = new Date(start.getTime() - DAY);
const prevStart = new Date(prevEnd.getTime() - 6 * DAY);
const r1 = (x) => (x == null || !Number.isFinite(Number(x)) ? null : Math.round(Number(x) * 10) / 10);

/* ISO 8601 duration (PT1M5S) → seconds */
function seconds(iso) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
  return m ? (Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0)) : null;
}

function channelKeys() {
  const keys = new Set(Object.values(cfg.channels || { ko: 'ko', en: 'en' }));
  for (const [k, id] of Object.entries(cfg.channelIds || {})) if (!k.startsWith('_') && id) keys.add(k);
  return [...keys].filter((k) => fs.existsSync(path.join(__dirname, 'secrets', `token-${k}.json`)));
}

const TOTALS = 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares';
async function totals(ya, from, to) {
  const r = await ya.reports.query({ ids: 'channel==MINE', startDate: day(from), endDate: day(to), metrics: TOTALS });
  const row = (r.data.rows || [])[0] || [];
  const out = {};
  TOTALS.split(',').forEach((m, i) => { out[m] = r1(row[i] ?? 0); });
  return out;
}

async function byDimension(ya, dimension, metrics, max = 10) {
  const r = await ya.reports.query({ ids: 'channel==MINE', startDate: day(start), endDate: day(end), metrics, dimensions: dimension, sort: `-${metrics.split(',')[0]}`, maxResults: max });
  const names = metrics.split(',');
  return (r.data.rows || []).map((row) => ({ [dimension]: row[0], ...Object.fromEntries(names.map((m, i) => [m, r1(row[i + 1])])) }));
}

/* where viewers leave: audience watch ratio at 5/25/50/75/95% of the video, and the steepest 5%-step drop */
async function retention(ya, videoId, secs) {
  const r = await ya.reports.query({ ids: 'channel==MINE', startDate: day(prevStart), endDate: day(end), metrics: 'audienceWatchRatio', dimensions: 'elapsedVideoTimeRatio', filters: `video==${videoId}` });
  const pts = (r.data.rows || []).map(([t, w]) => [Number(t), Number(w)]);
  if (pts.length < 5) return null;
  const at = (x) => { const p = pts.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)); return Math.round(p[1] * 100) / 100; };
  let drop = { at: null, by: 0 };
  for (let i = 5; i < pts.length; i += 5) {
    const d = pts[i - 5][1] - pts[i][1];
    if (d > drop.by) drop = { at: Math.round(pts[i - 5][0] * 100), by: Math.round(d * 100) / 100 };
  }
  return { p5: at(0.05), p25: at(0.25), p50: at(0.5), p75: at(0.75), p95: at(0.95), steepestDropAtPct: drop.at, steepestDrop: drop.by, exits: exitWindows(pts, secs) };
}

/* impressions + CTR, only from a reach job seo-review.js already made (never creates one) */
async function reach(auth) {
  const yr = google.youtubereporting({ version: 'v1', auth });
  const out = {};
  try {
    const job = ((await yr.jobs.list({})).data.jobs || []).find((j) => /^channel_reach_(basic|combined)_a1$/.test(j.reportTypeId));
    if (!job) return { note: 'no reach job yet (seo-review.js creates it)' };
    const reports = (await yr.jobs.reports.list({ jobId: job.id, startTimeAtOrAfter: start.toISOString() })).data.reports || [];
    for (const rep of reports) {
      const csv = String((await auth.request({ url: rep.downloadUrl, responseType: 'text' })).data).trim().split('\n');
      const cols = csv[0].split(','), iv = cols.indexOf('video_id'), ii = cols.indexOf('video_thumbnail_impressions'), ic = cols.indexOf('video_thumbnail_impressions_ctr');
      if (iv < 0 || ii < 0) continue;
      for (const line of csv.slice(1)) {
        const c = line.split(','), imp = Number(c[ii]) || 0;
        const o = (out[c[iv]] = out[c[iv]] || { impressions: 0, clicks: 0 });
        o.impressions += imp; o.clicks += imp * (Number(c[ic]) || 0);
      }
    }
    return { videos: out };
  } catch (e) { return { note: `reach unavailable: ${(e?.response?.data?.error?.message || e.message || '').slice(0, 160)}` }; }
}

/* the newest saved file before `before` in which this channel was read: its title, subscribers and video titles */
function lastKnown(dir, key, before) {
  let files = []; try { files = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.slice(0, 10) < before).sort().reverse(); } catch (e) { return null; }
  for (const f of files.slice(0, 30)) {
    let c; try { c = (JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).channels || []).find((x) => x.key === key && !x.error && !x.dataApiNote); } catch (e) { continue; }
    if (!c) continue;
    const meta = {};
    for (const v of [...(c.videos || []), ...(c.newThisWeek || [])]) if (v.id && v.title) meta[v.id] = { title: v.title, published: v.published || null, seconds: v.seconds ?? null, short: !!v.short, public: true };
    return { file: f, title: c.title, channelId: c.channelId, subscribers: c.subscribers, publicVideos: c.publicVideos, meta };
  }
  return null;
}
module.exports = { lastKnown };

const clients = {};   // channel key → Data API client, reused for captions and the other channels (never written out)
async function channel(key) {
  const auth = await authorize(key);
  const yt = clients[key] = google.youtube({ version: 'v3', auth });
  const ya = google.youtubeAnalytics({ version: 'v2', auth });
  /* The Data API (titles, subscribers) and the Analytics API (the numbers) have separate quotas. When the Data API refuses
     (the shared 10,000 units are used up: every channel but two was blank from 12-26 to 12-30), the Analytics numbers are
     still saved, with the titles and subscriber count of the last saved file (owner 2026-12-31, ops OWNER-RULES §84). */
  let ch = null, dataApiNote = null;
  try { ch = (await yt.channels.list({ part: ['snippet', 'statistics', 'contentDetails'], mine: true })).data.items?.[0]; }
  catch (e) { dataApiNote = `titles and subscribers are from the last saved file: ${(e?.response?.data?.error?.message || e.message || '').slice(0, 120)}`; }
  if (!ch && !dataApiNote) throw new Error('no channel for this token');
  const last = ch ? null : lastKnown(path.join(ROOT, 'seo', 'analytics'), key, day(end));

  const week = await totals(ya, start, end);
  const prev = await totals(ya, prevStart, prevEnd);
  const traffic = await byDimension(ya, 'insightTrafficSourceType', 'views,estimatedMinutesWatched', 12);
  const countries = await byDimension(ya, 'country', 'views,estimatedMinutesWatched', 8);
  const vr = await ya.reports.query({ ids: 'channel==MINE', startDate: day(start), endDate: day(end), metrics: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained', dimensions: 'video', sort: '-views', maxResults: 50 });
  const rows = vr.data.rows || [];

  /* every upload's title, length and date (also catches this week's uploads with no views yet) */
  const ids = []; let pageToken;
  const meta = {};
  if (ch) try {
  do {
    const r = await yt.playlistItems.list({ part: ['contentDetails'], playlistId: ch.contentDetails.relatedPlaylists.uploads, maxResults: 50, pageToken });
    ids.push(...(r.data.items || []).map((i) => i.contentDetails.videoId)); pageToken = r.data.nextPageToken;
  } while (pageToken && ids.length < 300);
  for (let i = 0; i < ids.length; i += 50) {
    const r = await yt.videos.list({ part: ['snippet', 'contentDetails', 'status', 'statistics'], id: ids.slice(i, i + 50) });
    for (const v of r.data.items || []) {
      const secs = seconds(v.contentDetails.duration);
      meta[v.id] = { title: v.snippet.title, published: v.snippet.publishedAt.slice(0, 10), seconds: secs, short: secs !== null && secs <= 180 && /#shorts/i.test(`${v.snippet.title} ${v.snippet.description || ''}`) || (secs !== null && secs <= 60), public: v.status.privacyStatus === 'public', lifetimeViews: Number(v.statistics.viewCount || 0) };
    }
  }
  } catch (e) { dataApiNote = `video titles are partly from the last saved file: ${(e?.response?.data?.error?.message || e.message || '').slice(0, 120)}`; }
  if (dataApiNote) for (const [id, m] of Object.entries((last || lastKnown(path.join(ROOT, 'seo', 'analytics'), key, day(end)) || {}).meta || {})) if (!meta[id]) meta[id] = m;
  const rc = await reach(auth);
  const videos = rows.map(([id, views, mins, avgDur, avgPct, likes, comments, shares, subs]) => {
    const m = meta[id] || {}, re = rc.videos && rc.videos[id];
    return { id, title: m.title || null, published: m.published || null, seconds: m.seconds ?? null, short: !!m.short, views, minutes: r1(mins), avgViewSeconds: r1(avgDur), avgViewPct: r1(avgPct), likes, comments, shares, subscribersGained: subs, impressions: re ? Math.round(re.impressions) : null, ctrPct: re && re.impressions ? r1((re.clicks / re.impressions) * 100) : null };
  });
  for (const v of videos.filter((x) => x.views >= 30).slice(0, 8)) {
    try { v.retention = await retention(ya, v.id, v.seconds); } catch (e) { v.retention = null; }
  }
  const newThisWeek = Object.entries(meta).filter(([, m]) => m.public && m.published >= day(start)).map(([id, m]) => ({ id, title: m.title, published: m.published, short: m.short, views: (videos.find((v) => v.id === id) || {}).views || 0 }));
  return {
    key, title: ch ? ch.snippet.title : (last && last.title) || key, channelId: ch ? ch.id : (last && last.channelId) || null,
    subscribers: ch ? Number(ch.statistics.subscriberCount || 0) : (last ? last.subscribers : null),
    publicVideos: ch && !dataApiNote ? Object.values(meta).filter((m) => m.public).length : (last ? last.publicVideos : null),
    week, prev, traffic, countries, videos, newThisWeek, reachNote: rc.note || null, ...(dataApiNote ? { dataApiNote } : {})
  };
}

const KO_TRAFFIC = { SHORTS: '쇼츠 피드', YT_SEARCH: '유튜브 검색', RELATED_VIDEO: '추천 영상', BROWSE: '홈·탐색', EXT_URL: '외부 링크', SUBSCRIBER: '구독 피드', PLAYLIST: '재생목록', NO_LINK_OTHER: '기타(직접)', YT_CHANNEL: '채널 페이지', NOTIFICATION: '알림', END_SCREEN: '최종 화면', ANNOTATION: '카드', YT_OTHER_PAGE: '유튜브 기타' };
const change = (a, b) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}%` : '–');

function markdown(data) {
  const out = [`# 유튜브 주간 숫자 ${data.week.from} ~ ${data.week.to}`, '', '_분석 데이터는 이틀 늦게 들어와서, 오늘 기준 이틀 전까지의 7일입니다. 아래 데이터 묶음(JSON)은 월요일 자동 점검 작업이 읽습니다._', ''];
  for (const c of data.channels) {
    if (c.error) { out.push(`## ${c.key}`, `- 읽지 못함: ${c.error}`, ''); continue; }
    const w = c.week, p = c.prev;
    out.push(`## ${c.title}`, `- 조회 ${w.views} (지난주 ${p.views}, ${change(w.views, p.views)}) · 시청 ${Math.round(w.estimatedMinutesWatched / 60)}시간 · 평균 시청 비율 ${w.averageViewPercentage}%`,
      `- 구독 +${w.subscribersGained} / −${w.subscribersLost} (전체 ${c.subscribers}) · 좋아요 ${w.likes} · 댓글 ${w.comments} · 공유 ${w.shares}`,
      `- 들어온 길: ${c.traffic.slice(0, 4).map((t) => `${KO_TRAFFIC[t.insightTrafficSourceType] || t.insightTrafficSourceType} ${t.views}`).join(' · ') || '없음'}`,
      `- 이번 주 새 영상 ${c.newThisWeek.length}개`, '', '| 영상 | 조회 | 평균 시청% | 노출 | 클릭률 |', '|---|---:|---:|---:|---:|');
    for (const v of c.videos.slice(0, 10)) out.push(`| ${String(v.title || v.id).replace(/\|/g, '/').slice(0, 60)}${v.short ? ' (쇼츠)' : ''} | ${v.views} | ${v.avgViewPct ?? '–'} | ${v.impressions ?? '–'} | ${v.ctrPct == null ? '–' : v.ctrPct + '%'} |`);
    out.push('', ...exitMarkdown(c.videos));
  }
  if (data.marketWinners) out.push(...marketMarkdown(data.marketWinners));
  out.push('```json', 'YT-INSIGHTS-JSON-BEGIN', JSON.stringify(data), 'YT-INSIGHTS-JSON-END', '```', '');
  return out.join('\n');
}

(async () => {
  const data = { v: 1, week: { from: day(start), to: day(end), prevFrom: day(prevStart), prevTo: day(prevEnd) }, generatedAt: new Date().toISOString(), channels: [] };
  const keys = channelKeys();
  for (const k of keys) {
    try { data.channels.push(await channel(k)); }
    catch (e) { data.channels.push({ key: k, error: (e?.response?.data?.error?.message || e.message || String(e)).slice(0, 200) }); }
  }
  /* both extras are optional: if one fails, the channel numbers above are still saved */
  let extra = '';
  try {
    const jobs = data.channels.filter((c) => !c.error).map((c) => ({ yt: clients[c.key], lang: (cfg.channelLang || {})[c.key] || c.key.replace(/^md/, ''), videos: c.videos }));
    const n = await addExitLines(jobs, { opsDir: opt('ops'), dir: path.join(ROOT, 'seo', 'transcripts') });
    extra += `; exit lines: ${n.videos} videos (${n.timeline} timeline, ${n.saved} saved, ${n.captions} captions, ${n.none} without lines)`;
  } catch (e) { extra += '; exit lines failed'; data.exitLinesError = String(e.message).slice(0, 200); }
  try {
    const m = await refreshMarket(path.join(ROOT, 'seo', 'market'), { yt: Object.values(clients)[0] || null, force: argv.includes('--market-now') });
    if (m) {
      data.marketWinners = { ...m, groups: m.groups.map((g) => ({ ...g, winners: shortList(g.winners, 15), building: shortList(g.building, 5) })) };
      extra += `; other channels: ${m.refreshed ? 'read' : 'kept last result'}, ${m.groups.reduce((a, g) => a + g.winners.length, 0)} winners`;
    }
  } catch (e) { extra += '; other channels failed'; data.marketError = String(e.message).slice(0, 200); }
  const dir = path.join(ROOT, 'seo', 'analytics');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${data.week.to}.json`), JSON.stringify(data, null, 1) + '\n');
  const md = markdown(data);
  fs.writeFileSync(path.join(dir, `${data.week.to}.md`), md);
  console.log(argv.includes('--stdout') ? md : `wrote seo/analytics/${data.week.to}.json (${data.channels.length} channels: ${keys.join(', ') || 'none'})${extra}`);
  if (keys.length && data.channels.every((c) => c.error)) process.exitCode = 1;
})();
