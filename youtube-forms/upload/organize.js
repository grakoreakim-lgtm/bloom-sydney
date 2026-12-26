#!/usr/bin/env node
// Category playlists + numbered titles on every channel (owner 2026-12-23, follow-done-ops OWNER-RULES §71).
// Existing videos are never re-uploaded: they are only put into their category playlist and retitled.
//
//   node upload/organize.js --ops ../_ops                       # DRY RUN (default): print the plan, write organize-plan.json/.md
//   node upload/organize.js --ops ../_ops --apply --max-writes 100
//   node upload/organize.js --channels mdko,mdja --ops ../_ops
//   node upload/organize.js --offline organize-videos.json --ops ../follow-done-ops    # plan from a saved dump (no API)
//
// Rules: plan/series.json (categories per channel, playlist titles per language, title templates). Classification order:
// overrides → vocab ledger (follow-done-ops youtube-forms/ops/vocab/published.json: unit → series + number) → explainer ledger
// (follow-done-ops explainer/ledger.json: episode slug) → plan/shorts.json / plan/produced.json form → title regex.
// Unclassified videos are listed, never guessed. Private (not scheduled) and unlisted videos are left alone.
//
// Where the assignment lives (no state file): the series number is written INTO the title and read back from it on every
// run (a title that already fits the category's template keeps its number), vocab numbers come from the ledger's unit number,
// and playlists are found by their title. So the plan is deterministic from what is on YouTube, a stopped run continues
// where it stopped, nothing has to be committed by CI, and numbers stay fixed once a title carries them. Each run's full plan
// is kept as the workflow artifact organize-plan.json.
//
// Shorts (owner 2026-12-26, every channel): playlists hold the main videos only. Shorts still get their number and the series
// line, but they are never added, and Shorts that are already in a category playlist are taken out (the video itself is not
// touched). "shortsInPlaylists": true on a channel in plan/series.json would bring them back. A category that only has Shorts
// gets no playlist yet.
//
// Quota: list calls cost 1 unit; each playlists.insert / playlists.update / playlistItems.insert / playlistItems.delete / videos.update costs 50 of
// the 10,000-unit daily pool the daily uploads also need → --max-writes (default 100 = 5,000 units) per run; the run stops
// cleanly at that number or at quotaExceeded, and the next run picks up the rest.
const fs = require('fs');
const path = require('path');
const ST = require('./series-title');

const argv = process.argv.slice(2);
const opt = (k, d = null) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] != null ? argv[i + 1] : d; };
const flag = (k) => argv.includes(`--${k}`);
const ROOT = path.join(__dirname, '..');
const readJson = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const cfg = readJson(opt('config') || path.join(__dirname, 'config.ci.json'), {});
const SERIES = readJson(opt('series') || path.join(ROOT, 'plan', 'series.json'));
const STRINGS = readJson(path.join(ROOT, 'vocab', 'strings.json'), {});
const APPLY = flag('apply');
const MAX_WRITES = Math.max(0, Number(opt('max-writes', 100)) || 0);
const OPS = opt('ops') || process.env.OPS_DIR || path.join(ROOT, '..', '..', 'follow-done-ops');
const OUT = opt('out', 'organize-plan.json');
const MD = opt('md', OUT.replace(/\.json$/, '') + '.md');
const OFFLINE = opt('offline');
const DUMP = opt('dump');
const CHANNELS = (opt('channels', 'all') || 'all').split(',').map((s) => s.trim()).filter(Boolean);
const chans = CHANNELS.includes('all') ? Object.keys(SERIES.channels) : CHANNELS.filter((c) => SERIES.channels[c] || console.log(`⚠ channel "${c}" has no entry in plan/series.json — skipped`));

const norm = (l) => { const s = String(l || '').toLowerCase(); return s.startsWith('zh') ? 'zh' : s.slice(0, 2); };
const ytLang = (l) => (l === 'zh' ? 'zh-TW' : l);
const idOf = (u) => (String(u || '').match(/(?:youtu\.be\/|[?&]v=|shorts\/)([\w-]{11})/) || [])[1] || null;

