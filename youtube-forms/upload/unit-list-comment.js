// One "all units" comment per IELTS main video (owner 2026-12-25): public units only, title and link per line. Finds the channel's own
// list comment first (by its first line) and edits it, so there is never a second one. node upload/unit-list-comment.js mdko [--apply] [--max 15]
// Quota: 1 per video read, 50 per comment written. When more than --max need a new line: Unit 1 first, then the newest units.
const { google } = require('googleapis'); const { authorize } = require('./auth');
const cfg = require('./config.ci.json'), IDS = require('../vocab/main-ids.ko.json').IE, TOPICS = require('../vocab/short-topics.ko.json').IE;
const ch = process.argv[2], APPLY = process.argv.includes('--apply'), i = process.argv.indexOf('--max'), MAX = i > 0 ? Number(process.argv[i + 1]) : 15;
const HEAD = '📚 아이엘츠(IELTS) 빈출어휘 이어보기';
(async () => {
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) }), me = cfg.channelIds[ch], units = Object.keys(IDS).map(Number).sort((a, b) => a - b), open = new Set();
  for (let k = 0; k < units.length; k += 50) for (const v of (await yt.videos.list({ part: ['status', 'snippet'], id: units.slice(k, k + 50).map((n) => IDS[n]) })).data.items) if (v.status.privacyStatus === 'public' && v.snippet.channelId === me) open.add(v.id);
  const pub = units.filter((n) => open.has(IDS[n])); if (!pub.length) throw new Error('no public unit');
  const text = [HEAD, ...pub.map((n) => `Unit ${n} ${TOPICS[String(n).padStart(2, '0')]} https://youtu.be/${IDS[n]}`), '새 Unit이 나오면 여기에 이어서 올립니다.'].join('\n');
  console.log(`LIST\n${text}\nLIST END`); const todo = [];
  for (const n of pub) {
    const mine = []; let pageToken;
    do { const r = await yt.commentThreads.list({ part: ['snippet'], videoId: IDS[n], maxResults: 100, textFormat: 'plainText', pageToken }); pageToken = r.data.nextPageToken;
      mine.push(...r.data.items.map((t) => t.snippet.topLevelComment).filter((c) => c.snippet.authorChannelId?.value === me)); } while (pageToken);
    const own = mine.find((c) => (c.snippet.textOriginal || c.snippet.textDisplay || '').startsWith(HEAD)), now = own && (own.snippet.textOriginal || own.snippet.textDisplay).trim();
    console.log(`Unit ${n}: own comments ${mine.length}${mine.filter((c) => c !== own).map((c) => ` ["${c.snippet.textDisplay.slice(0, 90).replace(/\n/g, ' / ')}…"]`).join('')} · list comment ${!own ? 'none' : now === text ? 'up to date' : 'old'}`);
    if (now !== text) todo.push({ n, id: own?.id });
  }
  todo.sort((a, b) => (b.n === 1) - (a.n === 1) || b.n - a.n);
  if (!APPLY) { console.log(`would write ${Math.min(MAX, todo.length)} of ${todo.length}`); return; }
  let bad = 0;
  for (const { n, id } of todo.slice(0, MAX)) try {
    const r = id ? await yt.comments.update({ part: ['snippet'], requestBody: { id, snippet: { textOriginal: text } } })
      : await yt.commentThreads.insert({ part: ['snippet'], requestBody: { snippet: { channelId: me, videoId: IDS[n], topLevelComment: { snippet: { textOriginal: text } } } } });
    console.log(`✔ Unit ${n} ${id ? 'edited' : 'posted'} https://www.youtube.com/watch?v=${IDS[n]}&lc=${r.data.id}`);
  } catch (e) { bad++; console.log(`✖ Unit ${n}: ${String(e.message).split('\n')[0]}`); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', String(e.message).split('\n')[0]); process.exit(1); });
