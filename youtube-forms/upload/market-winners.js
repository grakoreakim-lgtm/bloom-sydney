#!/usr/bin/env node
// Once a week: which videos of OTHER channels did 2x+ their own channel's usual views (owner 2026-12-27).
//
//   node upload/market-winners.js --rss --stdout      # free check on a PC: public feeds only, no token, saves nothing
//
// weekly-analytics.js calls refreshMarket(). Read-only and public data only. The channel list, topics and every result
// stay in the PRIVATE ops repo (seo/market/): never put channel names or numbers in this public repo or its logs.
// Cheap on purpose: channel → its "videos" (UULF…) and "Shorts" (UUSH…) lists → videos.list, about 4 quota units per
// channel; never search.list. Without quota it reads the public feeds instead (latest 15 per list).
// "Usual" = median views of videos at least matureDays old, long videos and Shorts apart. A winner is a topic to look
// at, not proof that its title or style caused the views, and other people's titles or scripts are never copied.

const fs = require('fs');
const path = require('path');
const { isQuota } = require('./exit-lines');

const DAY = 864e5;
const KINDS = { long: 'UULF', short: 'UUSH' };
const NO_TOPIC = '주제는 검토 때 정함';

function median(xs) {
  const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
}

const unescapeXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

function parseFeed(xml) {
  return [...String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const g = (re) => (re.exec(e) || [])[1], views = g(/<media:statistics views="(\d+)"/);
    return { id: g(/<yt:videoId>([^<]+)/), title: unescapeXml(g(/<title>([^<]*)/) || ''), published: g(/<published>([^<]+)/), views: views === undefined ? null : Number(views) };
  }).filter((v) => v.id && v.published);
}

async function fromFeed(playlistId, get = fetch) {
  const r = await get(`https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistId}`);
  if (r.status === 404) return [];                      // the channel has no videos of this kind
  if (!r.ok) throw new Error(`feed ${r.status}`);
  return parseFeed(await r.text());
}

async function fromApi(yt, playlistId) {
  const ids = ((await yt.playlistItems.list({ part: ['contentDetails'], playlistId, maxResults: 50 })).data.items || []).map((i) => i.contentDetails.videoId);
  if (!ids.length) return [];
  const items = (await yt.videos.list({ part: ['snippet', 'statistics'], id: ids })).data.items || [];
  return items.filter((v) => (v.snippet.liveBroadcastContent || 'none') === 'none')
    .map((v) => ({ id: v.id, title: v.snippet.title, published: v.snippet.publishedAt, views: v.statistics?.viewCount === undefined ? null : Number(v.statistics.viewCount) }));
}

/* one channel × one kind → { median, counted, winners, building } or { skipped } */
function rank(videos, { now, minRatio, minVideos, matureDays, windowDays, minViews, adSuspectRatio }) {
  const vs = videos.filter((v) => v.views !== null).map((v) => ({ ...v, ageDays: Math.floor((now - Date.parse(v.published)) / DAY) })).filter((v) => v.ageDays <= windowDays);
  const mature = vs.filter((v) => v.ageDays >= matureDays), mid = median(mature.map((v) => v.views));
  if (mature.length < minVideos) return { skipped: 'too few videos', counted: mature.length };
  if (!mid) return { skipped: 'median is 0', counted: mature.length };
  const shape = (v) => ({ id: v.id, title: v.title, url: `https://www.youtube.com/watch?v=${v.id}`, published: v.published.slice(0, 10), ageDays: v.ageDays, views: v.views, ratio: Math.round((v.views / mid) * 10) / 10, adSuspect: v.views / mid >= adSuspectRatio });
  const above = (list) => list.filter((v) => v.views / mid >= minRatio && v.views >= minViews).sort((a, b) => b.views - a.views).map(shape);
  return { median: Math.round(mid), counted: mature.length, winners: above(mature), building: above(vs.filter((v) => v.ageDays < matureDays)) };
}