// ---------- ledgers (video id → what it is) ----------
function vocabIndex() {
  const L = readJson(path.join(OPS, 'youtube-forms', 'ops', 'vocab', 'published.json'));
  const map = new Map(); if (!L) return { map, ok: false };
  const put = (id, rec) => { if (id && !map.has(id)) map.set(id, rec); };
  const walk = (x, rec, lang) => { if (typeof x === 'string') put(idOf(x), { ...rec, lang, short: rec.short || /^shorts:/.test(x) });
    else if (Array.isArray(x)) x.forEach((y) => walk(y, rec, lang)); else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) walk(y, rec, /^[a-z]{2}$/.test(k) ? k : lang); };
  for (const [unit, u] of Object.entries(L.units || {})) {
    const [series, un] = unit.split('_U'); const base = { series, n: Number(un), unit };
    walk(u.videos || {}, { ...base, short: false }); walk(u.shorts || {}, { ...base, short: true }); walk(u.shortsAll || {}, { ...base, short: true });
  }
  for (const [unit, r] of Object.entries(L.replaced || {})) { const [series, un] = unit.split('_U'); walk(r?.old?.videos || {}, { series, n: Number(un), unit, replaced: true, short: false }); walk(r?.old?.shorts || {}, { series, n: Number(un), unit, replaced: true, short: true }); }
  return { map, ok: true };
}
function explainerIndex() {
  const L = readJson(path.join(OPS, 'explainer', 'ledger.json'));
  const map = new Map(); if (!L) return { map, ok: false };
  const mainOf = {}; for (const v of L.videos || []) if (v.mode === 'main') mainOf[v.episode] = v.youtubeId;
  for (const v of L.videos || []) map.set(v.youtubeId, { episode: v.episode || v.slug, short: v.mode === 'short', main: v.mode === 'short' ? mainOf[v.episode] || null : null });
  for (const d of L.duplicates || []) if (!map.has(d.youtubeId)) map.set(d.youtubeId, { episode: d.of, short: false, duplicate: true });
  return { map, ok: true };
}
function formIndex() {
  const map = new Map();
  // a phrase Short's "main" is the funnel video (e.g. Visit Japan Web), its lesson is "phraseMain"
  for (const [id, s] of Object.entries(readJson(path.join(ROOT, 'plan', 'shorts.json'), {}))) map.set(id, { form: s.form, short: true, main: s.phraseMain || (String(s.form).startsWith('phrases:') ? null : s.main) || null });
  for (const [k, p] of Object.entries(readJson(path.join(ROOT, 'plan', 'produced.json'), {}))) {
    const form = k.startsWith('phrases:') ? k : k.split(':')[0];
    for (const u of [p.url, p.replaced]) { const id = idOf(u); if (id && !map.has(id)) map.set(id, { form, short: false }); }
  }
  for (const [k, u] of Object.entries(cfg.comicMains || {})) { const id = idOf(u); if (id && !map.has(id)) map.set(id, { form: `phrases:${k}`, short: false }); }
  return map;
}

// ---------- YouTube (or a saved dump) ----------
async function retry409(fn, label) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const code = e?.response?.status || e?.code, msg = e?.response?.data?.error?.message || e.message || '';
      const transient = code === 409 || /conflicting update|not ?found/i.test(msg) && i < 3 || (code >= 500 && code < 600);
      if (!transient || i >= 4 || isQuota(e)) throw e;
      console.log(`  … ${label}: ${msg.slice(0, 60)} — retry ${i + 1}/4 in ${4 * (i + 1)}s`);
      await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
    }
  }
}
const isQuota = (e) => /quota/i.test(e?.response?.data?.error?.errors?.[0]?.reason || '') || /quota/i.test(e?.response?.data?.error?.message || e?.message || '');

