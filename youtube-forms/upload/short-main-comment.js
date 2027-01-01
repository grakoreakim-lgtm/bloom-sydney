#!/usr/bin/env node
// Under every public Short: a comment with its full video's title and address, nothing else (owner approved 2026-12-29).
//   node upload/short-main-comment.js [--limit 30] [--channel ko] [--ledger <explainer/ledger.json>] [--gap 15]
//   … --dry      print only   ·   --test   check the texts and pairs, no network
//   … --pairs    only add the explainer (Wren / Mockday) pairs of --ledger to plan/shorts.json, no network
//   … --found mdko,mdja,mdzh   only add pairs read from those channels' own Shorts: a vocab Short's description starts with
//                "▶ …: https://youtu.be/<full video>" (vocab-comic.js writes it). Shorts uploaded outside the daily publisher
//                (the 2026-12-25 batch) had no pair, so no related video and no comment. Read-only on YouTube, 1–2 units per 50 videos.
// Pairs: plan/shorts.json (a phrase Short's lesson is phraseMain, not the funnel video in main), plan/series.json overrides,
// and the explainer ledger (<slug>-short → <slug>). A Short without a pair is left alone: never guess one.
// Safe to run again: a Short whose comments by us already hold the full video's address is skipped. On Wren / Mockday the
// first comment (first-comment.js, link tag "ytc-") is there already: the two lines are put on top of it, the rest stays.
// Private, made-for-kids and comments-off Shorts are skipped, and so is a full video that is not public or on another channel.
// Links in Shorts comments cannot be clicked; the clickable way is "Related video" (link-shorts-pc.js, plan/shorts.json).
// Slowly on purpose (30 a day, a pause between two): many alike comments at once look like spam to YouTube.
// Quota: 50 units per comment or edit, 1 per Short looked at.
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const ROOT = path.join(__dirname, '..');
const SHORTS = path.join(ROOT, 'plan', 'shorts.json');
const KO = ['ko', 'mdko'];
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (d !== undefined && e.code === 'ENOENT') return d; throw e; } };

