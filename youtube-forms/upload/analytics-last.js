// What weekly-analytics.js falls back on when the YouTube Data API refuses (the shared 10,000 units a day are used up):
// the Analytics API has its own quota, so the week's numbers are still read, and the channel title, subscriber count and
// video titles come from the newest saved file in which that channel was read in full. No API calls here.
const fs = require('fs');
const path = require('path');

/* the newest saved file up to and including `upTo` (YYYY-MM-DD) in which this channel was read in full (no error, no
   dataApiNote). The same day counts: a run at 23:05 with a full pool, then a second run later that night after the pool
   ran out, keeps the titles of the first run. Returns null when there is none in the newest 30 files. */
function lastKnown(dir, key, upTo) {
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && f.slice(0, 10) <= upTo).sort().reverse(); } catch (e) { return null; }
  for (const f of files.slice(0, 30)) {
    let c;
    try { c = (JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).channels || []).find((x) => x.key === key && !x.error && !x.dataApiNote); } catch (e) { continue; }
    if (!c) continue;
    const meta = {};
    for (const v of [...(c.newThisWeek || []), ...(c.videos || [])]) {
      if (!v.id || !v.title) continue;
      meta[v.id] = { ...(meta[v.id] || {}), title: v.title, published: v.published || (meta[v.id] || {}).published || null, seconds: v.seconds ?? (meta[v.id] || {}).seconds ?? null, short: !!v.short, public: true };
    }
    return { file: f, date: f.slice(0, 10), title: c.title, channelId: c.channelId, subscribers: c.subscribers ?? null, publicVideos: c.publicVideos ?? null, meta };
  }
  return null;
}

/* fills the gaps in `meta` (video id → title, date, length) from the last saved file; what the API did return wins */
function fillMeta(meta, last) {
  for (const [id, m] of Object.entries((last && last.meta) || {})) if (!meta[id]) meta[id] = m;
  return meta;
}

/* the Korean line for the report when a channel's titles or subscriber count are not from today's read ('' when they are) */
function staleLine(c) {
  if (!c || !c.dataApiNote) return '';
  return c.dataFrom
    ? `- ⚠ 조회·시청 숫자는 오늘 읽은 것이고, 영상 제목·구독자 수·영상 개수는 ${c.dataFrom} 에 저장한 값입니다(유튜브 하루 사용 한도를 다 써서 오늘은 못 읽음). 이번 주 새 영상 수는 빠진 것이 있을 수 있습니다.`
    : '- ⚠ 조회·시청 숫자는 오늘 읽은 것이고, 영상 제목·구독자 수는 읽지 못했습니다(유튜브 하루 사용 한도를 다 썼고, 저장해 둔 값도 없음).';
}

module.exports = { lastKnown, fillMeta, staleLine };