async function liveSource(ch) {
  const { google } = require('googleapis');
  const { authorize } = require('./auth');
  const yt = google.youtube({ version: 'v3', auth: await authorize(ch) });
  const me = (await yt.channels.list({ part: ['contentDetails', 'snippet'], mine: true })).data.items?.[0];
  if (!me) throw new Error('token has no channel');
  const ids = []; let pageToken;
  do { const r = await yt.playlistItems.list({ part: ['contentDetails'], playlistId: me.contentDetails.relatedPlaylists.uploads, maxResults: 50, pageToken }); ids.push(...r.data.items.map((i) => i.contentDetails.videoId)); pageToken = r.data.nextPageToken; } while (pageToken);
  const videos = [];
  for (let i = 0; i < ids.length; i += 50) videos.push(...(await yt.videos.list({ part: ['snippet', 'status', 'contentDetails', 'localizations'], id: ids.slice(i, i + 50) })).data.items);
  const playlists = []; pageToken = undefined;
  do { const r = await yt.playlists.list({ part: ['snippet', 'localizations'], mine: true, maxResults: 50, pageToken }); playlists.push(...r.data.items); pageToken = r.data.nextPageToken; } while (pageToken);
  const items = {}, itemIds = {};   // itemIds: playlist → video id → its playlistItem ids (needed to take a video out)
  return { yt, itemIds, channelId: me.id, channelTitle: me.snippet?.title, videos, playlists, items,
    async itemsOf(pl) { if (items[pl]) return items[pl]; const out = []; let t; do { const r = await retry409(() => yt.playlistItems.list({ part: ['snippet'], playlistId: pl, maxResults: 50, pageToken: t }), pl); r.data.items.forEach((it) => { const id = it.snippet.resourceId.videoId; out.push(id); ((itemIds[pl] ||= {})[id] ||= []).push(it.id); }); t = r.data.nextPageToken; } while (t); return (items[pl] = out); } };
}
function offlineSource(ch, dump) {
  const d = dump[ch]; if (!d) throw new Error(`no "${ch}" in the dump`);
  return { yt: null, channelId: d.channelId, channelTitle: d.channelTitle, videos: d.videos, playlists: d.playlists, items: d.items || {}, async itemsOf(pl) { return d.items?.[pl] || []; } };
}

// ---------- plan ----------
let writes = 0, stopped = null;
const totals = { create: 0, rename: 0, remove: 0, insert: 0, update: 0 };

function titleSpec(cat, lang) { return cat.titles?.[lang] || null; }
function mainLang(cat, v, chLang) {
  const l = norm(v.snippet.defaultLanguage);
  if (titleSpec(cat, l)) return l; if (titleSpec(cat, chLang)) return chLang; return Object.keys(cat.titles || {})[0];
}
const vocabAliases = (cat, lang) => { const S = STRINGS[lang]; const code = cat.match?.vocab; return S && code && S.series?.[code] ? [`${S.series[code]} · ${S.badge}`] : []; };

// → { cat, via, short (true/false from a ledger, undefined = unknown), main (id of the video a Short belongs to), unitN }
function classify(v, cats, idx, ch, titleFirst) {
  const id = v.id, title = v.snippet.title || '';
  const ov = SERIES.overrides?.[id] ?? SERIES.overrides?.[`${ch}:${id}`];
  if (ov === 'skip') return { skip: 'override: skip' };
  const er = idx.explainer.map.get(id), fr = idx.forms.get(id);
  const info = { short: er ? er.short : fr ? fr.short : undefined, main: er?.main || fr?.main || null };
  // override: "<category key>" or { "category": "<key>", "main": "<videoId of the lesson this Short belongs to>" }
  if (ov) { const o = typeof ov === 'string' ? { category: ov } : ov, cat = cats.find((c) => c.key === o.category); if (cat) return { ...info, ...(o.main ? { main: o.main } : {}), cat, via: 'override' }; }
  const vr = idx.vocab.map.get(id);
  if (vr) { const cat = cats.find((c) => c.match?.vocab === vr.series); if (cat) return { cat, via: `vocab ledger ${vr.unit}${vr.replaced ? ' (replaced)' : ''}`, unitN: vr.n, short: vr.short }; return { none: `vocab ledger ${vr.unit}: no category for series ${vr.series} on ${ch}` }; }
  const byTitle = () => { const cat = cats.find((c) => (c.match?.title || []).some((re) => new RegExp(re, 'iu').test(title))); return cat && { ...info, cat, via: 'title' }; };
  if (titleFirst) { const t = byTitle(); if (t) return t; }
  if (er) { const cat = cats.find((c) => (c.match?.episode || []).some((re) => new RegExp(re, 'i').test(er.episode))); if (cat) return { ...info, cat, via: `explainer ${er.episode}` }; }
  if (fr) { const cat = cats.find((c) => (c.match?.forms || []).some((re) => new RegExp(re, 'i').test(fr.form))); if (cat) return { ...info, cat, via: `form ${fr.form}` }; }
  const t = byTitle(); if (t) return t;
  return { ...info, none: er ? `explainer episode ${er.episode} matches no category` : fr ? `form ${fr.form} matches no category` : 'no rule matched' };
}