// "여행 일본어 3편 · 전철 | 한글 발음으로 …" → the part before the bar; vocab titles keep "exam Unit n | topic"
function mainTitle(channel, title) {
  const parts = title.replace(/\s*#shorts\b/ig, '').split(' | ').map((s) => s.trim());
  return parts.slice(0, channel === 'mdko' ? 2 : 1).join(' | ');
}
const lines = (channel, main) => `▶️ ${KO.includes(channel) ? '이 쇼츠의 본편' : 'Full video'}: ${mainTitle(channel, main.title)}\nhttps://youtu.be/${main.id}`;

// explainer ledger: { videos: [{ slug, youtubeId, channel, mode: main|short, uploaded, madeForKids }] }
function ledgerPairs(ledger) {
  const mains = new Map(ledger.videos.filter((v) => v.mode === 'main').map((v) => [`${v.channel}/${v.episode}`, v.youtubeId]));
  const out = {};
  for (const v of ledger.videos) if (v.mode === 'short' && !v.madeForKids && mains.has(`${v.channel}/${v.episode}`))
    out[v.youtubeId] = { main: mains.get(`${v.channel}/${v.episode}`), channel: v.channel, lang: 'en', form: `explainer:${v.episode}`, date: v.uploaded };
  return out;
}
function allPairs(map, overrides, ledger) {
  const out = new Map();
  for (const [id, s] of Object.entries(map)) if (s.phraseMain || s.main) out.set(id, { channel: s.channel, main: s.phraseMain || s.main });
  for (const [id, s] of Object.entries(overrides || {})) if (s.main && !out.has(id)) out.set(id, { channel: s.channel || 'ko', main: s.main });
  for (const [id, s] of Object.entries(ledger ? ledgerPairs(ledger) : {})) if (!out.has(id)) out.set(id, { channel: s.channel, main: s.main });
  return out;
}
const loadPairs = () => allPairs(read(SHORTS), read(path.join(ROOT, 'plan', 'series.json'), {}).overrides, opt('ledger') ? read(opt('ledger')) : null);

// what to do under one Short, from our own comments there: skip | edit (Wren / Mockday first comment) | other | post
function decide(mine, mainId) {
  if (mine.some((c) => c.text.includes(mainId))) return { do: 'had' };
  const first = mine.find((c) => /src=ytc-/.test(c.text));
  if (first) return { do: 'edit', comment: first };
  return mine.length ? { do: 'other' } : { do: 'post' };
}

function test() {
  const assert = require('assert');
  assert.equal(lines('ko', { id: 'VYMbUboH4ag', title: '여행 일본어 3편 · 일본 전철·택시 일본어 8문장 | 한글 발음으로 따라 말하기 (여행 회화)' }), '▶️ 이 쇼츠의 본편: 여행 일본어 3편 · 일본 전철·택시 일본어 8문장\nhttps://youtu.be/VYMbUboH4ag');
  assert.equal(lines('mdko', { id: 'aUM9a-qILfA', title: '아이엘츠(IELTS) 빈출어휘 Unit 7 | 탄소 배출 규제 | 상황 보고 뉘앙스로 외우기' }), '▶️ 이 쇼츠의 본편: 아이엘츠(IELTS) 빈출어휘 Unit 7 | 탄소 배출 규제\nhttps://youtu.be/aUM9a-qILfA');
  assert.equal(lines('wren', { id: 'dls_xyMxEfQ', title: 'OC Maths Trap #8: Which Row Has 40 Seats?' }), '▶️ Full video: OC Maths Trap #8: Which Row Has 40 Seats?\nhttps://youtu.be/dls_xyMxEfQ');
  const L = { videos: [{ youtubeId: 'm', channel: 'wren', episode: 'e', mode: 'main' }, { youtubeId: 's', channel: 'wren', episode: 'e', mode: 'short', uploaded: 'd' }, { youtubeId: 'q', channel: 'wren', episode: 'only', mode: 'short' }] };
  const p = allPairs({ a: { channel: 'ko', main: 'funnel', phraseMain: 'lesson' }, b: { channel: 'ko', main: 'x' } }, { c: { main: 'y' } }, L);
  assert.deepEqual([...p].map(([k, v]) => `${k}:${v.channel}:${v.main}`), ['a:ko:lesson', 'b:ko:x', 'c:ko:y', 's:wren:m']);
  assert.equal(decide([], 'm').do, 'post'); assert.equal(decide([{ text: 'https://youtu.be/m' }], 'm').do, 'had');
  assert.equal(decide([{ text: 'x src=ytc-1' }], 'm').do, 'edit'); assert.equal(decide([{ text: 'hello' }], 'm').do, 'other');
  const V = [{ id: 'mainmainmai', description: 'x', duration: 'PT8M2S' }, { id: 'shortshort1', description: '▶ 단어 12개 전체는 본편에서 ▶: https://youtu.be/mainmainmai\n\nword', duration: 'PT31S', date: '2027-01-01' },
    { id: 'shortshort2', description: '🔔 구독\n▶ x: https://youtu.be/mainmainmai', duration: 'PT31S' }, { id: 'shortshort3', description: '▶ x: https://youtu.be/otherchanne', duration: 'PT31S' },
    { id: 'longlonglon', description: '▶ x: https://youtu.be/mainmainmai', duration: 'PT3M' }, { id: 'shortshort4', description: '▶ x: https://youtu.be/shortshort1', duration: 'PT20S' }, { id: 'shortshort5', description: '▶ x: https://youtu.be/mainmainmai', duration: 'PT20S' }];
  assert.deepEqual(foundPairs(V, { shortshort5: {} }, 'mdko'), { shortshort1: { main: 'mainmainmai', channel: 'mdko', lang: 'ko', form: 'found:description', date: '2027-01-01' } });
  assert.equal(seconds('PT1M3S'), 63); assert.equal(seconds('P0D'), Infinity);
  const all = loadPairs(); assert(all.size > 0); for (const [id, v] of all) assert(/^[\w-]{11}$/.test(id) && /^[\w-]{11}$/.test(v.main) && v.channel, id);
  console.log(`texts and pairs ok (${all.size} pairs)`);
}

// PT1M3S → 63
const seconds = (iso) => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : Infinity; };
const LANG_OF = { mdko: 'ko', mdja: 'ja', mdzh: 'zh' };
// videos: the channel's own uploads [{ id, description, duration (ISO 8601), date }] → pairs that plan/shorts.json lacks.
// Only a Short (≤ 61 s) whose FIRST description line is our own "▶ …: https://youtu.be/<id>" and whose target is another,
// longer video of the same channel: anything else is left alone (never guess a pair).
function foundPairs(videos, map, channel) {
  const byId = new Map(videos.map((v) => [v.id, v])), out = {};
  for (const v of videos) {
    if (map[v.id] || seconds(v.duration) > 61) continue;
    const main = /^▶[^\n]*https:\/\/youtu\.be\/([\w-]{11})\s*(?:\n|$)/.exec(v.description || '')?.[1], m = main && byId.get(main);
    if (!m || main === v.id || seconds(m.duration) <= 61) continue;
    out[v.id] = { main, channel, lang: LANG_OF[channel] || 'ko', form: 'found:description', date: v.date };
  }
  return out;
}
async function writeFound() {
  const { google } = require('googleapis'); const { authorize } = require('./auth');
  const cfg = read(opt('config', path.join(__dirname, 'config.ci.json'))), map = read(SHORTS); let n = 0, failed = 0;
  for (const channel of String(opt('found')).split(',').filter(Boolean)) {
    try {
      if (!fs.existsSync(path.join(__dirname, 'secrets', `token-${channel}.json`))) throw new Error('no token');
      const yt = google.youtube({ version: 'v3', auth: await authorize(channel) }), mine = cfg.channelIds[channel];
      const me = (await yt.channels.list({ part: ['id'], mine: true })).data.items?.[0]?.id;
      if (!me || me !== mine) throw new Error(`token belongs to ${me}, not ${mine}`);
      const ids = []; let pageToken;
      do { const r = (await yt.playlistItems.list({ part: ['contentDetails'], playlistId: `UU${mine.slice(2)}`, maxResults: 50, pageToken })).data; ids.push(...(r.items || []).map((i) => i.contentDetails.videoId)); pageToken = r.nextPageToken; } while (pageToken && ids.length < 1000);
      const videos = [];
      for (let i = 0; i < ids.length; i += 50) for (const v of (await yt.videos.list({ part: ['snippet', 'contentDetails', 'status'], id: ids.slice(i, i + 50) })).data.items || [])
        videos.push({ id: v.id, description: v.snippet.description, duration: v.contentDetails.duration, date: (v.status.publishAt || v.snippet.publishedAt || '').slice(0, 10) });
      const found = foundPairs(videos, map, channel); Object.assign(map, found); n += Object.keys(found).length;
      console.log(`${channel}: ${videos.length} videos read, ${Object.keys(found).length} pair(s) found in descriptions`);
    } catch (e) { failed++; console.log(`✖ ${channel}: ${String(e.message || e).split('\n')[0]}`); }
  }
  if (n) fs.writeFileSync(SHORTS, JSON.stringify(map, null, 1) + '\n');
  console.log(`plan/shorts.json: ${n} pair(s) added from descriptions`);
  if (failed) process.exitCode = 1;
}