function topicOf(title, topics, group) {
  const t = (topics || []).find((x) => (!x.group || x.group === group) && new RegExp(x.match, 'i').test(title));
  return { topic: t ? t.topic : NO_TOPIC, idea: t ? t.idea || null : null };
}

/* read every channel and rank it. previousIds: Set of last result's winners, or null on the first run */
async function collect(config, { yt = null, now = Date.now(), previousIds = null, get = fetch } = {}) {
  let api = yt, quotaOut = false;
  const out = { v: 1, date: new Date(now + 8 * 36e5).toISOString().slice(0, 10), generatedAt: new Date(now).toISOString(), groups: [], notes: [] };
  for (const [key, g] of Object.entries(config.groups)) {
    const rule = { now, minRatio: 2, minVideos: 4, matureDays: 7, adSuspectRatio: 20, windowDays: 365, minViews: 0 };
    for (const k of Object.keys(rule)) if (k !== 'now') rule[k] = g[k] ?? config[k] ?? rule[k];
    const group = { key, label: g.label, for: g.for, channelsRead: 0, listsRanked: 0, sources: { api: 0, feed: 0 }, winners: [], building: [] };
    /* channels are read side by side; results are merged in list order */
    const readChannel = async (c) => {
      const got = { channelsRead: 0, listsRanked: 0, sources: [], winners: [], building: [], notes: [] };
      for (const [kind, prefix] of Object.entries(KINDS)) {
        const list = prefix + c.id.slice(2);
        let videos = null, source = 'feed';
        if (api) {
          try { videos = await fromApi(api, list); source = 'api'; }
          catch (e) { if (isQuota(e)) { api = null; quotaOut = true; } }
        }
        if (!videos) {
          try { videos = await fromFeed(list, get); }
          catch (e) { got.notes.push(`${c.name} ${kind}: ${String(e.message).slice(0, 80)}`); continue; }
        }
        got.channelsRead = 1; got.sources.push(source);
        const r = rank(videos, rule);
        if (r.skipped) continue;
        got.listsRanked++;
        for (const where of ['winners', 'building']) {
          got[where].push(...r[where].map((v) => ({ channel: c.name, kind, channelMedian: r.median, channelVideos: r.counted, ...v, isNew: previousIds ? !previousIds.has(v.id) : null, ...topicOf(v.title, config.topics, key) })));
        }
      }
      return got;
    };
    for (const got of await Promise.all(g.channels.map(readChannel))) {
      group.channelsRead += got.channelsRead; group.listsRanked += got.listsRanked;
      for (const s of got.sources) group.sources[s]++;
      group.winners.push(...got.winners); group.building.push(...got.building); out.notes.push(...got.notes);
    }
    for (const where of ['winners', 'building']) group[where].sort((a, b) => b.ratio - a.ratio);
    /* the same topic winning on several channels says more than one big number */
    const tally = {};
    for (const w of group.winners.filter((x) => x.topic !== NO_TOPIC && !x.adSuspect)) {
      const t = (tally[w.topic] = tally[w.topic] || { topic: w.topic, idea: w.idea, videos: 0, channels: new Set() });
      t.videos++; t.channels.add(w.channel);
    }
    group.topics = Object.values(tally).map((t) => ({ ...t, channels: t.channels.size })).sort((a, b) => b.channels - a.channels || b.videos - a.videos);
    out.groups.push(group);
  }
  if (quotaOut) out.notes.push('quota used up: public feeds (latest 15) used instead');
  return out;
}

function line(w) {
  const tags = [w.isNew ? '새로 나옴' : null, w.adSuspect ? '광고 조회일 수 있음' : null].filter(Boolean);
  return `- ${w.ratio}배 · ${w.kind === 'short' ? '쇼츠' : '본편'} · ${w.channel} · [${w.title.replace(/[[\]|]/g, ' ').slice(0, 90)}](${w.url}) · 조회 ${w.views} (그 채널 보통 ${w.channelMedian}, 영상 ${w.channelVideos}개 기준) · ${w.published}${tags.length ? ` · ${tags.join(' · ')}` : ''}\n  - 우리 주제: ${w.topic}${w.idea ? ` — ${w.idea}` : ''}`;
}