async function planChannel(ch, src, idx) {
  const C = SERIES.channels[ch], chLang = C.lang, cats = C.categories, noShorts = C.shortsInPlaylists !== true;
  const out = { channel: ch, channelTitle: src.channelTitle, considered: 0, skipped: [], unclassified: [], warnings: [], playlists: [], rows: [] };
  const when = (v) => v.status?.publishAt || v.snippet.publishedAt || '';
  const members = new Map(cats.map((c) => [c.key, []])), seen = new Map(), locSkipped = {};
  for (const v of src.videos) {
    const p = v.status?.privacyStatus;
    if (p === 'private' && !v.status?.publishAt) { out.skipped.push({ id: v.id, why: 'private' }); continue; }
    if (p === 'unlisted') { out.skipped.push({ id: v.id, why: 'unlisted', title: v.snippet.title }); continue; }
    out.considered++;
    const c = classify(v, cats, idx, ch, C.titleFirst);
    if (c.skip) { out.skipped.push({ id: v.id, why: c.skip, title: v.snippet.title }); continue; }
    // Short: what a ledger says, else "#shorts" in the title (duration alone is not used: some intros are under a minute)
    const short = c.short ?? ST.isShortTitle(v.snippet.title);
    seen.set(v.id, { v, c, short });
  }
  // a Short follows the video it belongs to (explainer episode main, "실수 TOP 3" tutorial, phrase lesson): same category
  for (const x of seen.values()) { const m = x.short && x.c.main ? seen.get(x.c.main) : null; if (m?.c?.cat && x.c.cat !== m.c.cat && !x.c.unitN) { x.c = { ...x.c, cat: m.c.cat, via: `${x.c.via || 'no rule'} → main ${x.c.main}` }; } }
  for (const { v, c, short } of seen.values()) {
    if (!c.cat) { out.unclassified.push({ id: v.id, short, title: v.snippet.title, why: c.none, date: when(v).slice(0, 10) }); continue; }
    members.get(c.cat.key).push({ v, cat: c.cat, via: c.via, short, unitN: c.unitN, main: c.main });
  }
  for (const cat of cats) {
    const list = members.get(cat.key).sort((a, b) => when(a.v).localeCompare(when(b.v)));
    // 1) numbers
    for (const m of list) {
      m.lang = mainLang(cat, m.v, chLang); m.spec = titleSpec(cat, m.lang) || { main: [], short: [] };
      const r = ST.seriesTitle(m.v.snippet.title, m.spec, { n: null, short: m.short });
      m.titleN = r.numbered; m.kept = r.kept;
    }
    if (cat.numbering === 'unit') {
      for (const m of list) {
        m.n = m.unitN ?? m.titleN ?? null;
        if (m.unitN != null && m.titleN != null && m.unitN !== m.titleN && !m.kept) out.warnings.push(`${m.v.id}: title says ${m.titleN}, ledger unit is ${m.unitN} — title left as it is`);
        if (m.n == null) out.warnings.push(`${m.v.id}: ${cat.key} video without a unit number (not in the vocab ledger) — added to the playlist, title left as it is`);
      }
    } else {
      const used = list.map((m) => m.titleN).filter((n) => n != null); let next = used.length ? Math.max(...used) + 1 : 1;
      const byId = new Map(list.map((m) => [m.v.id, m]));
      for (const m of list) { m.n = m.titleN; if (m.n == null && !(m.short && m.main && byId.has(m.main))) m.n = next++; }
      for (const m of list) if (m.n == null && m.short && m.main && byId.has(m.main)) m.n = byId.get(m.main).n;
    }
    if (!list.length) { out.playlists.push({ key: cat.key, title: cat.playlist[chLang] || Object.values(cat.playlist)[0], videos: 0, shorts: 0, status: 'no videos yet — not created' }); continue; }
    // 2) playlist
    const plTitle = cat.playlist[chLang] || Object.values(cat.playlist)[0];
    const aliases = [...(cat.aliases || []), ...vocabAliases(cat, chLang)];
    let pl = src.playlists.find((p) => p.snippet.title === plTitle), plStatus = 'exists', op = null;
    const aliasPl = src.playlists.find((p) => aliases.includes(p.snippet.title));
    if (!pl && aliasPl) { pl = aliasPl; plStatus = `rename from "${aliasPl.snippet.title}"`; op = 'rename'; }
    else if (pl && aliasPl) out.warnings.push(`playlist "${aliasPl.snippet.title}" (${aliasPl.id}) still exists next to "${plTitle}" — left alone`);
    if (!pl) { plStatus = 'create'; op = 'create'; }
    if (!pl && noShorts && list.every((m) => m.short)) { out.playlists.push({ key: cat.key, title: plTitle, videos: 0, shorts: list.length, status: 'only Shorts so far — not created' }); continue; }
    const P = { key: cat.key, title: plTitle, id: pl?.id || null, status: plStatus, op, videos: list.filter((m) => !m.short).length, shorts: list.filter((m) => m.short).length, insert: 0, remove: 0, retitle: 0, descOnly: 0, outOfOrder: 0 };
    out.playlists.push(P);
    const desired = [...list].sort((a, b) => (a.n ?? 1e9) - (b.n ?? 1e9) || Number(a.short) - Number(b.short) || when(a.v).localeCompare(when(b.v)));
    let items = pl ? [...(await src.itemsOf(pl.id))] : [];
    const listed = noShorts ? desired.filter((m) => !m.short) : desired;
    P.removes = noShorts ? [...new Set(items)].filter((id) => seen.get(id)?.short) : [];
    P.remove = P.removes.length;
    for (const m of desired) m.inPlaylist = items.includes(m.v.id);
    items = items.filter((id) => !P.removes.includes(id));   // positions below are counted after the Shorts are out
    // out-of-order check on what is already there (reported, not moved: each move would cost 50 units)
    const present = listed.filter((m) => items.includes(m.v.id)).map((m) => items.indexOf(m.v.id));
    P.outOfOrder = present.filter((x, i) => i > 0 && x < present[i - 1]).length;
    P.inserts = [];
    for (let i = 0; i < listed.length; i++) {
      const m = listed[i]; if (m.inPlaylist) continue;
      let pos = -1; for (let j = i - 1; j >= 0 && pos < 0; j--) { const k = items.indexOf(listed[j].v.id); if (k >= 0) pos = k + 1; }
      if (pos < 0) pos = listed.slice(i + 1).some((x) => items.includes(x.v.id)) ? 0 : items.length;
      items.splice(pos, 0, m.v.id); P.inserts.push({ id: m.v.id, position: pos }); m.insertAt = pos;
    }
    P.insert = P.inserts.length;
    // 3) titles, localized titles, description line
    const plId = pl?.id || `NEW-${cat.key}`;
    for (const m of desired) {
      const v = m.v, sn = v.snippet;
      const r = m.n != null ? ST.seriesTitle(sn.title, m.spec, { n: m.n, short: m.short }) : { title: sn.title, changed: false };
      const line = (SERIES.seriesLine[m.lang] || SERIES.seriesLine.en).replace('{url}', ST.playlistUrl(plId));
      let desc = ST.withSeriesLine(sn.description, line, plId);
      if (ST.len(desc) > 5000) { out.warnings.push(`${v.id}: description would pass 5,000 characters — series line not added`); desc = sn.description; }
      const loc = JSON.parse(JSON.stringify(v.localizations || {})), locChanges = [];
      for (const [L, x] of Object.entries(loc)) {
        const l = norm(L), spec = titleSpec(m.cat, l);
        if (l === norm(sn.defaultLanguage) && x.title === sn.title) { if (r.changed) { x.title = r.title; } if (x.description === sn.description) x.description = desc; if (r.changed) locChanges.push({ lang: L, old: sn.title, new: r.title, mirror: true }); continue; }
        if (!spec) { if (m.n != null) locSkipped[L] = (locSkipped[L] || 0) + 1; }
        const lr = m.n != null && spec ? ST.seriesTitle(x.title || '', spec, { n: m.n, short: m.short }) : { changed: false };
        if (x.title && lr.changed) { locChanges.push({ lang: L, old: x.title, new: lr.title }); x.title = lr.title; }
        if (x.description) { const lline = (SERIES.seriesLine[l] || SERIES.seriesLine.en).replace('{url}', ST.playlistUrl(plId)); const nd = ST.withSeriesLine(x.description, lline, plId); if (ST.len(nd) <= 5000 && nd !== x.description) { x.description = nd; locChanges.push({ lang: L, desc: true }); } }
      }
      const titleChange = r.changed, descChange = desc !== sn.description, locChange = locChanges.length > 0;
      if (titleChange) P.retitle++; else if (descChange || locChange) P.descOnly++;
      m.update = (titleChange || descChange || locChange) ? { title: r.title, description: desc, localizations: locChange ? loc : null } : null;
      out.rows.push({ channel: ch, id: v.id, short: m.short, privacy: v.status?.privacyStatus, category: cat.key, playlist: plTitle, n: m.n, via: m.via,
        oldTitle: sn.title, newTitle: r.title, titleChange, descChange, locChanges: locChanges.filter((x) => !x.mirror), inPlaylist: m.inPlaylist, insertAt: m.insertAt ?? null, len: ST.len(r.title),
        capped: titleChange && m.n != null && ST.len(r.title) >= 95 });
    }
    P.members = desired;
  }
  const ls = Object.entries(locSkipped);
  if (ls.length) out.warnings.push(`localized titles left without a number (no template for that language; their description still gets the series line, in English): ${ls.map(([l, k]) => `${l} ×${k}`).join(', ')}`);
  return out;
}