function writePairs() {
  const map = read(SHORTS); let n = 0;
  for (const [id, s] of Object.entries(ledgerPairs(read(opt('ledger'))))) if (!map[id]) { map[id] = s; n++; }
  if (n) fs.writeFileSync(SHORTS, JSON.stringify(map, null, 1) + '\n');
  console.log(`plan/shorts.json: ${n} explainer pair(s) added`);
}

async function run() {
  const { google } = require('googleapis'); const { authorize } = require('./auth');
  const cfg = read(opt('config', path.join(__dirname, 'config.ci.json')));
  const dry = argv.includes('--dry'), gap = Number(opt('gap', 15)) * 1000; let left = Number(opt('limit', 30)), failed = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const byChannel = {}; for (const [id, v] of loadPairs()) if (!opt('channel') || opt('channel') === v.channel) (byChannel[v.channel] ||= []).push({ id, main: v.main });
  const n = {}, queues = [];
  for (const [channel, list] of Object.entries(byChannel)) {
    n[channel] = { posted: 0, edited: 0, had: 0, left: 0, other: 0, skipped: 0 };
    try {
      if (!fs.existsSync(path.join(__dirname, 'secrets', `token-${channel}.json`))) throw new Error('no token');   // authorize() would wait for a browser
      const yt = google.youtube({ version: 'v3', auth: await authorize(channel) }), mine = cfg.channelIds[channel];
      const me = (await yt.channels.list({ part: ['id'], mine: true })).data.items?.[0]?.id;
      if (!me || me !== mine) throw new Error(`token belongs to ${me}, not ${mine}`);
      const vids = new Map(), ids = [...new Set(list.flatMap((s) => [s.id, s.main]))];
      for (let i = 0; i < ids.length; i += 50) for (const v of (await yt.videos.list({ part: ['snippet', 'status'], id: ids.slice(i, i + 50) })).data.items || []) vids.set(v.id, v);
      const open = (v) => v && v.status.privacyStatus === 'public' && !v.status.madeForKids && v.snippet.channelId === mine;
      const q = [];
      for (const s of list) {
        const v = vids.get(s.id), m = vids.get(s.main);
        if (!open(v)) { n[channel].skipped++; continue; }
        if (!open(m)) { n[channel].skipped++; console.log(`  ${channel} ${s.id}: full video ${s.main} is not public here, skipped`); continue; }
        q.push({ channel, yt, mine, id: s.id, title: v.snippet.title, at: v.snippet.publishedAt, main: { id: s.main, title: m.snippet.title } });
      }
      queues.push(q.sort((a, b) => b.at.localeCompare(a.at)));   // newest first
    } catch (e) { failed++; console.log(`✖ ${channel}: ${String(e.message || e).split('\n')[0]}`); }
  }
  // one Short per channel in turn, so a day's comments are spread over the channels
  const order = []; for (let i = 0; queues.some((q) => q[i]); i++) for (const q of queues) if (q[i]) order.push(q[i]);
  const stopped = new Set(), done = [];
  const ours = async (s) => ((await s.yt.commentThreads.list({ part: ['snippet'], videoId: s.id, maxResults: 100, textFormat: 'plainText' })).data.items || [])
    .map((t) => t.snippet.topLevelComment).filter((c) => c.snippet.authorChannelId?.value === s.mine).map((c) => ({ id: c.id, text: c.snippet.textOriginal || c.snippet.textDisplay || '', original: c.snippet.textOriginal }));
  for (const s of order) {
    if (stopped.has(s.channel)) { n[s.channel].left++; continue; }
    const c = n[s.channel]; let what;
    try { what = decide(await ours(s), s.main.id); }
    catch (e) { if (/disabled comments|has disabled/i.test(e.message)) { c.skipped++; continue; } failed++; stopped.add(s.channel); c.left++; console.log(`✖ ${s.channel}: ${String(e.message).split('\n')[0]}`); continue; }
    if (what.do === 'had') { c.had++; continue; }
    if (what.do === 'other') { c.other++; console.log(`  ${s.channel} ${s.id}: another comment of ours is there, left alone`); continue; }
    if (left <= 0) { c.left++; continue; }
    const text = what.do === 'edit' ? `${lines(s.channel, s.main)}\n\n${what.comment.original}` : lines(s.channel, s.main);
    if (what.do === 'edit' && !what.comment.original) { c.other++; console.log(`  ${s.channel} ${s.id}: our comment's own text is not readable, left alone`); continue; }
    if (dry) console.log(`--- would ${what.do} on ${s.channel} ${s.id} ${s.title}\n${text}`);
    else {
      if (done.length) await sleep(gap + Math.random() * gap);
      try {
        if (what.do === 'edit') await s.yt.comments.update({ part: ['snippet'], requestBody: { id: what.comment.id, snippet: { textOriginal: text } } });
        else await s.yt.commentThreads.insert({ part: ['snippet'], requestBody: { snippet: { channelId: s.mine, videoId: s.id, topLevelComment: { snippet: { textOriginal: text } } } } });
      } catch (e) {
        failed++; c.left++; console.log(`  NOT done ${s.channel} ${s.id}: ${String(e.message).split('\n')[0]}`);
        if (/quota/i.test(e.message)) break;           // shared by all channels: the next run picks up the rest
        stopped.add(s.channel); continue;              // rate, permission, spam: leave this channel alone today
      }
      console.log(`  ${what.do === 'edit' ? 'edited' : 'commented'} ${s.channel} ${s.id} → ${s.main.id} ${mainTitle(s.channel, s.main.title)}`); done.push(s);
    }
    c[what.do === 'edit' ? 'edited' : 'posted']++; left--;
  }
  // read back what went up: a comment YouTube took away or held does not come back here
  if (done.length) { await sleep(20000); let ok = 0;
    for (const s of done) { const now = (await ours(s)).filter((x) => x.text.includes(s.main.id)).length; if (now === 1) ok++; else { failed++; console.log(`  ⚠ ${s.channel} ${s.id}: ${now} comment(s) with the full video after posting`); } }
    console.log(`read back: ${ok} of ${done.length} there`); }
  for (const [channel, c] of Object.entries(n)) console.log(`${channel}: ${dry ? 'would post' : 'posted'} ${c.posted}, ${dry ? 'would edit' : 'edited'} ${c.edited}, already there ${c.had}, still to do ${c.left}, other comment of ours ${c.other}, skipped (private/kids/off/no full video) ${c.skipped}`);
  if (failed) process.exitCode = 1;
}
module.exports = { mainTitle, lines, ledgerPairs, allPairs, decide, foundPairs };
if (require.main === module) {
  if (argv.includes('--test')) test(); else if (argv.includes('--pairs')) writePairs(); else if (opt('found')) writeFound().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
  else run().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
}