/* short list: possible ad views last, at most 3 per channel so one channel cannot fill it */
function shortList(list, max) {
  const n = {};
  return [...list.filter((w) => !w.adSuspect), ...list.filter((w) => w.adSuspect)].filter((w) => (n[w.channel] = (n[w.channel] || 0) + 1) <= 3).slice(0, max);
}

function marketMarkdown(m, max = 10) {
  const out = [`## 다른 채널에서 평소보다 잘된 영상 (${m.date})`, '', '_그 채널의 보통 조회수(가운데 값)보다 2배 이상인 영상입니다. 제목이나 모양이 이유라는 뜻은 아닙니다. 주제만 참고하고 제목·대본은 베끼지 않습니다._', ''];
  for (const g of m.groups) {
    out.push(`### ${g.label} (채널 ${g.channelsRead}개를 읽음)`);
    if (g.topics.length) out.push(`- 여러 번 나온 주제: ${g.topics.slice(0, 5).map((t) => `${t.topic} (채널 ${t.channels}개, 영상 ${t.videos}개)`).join(' · ')}`);
    out.push(...(g.winners.length ? shortList(g.winners, max).map(line) : ['- 이번에는 없음']));
    if (g.building.length) out.push('', '올린 지 7일이 안 되어 아직 쌓이는 중:', ...shortList(g.building, 5).map(line));
    out.push('');
  }
  return out;
}

function latest(dir) {
  const f = fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => /^\d{4}-\d\d-\d\d\.json$/.test(x)).sort().pop() : null;
  return f ? JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) : null;
}

/* newest result; read again only when it is 6+ days old (or force), and never when readNew is false. Returns null when there is no channel list. */
async function refreshMarket(dir, { yt, force = false, readNew = true, now = Date.now(), get = fetch } = {}) {
  const cfgFile = path.join(dir, 'channels.json');
  if (!fs.existsSync(cfgFile)) return null;
  const last = latest(dir);
  if (last && !force && now - Date.parse(last.generatedAt) < 6 * DAY) return { ...last, refreshed: false };
  if (!readNew) return last ? { ...last, refreshed: false } : null;   // --stats-only: never spend quota on the other channels
  const previousIds = last ? new Set(last.groups.flatMap((g) => [...g.winners, ...g.building].map((w) => w.id))) : null;
  const m = await collect(JSON.parse(fs.readFileSync(cfgFile, 'utf8')), { yt, now, previousIds, get });
  if (!m.groups.some((g) => g.channelsRead)) return last ? { ...last, refreshed: false } : null;   // nothing could be read: keep the old one
  fs.writeFileSync(path.join(dir, `${m.date}.json`), JSON.stringify(m, null, 1) + '\n');
  fs.writeFileSync(path.join(dir, `${m.date}.md`), marketMarkdown(m, 40).join('\n') + '\n');
  return { ...m, refreshed: true };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (!argv.includes('--rss') || !argv.includes('--stdout') || process.env.GITHUB_ACTIONS) { console.error('use: node upload/market-winners.js --rss --stdout [--config <channels.json>] (PC only)'); process.exit(1); }
  const i = argv.indexOf('--config');
  const file = i >= 0 ? argv[i + 1] : path.join(__dirname, '..', 'seo', 'market', 'channels.json');
  collect(JSON.parse(fs.readFileSync(file, 'utf8'))).then((m) => console.log(argv.includes('--json') ? JSON.stringify(m) : [...marketMarkdown(m, 30), ...m.notes].join('\n')));
}

module.exports = { median, parseFeed, rank, topicOf, collect, marketMarkdown, shortList, refreshMarket, NO_TOPIC };