// ---------- apply ----------
async function write(label, fn) {
  if (!APPLY || stopped) return { skipped: true };
  if (writes >= MAX_WRITES) { stopped = `--max-writes ${MAX_WRITES} reached`; console.log(`■ stop: ${stopped} — the next run continues from here`); return { skipped: true }; }
  writes++;
  try { const r = await retry409(fn, label); console.log(`  ✔ ${label}`); return { ok: true, r }; } catch (e) {
    if (isQuota(e)) { writes--; stopped = 'YouTube quotaExceeded'; console.log(`■ stop: ${stopped} — the next run continues from here`); return { skipped: true }; }
    console.log(`  ✖ ${label}: ${e?.response?.data?.error?.message || e.message}`); return { error: true };
  }
}
async function applyChannel(ch, src, plan) {
  const yt = src.yt, C = SERIES.channels[ch], chLang = C.lang;
  for (const P of plan.playlists) {
    if (!P.members) continue;
    const cat = C.categories.find((c) => c.key === P.key);
    const others = Object.entries(cat.playlist).filter(([l]) => l !== chLang);
    const localizations = others.length ? Object.fromEntries(others.map(([l, t]) => [ytLang(l), { title: t, description: cat.description?.[l] || '' }])) : null;
    const snippet = { title: P.title, description: cat.description?.[chLang] || '', defaultLanguage: ytLang(chLang) };
    if (P.op === 'create') { totals.create++; const w = await write(`${ch}: create playlist "${P.title}"`, () => yt.playlists.insert({ part: ['snippet', 'status', ...(localizations ? ['localizations'] : [])], requestBody: { snippet, status: { privacyStatus: 'public' }, ...(localizations ? { localizations } : {}) } }));
      if (!w.ok) continue; P.id = w.r.data.id; P.status = 'created'; await new Promise((r) => setTimeout(r, 3000)); }
    if (P.op === 'rename') { totals.rename++; const w = await write(`${ch}: rename playlist ${P.id} → "${P.title}"`, () => yt.playlists.update({ part: ['snippet', ...(localizations ? ['localizations'] : [])], requestBody: { id: P.id, snippet, ...(localizations ? { localizations } : {}) } }));
      if (w.ok) P.status = 'renamed'; }
    for (const id of P.removes) for (const itemId of src.itemIds[P.id]?.[id] || []) { totals.remove++; await write(`${ch}: "${P.title}" ✂ Short ${id} out of the playlist`, () => yt.playlistItems.delete({ id: itemId })); }
    for (const it of P.inserts) { totals.insert++; await write(`${ch}: "${P.title}" ← ${it.id} @${it.position}`, () => yt.playlistItems.insert({ part: ['snippet'], requestBody: { snippet: { playlistId: P.id, position: it.position, resourceId: { kind: 'youtube#video', videoId: it.id } } } })); }
    for (const m of P.members) {
      if (!m.update) continue; totals.update++;
      const sn = m.v.snippet, u = m.update, fix = (s) => String(s).split(`NEW-${P.key}`).join(P.id);
      const loc = u.localizations ? JSON.parse(fix(JSON.stringify(u.localizations))) : null;
      await write(`${ch}: update ${m.v.id} "${u.title}"`, () => yt.videos.update({ part: ['snippet', ...(loc ? ['localizations'] : [])], requestBody: { id: m.v.id,
        snippet: { title: u.title, description: fix(u.description), tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage, defaultAudioLanguage: sn.defaultAudioLanguage }, ...(loc ? { localizations: loc } : {}) } }));
    }
  }
}

