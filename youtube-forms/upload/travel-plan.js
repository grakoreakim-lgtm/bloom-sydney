// Travel-language series on the KO channel: which long video and which Shorts are made for a given publish date.
// Pure functions only (no API, no files), tested in travel-plan.test.js. Settings: config.travel.
//
//   main : a language is due when its last long video is at least everyDays old (or it has none and its start date is here);
//          at most maxMainsPerDay a day, the longest-waiting language first. A missed night is made up once, never in bulk.
//   Short: at most shortsPerDay per language a day, only from long videos of that language that are already scheduled for
//          that date or earlier. Phrases with a "short" line go first, newest long video first; each phrase once.
// Everything is read from plan/produced.json and plan/shorts.json, so a second run for the same date adds nothing.
const DAY = 864e5;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const isEn = (id) => String(id).endsWith('-en');
const ofLang = (L, id) => id.startsWith(L.prefix) && !isEn(id);
const travelIds = (cfg) => new Set(Object.values(cfg.travel?.langs || {}).flatMap((L) => L.queue || []));

function mainsOf(L, produced) {   // [{ id, date }] oldest first
  return Object.entries(produced).filter(([k, v]) => k.startsWith('phrases:') && ofLang(L, k.slice(8)) && v?.date && v?.url)
    .map(([k, v]) => ({ id: k.slice(8), date: v.date })).sort((a, b) => a.date.localeCompare(b.date));
}
const left = (L, produced) => (L.queue || []).filter((id) => !produced[`phrases:${id}`]);

function duePlan(T, produced, date) {   // → [{ key, queue: [remaining ids, first = next] }]
  const every = T.everyDays || 3, max = T.maxMainsPerDay || 2;
  let madeToday = 0; const due = [];
  for (const [key, L] of Object.entries(T.langs || {})) {
    const mains = mainsOf(L, produced);
    if (mains.some((m) => m.date === date)) { madeToday++; continue; }
    if (L.start && date < L.start) continue;
    if (mains.some((m) => m.date > date)) continue;   // a rerun for an older date never adds behind a newer video
    const queue = left(L, produced); if (!queue.length) continue;
    const last = mains.length ? mains[mains.length - 1].date : null;
    const since = L.start && (!last || last < L.start) ? addDays(L.start, -every) : last;
    const wait = since ? days(since, date) : every;
    if (wait >= every) due.push({ key, queue, wait });
  }
  return due.sort((a, b) => b.wait - a.wait).slice(0, Math.max(0, max - madeToday)).map(({ key, queue }) => ({ key, queue }));
}

// episodes: id → parsed phrases/<id>.json
function shortPlan(T, produced, shorts, episodes, date) {   // → [{ key, id, idx }]
  const out = [], all = Object.values(shorts);
  for (const [key, L] of Object.entries(T.langs || {})) {
    if (L.start && date < L.start) continue;
    const mine = all.filter((s) => String(s.form).startsWith('phrases:') && ofLang(L, String(s.form).slice(8)));
    let need = (T.shortsPerDay || 1) - mine.filter((s) => s.date === date).length;
    if (need < 1) continue;
    const inQueue = new Set(L.queue || []);   // only this series' own episodes, not the older ones
    const cand = [];
    for (const m of mainsOf(L, produced).filter((x) => x.date <= date && inQueue.has(x.id)).reverse()) {
      const E = episodes[m.id]; if (!E) continue;
      const used = new Set(mine.filter((s) => s.form === `phrases:${m.id}`).map((s) => s.idx));
      E.phrases.forEach((p, idx) => { if (!used.has(idx)) cand.push({ key, id: m.id, idx, own: !!p.short }); });
    }
    cand.sort((a, b) => Number(b.own) - Number(a.own));   // stable: keeps newest-first inside each group
    for (const { key: k, id, idx } of cand.slice(0, need)) out.push({ key: k, id, idx });
  }
  return out;
}

// "HH:MM" KST of a date, moved by up to ±20 minutes (fixed per seed, so a rerun gives the same time)
function publishIso(date, hhmm, seed) {
  const h = [...String(seed)].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);
  return new Date(Date.parse(`${date}T${hhmm}:00+09:00`) + ((h % 41) - 20) * 60000).toISOString();
}

module.exports = { duePlan, shortPlan, publishIso, mainsOf, left, travelIds, addDays };