// ---------- report ----------
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
function report(plans) {
  const L = [];
  let planned = 0; const per = {};
  for (const p of plans) { let w = 0; for (const P of p.playlists) { w += (P.op ? 1 : 0) + (P.remove || 0) + (P.insert || 0) + (P.members || []).filter((m) => m.update).length; } per[p.channel] = w; planned += w; }
  L.push(`## organize — ${APPLY ? `APPLIED (max ${MAX_WRITES} writes)` : 'DRY RUN — nothing was changed on YouTube'}`, '');
  L.push(`Planned writes: **${planned}** (${planned * 50} quota units) · at ${MAX_WRITES || 100} writes a run ≈ **${Math.ceil(planned / (MAX_WRITES || 100))} run(s)/day(s)**${APPLY ? ` · done this run: ${writes}${stopped ? ` · stopped: ${stopped}` : ''}` : ''}`, '');
  L.push('| channel | videos considered | skipped (private/unlisted) | unclassified | writes |', '|---|---|---|---|---|');
  for (const p of plans) L.push(`| ${p.channel}${p.channelTitle ? ` (${cell(p.channelTitle)})` : ''} | ${p.considered} | ${p.skipped.length} | ${p.unclassified.length} | ${per[p.channel]} |`);
  for (const p of plans) {
    L.push('', `### ${p.channel}${p.channelTitle ? ` — ${cell(p.channelTitle)}` : ''}`, '', '| playlist | status | videos | Shorts | Shorts to take out | to add | to retitle | description/localization only | already out of order |', '|---|---|---|---|---|---|---|---|---|');
    for (const P of p.playlists) L.push(`| ${cell(P.title)} | ${cell(P.status)}${P.id ? ` (${P.id})` : ''} | ${P.videos} | ${P.shorts} | ${P.remove ?? 0} | ${P.insert ?? 0} | ${P.retitle ?? 0} | ${P.descOnly ?? 0} | ${P.outOfOrder ?? 0} |`);
    if (p.unclassified.length) { L.push('', `**Unclassified (${p.unclassified.length}) — not touched; add a rule or an override in plan/series.json:**`, ''); for (const u of p.unclassified) L.push(`- ${u.id}${u.short ? ' (Short)' : ''} ${u.date} — ${cell(u.title)} _(${u.why})_`); }
    if (p.warnings.length) { L.push('', `Warnings (${p.warnings.length}):`, ''); for (const w of p.warnings) L.push(`- ${cell(w)}`); }
  }
  L.push('', '### Full plan', '', '| channel | video id | Short? | category | number | old title | new title |', '|---|---|---|---|---|---|---|');
  for (const p of plans) for (const r of p.rows) L.push(`| ${r.channel} | ${r.id} | ${r.short ? 'Short' : ''} | ${cell(r.playlist)} | ${r.n ?? '–'} | ${cell(r.oldTitle)} | ${r.titleChange ? cell(r.newTitle) + (r.len >= 95 ? ` _(${r.len} chars)_` : '') : '(same)'}${r.locChanges.filter((x) => x.new).map((x) => `<br>${x.lang}: ${cell(x.new)}`).join('')} |`);
  return { md: L.join('\n'), planned, per };
}

(async () => {
  if (!SERIES) throw new Error('plan/series.json missing or not valid JSON');
  const idx = { vocab: vocabIndex(), explainer: explainerIndex(), forms: formIndex() };
  console.log(`organize ${APPLY ? 'APPLY' : 'DRY RUN'} · channels ${chans.join(',')} · vocab ledger ${idx.vocab.ok ? idx.vocab.map.size + ' ids' : 'NOT FOUND (' + OPS + ')'} · explainer ledger ${idx.explainer.ok ? idx.explainer.map.size + ' ids' : 'NOT FOUND'} · forms ${idx.forms.size} ids`);
  if (!idx.vocab.ok) console.log('⚠ without the vocab ledger, vocab videos are matched by title only — pass --ops <follow-done-ops checkout>');
  const dump = OFFLINE ? readJson(OFFLINE) : null, saved = {}, plans = [];
  for (const ch of chans) {
    if (!OFFLINE && !fs.existsSync(path.join(__dirname, 'secrets', `token-${ch}.json`))) { console.log(`▶ ${ch}: skipped — no token (secret YT_REFRESH_TOKEN_${ch.toUpperCase()})`); process.exitCode = 1; continue; }
    console.log(`▶ ${ch}`);
    try {
      const src = OFFLINE ? offlineSource(ch, dump) : await liveSource(ch);
      if (cfg.channelIds?.[ch] && src.channelId !== cfg.channelIds[ch]) { console.log(`  ✖ ${ch}: token belongs to ${src.channelId}, config says ${cfg.channelIds[ch]} — skipped`); process.exitCode = 1; continue; }
      const plan = await planChannel(ch, src, idx);
      plans.push(plan);
      for (const P of plan.playlists) console.log(`  ${P.title}: ${P.status} · ${P.videos} videos + ${P.shorts} Shorts · take out ${P.remove ?? 0} · add ${P.insert ?? 0} · retitle ${P.retitle ?? 0}`);
      if (plan.unclassified.length) console.log(`  unclassified: ${plan.unclassified.length}`);
      if (APPLY) await applyChannel(ch, src, plan);
      if (DUMP) saved[ch] = { channelId: src.channelId, channelTitle: src.channelTitle, playlists: src.playlists.map((p) => ({ id: p.id, snippet: { title: p.snippet.title } })), items: src.items,
        videos: src.videos.filter((v) => !(v.status?.privacyStatus === 'private' && !v.status?.publishAt) && v.status?.privacyStatus !== 'unlisted').map((v) => ({ id: v.id, snippet: { title: v.snippet.title, description: v.snippet.description, publishedAt: v.snippet.publishedAt, defaultLanguage: v.snippet.defaultLanguage }, status: { privacyStatus: v.status.privacyStatus, publishAt: v.status.publishAt }, contentDetails: { duration: v.contentDetails?.duration }, localizations: v.localizations })) };
    } catch (e) {
      const msg = e?.response?.data?.error?.message || e.message;
      if (isQuota(e)) { console.log(`  ⚠ ${ch}: YouTube API quota used up — stopped; run again after the reset`); stopped = stopped || 'YouTube quotaExceeded'; }
      else { console.log(`  ✖ ${ch}: ${msg}`); if (process.env.ORGANIZE_DEBUG) console.log(e.stack); process.exitCode = 1; }
    }
    if (stopped && APPLY) break;
  }
  const { md, planned, per } = report(plans);
  const strip = (p) => ({ ...p, playlists: p.playlists.map(({ members, ...P }) => P) });
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), apply: APPLY, maxWrites: MAX_WRITES, plannedWrites: planned, writesPerChannel: per, writesDone: writes, stopped, totals, channels: plans.map(strip) }, null, 1));
  fs.writeFileSync(MD, md + '\n');
  if (DUMP) fs.writeFileSync(DUMP, JSON.stringify(saved));
  console.log(`\nplanned writes ${planned} (${planned * 50} units)${APPLY ? `, done ${writes}${stopped ? `, stopped: ${stopped}` : ''}` : ' — dry run, nothing changed'} → ${OUT}, ${MD}`);
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
