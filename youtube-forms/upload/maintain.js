#!/usr/bin/env node
// Channel maintenance (both channels). Idempotent — safe to run after every daily upload.
//
//   node upload/maintain.js --config upload/config.ci.json            # all tasks
//   node upload/maintain.js --config upload/config.ci.json --only playlists
//
// Tasks
//   disclosure  add the AI-narration line to descriptions that lack it and set containsSyntheticMedia
//   playlists   keep one "travel prep" playlist per country (config.playlists) with our videos in order
//   affiliate   add the affiliate block (eSIM / airport transfer / tours) to videos that do not have it yet
//   stats       (only with --only stats) print views per video
//   subscribe   add the one-tap subscribe link to descriptions that lack it
//   watermark   (only with --only watermark) set the channel's subscribe watermark from assets/watermark/<channel>.png
//   links       print where each affiliate short link redirects (to check the mapping)
//   year        (only with --only year) public titles on cfg.titleYearChannels: previous year → cfg.titleYear (YEAR_DRY=1 lists only, YEAR_MAX updates per run)
const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const { authorize } = require('./auth');
const { loadSeo, guessForm } = require('./seo');

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, 'config.ci.json'), 'utf8'));
const only = opt('only');
const want = (t) => !only || only.split(',').includes(t);

const AI_LINE = {
  ko: '🎙 내레이션은 AI 음성(Google TTS)이며, 화면과 내용은 직접 확인해 만들었습니다.',
  en: '🎙 Narration uses an AI voice (Google TTS); the steps and content were checked by us.',
};

// YouTube answers 409 "A conflicting update occurred" when the same video is written again before the
// previous write has settled (e.g. disclosure then affiliate/subscribe on the same video in one run).
// Wait and retry those (and 5xx); quota and other errors still fail the run.
async function updateVideo(yt, params) {
  for (let i = 0; ; i++) {
    try { return await yt.videos.update(params); } catch (e) {
      const code = e?.response?.status || e?.code, msg = e?.response?.data?.error?.message || e.message || '';
      const transient = code === 409 || /conflicting update/i.test(msg) || (code >= 500 && code < 600);
      if (!transient || i >= 4) throw e;
      console.log(`  … ${params?.requestBody?.id}: ${msg.slice(0, 60)} — retry ${i + 1}/4 in ${5 * (i + 1)}s`);
      await new Promise((r) => setTimeout(r, 5000 * (i + 1)));
    }
  }
}

async function ourVideos(yt) {
  const ch = (await yt.channels.list({ part: ['contentDetails'], mine: true })).data.items?.[0];
  const ids = []; let pageToken;
  do {
    const r = await yt.playlistItems.list({ part: ['contentDetails'], playlistId: ch.contentDetails.relatedPlaylists.uploads, maxResults: 50, pageToken });
    ids.push(...r.data.items.map((i) => i.contentDetails.videoId)); pageToken = r.data.nextPageToken;
  } while (pageToken && ids.length < 500);
  const out = [];
  for (let i = 0; i < ids.length; i += 50) out.push(...(await yt.videos.list({ part: ['snippet', 'status', 'contentDetails', 'statistics'], id: ids.slice(i, i + 50) })).data.items);
  return out;
}

async function disclosure(yt, videos, lang) {
  let n = 0;
  for (const v of videos) {
    const sn = v.snippet, st = v.status;
    const needDesc = !sn.description.includes('AI');
    // the API does not echo containsSyntheticMedia back, so only (re)send the flag for recent uploads — otherwise every video costs quota every day
    // our uploads already set it in upload.js, so only the description line is checked here (saves ~50 units per video per day)
    const needFlag = false;
    if (!needDesc && !needFlag) continue;
    const parts = [];
    if (needDesc) {
      const line = AI_LINE[(sn.defaultLanguage || lang).slice(0, 2)] || AI_LINE.en;
      const lines = sn.description.split('\n');
      const tagAt = lines.findIndex((l) => l.trim().startsWith('#'));   // keep hashtags last
      if (tagAt >= 0) lines.splice(tagAt, 0, line, ''); else lines.push('', line);
      await updateVideo(yt, { part: ['snippet'], requestBody: { id: v.id, snippet: { title: sn.title, description: lines.join('\n').slice(0, 4990), tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage } } });
      parts.push('description');
    }
    if (needFlag) {
      const status = { privacyStatus: st.privacyStatus, embeddable: st.embeddable, license: st.license, publicStatsViewable: st.publicStatsViewable, selfDeclaredMadeForKids: false, containsSyntheticMedia: true, ...(st.publishAt ? { publishAt: st.publishAt } : {}) };
      await updateVideo(yt, { part: ['status'], requestBody: { id: v.id, status } });
      parts.push('AI flag');
    }
    n++; console.log(`  ✔ ${v.id} ${parts.join(' + ')}  ${sn.title.slice(0, 50)}`);
  }
  console.log(`  disclosure: ${n} video(s) updated`);
}

async function playlists(yt, videos, lang, seo, ch = lang) {
  const plan = cfg.playlists?.[ch]; if (!plan) return;   // playlists are per channel key (ko, en, wren …)
  const mine = []; let pageToken;
  do { const r = await yt.playlists.list({ part: ['snippet'], mine: true, maxResults: 50, pageToken }); mine.push(...r.data.items); pageToken = r.data.nextPageToken; } while (pageToken);
  // videos by form (newest first; Shorts excluded)
  const byForm = {};
  for (const v of videos) {
    if (/#Shorts/i.test(v.snippet.title) || v.status.privacyStatus === 'private' && !v.status.publishAt) continue;
    const f = guessForm(seo, lang, `${v.snippet.title} ${(v.snippet.tags || []).join(' ')}`);
    if (f && !byForm[f]) byForm[f] = v;
  }
  // "phrases:<id>" entries (phrase/comic series) are matched by video id from plan/produced.json or config.comicMains
  const prod = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'plan', 'produced.json'), 'utf8'));
  const idOf = (key) => { const id = key.slice(8); const u = cfg.comicMains?.[id] || prod[key]?.url || ''; return u.split('youtu.be/')[1] || null; };
  for (const [title, forms] of Object.entries(plan)) {
    const vids = forms.map((f) => (f.startsWith('phrases:') ? videos.find((v) => v.id === idOf(f) && !(v.status.privacyStatus === 'private' && !v.status.publishAt)) : byForm[f])).filter(Boolean);
    if (!vids.length) continue;
    let pl = mine.find((p) => p.snippet.title === title), fresh = false;
    if (!pl) {
      pl = (await yt.playlists.insert({ part: ['snippet', 'status'], requestBody: { snippet: { title, description: cfg.playlistDescription?.[title] || cfg.playlistDescription?.[lang] || '', defaultLanguage: lang }, status: { privacyStatus: 'public' } } })).data;
      console.log(`  ＋ playlist "${title}"`); fresh = true;
    }
    // a just-created playlist can take a few seconds to become visible → retry on "not found"
    const retry = async (fn) => { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i < 6 && !/quota/i.test(e.message)) await new Promise((r) => setTimeout(r, 3000 * (i + 1))); else throw e; } } };
    const items = fresh ? [] : (await retry(() => yt.playlistItems.list({ part: ['contentDetails'], playlistId: pl.id, maxResults: 50 }))).data.items.map((i) => i.contentDetails.videoId);
    let pos = 0;
    for (const v of vids) {
      if (!items.includes(v.id)) {
        await retry(() => yt.playlistItems.insert({ part: ['snippet'], requestBody: { snippet: { playlistId: pl.id, position: Math.min(pos, items.length), resourceId: { kind: 'youtube#video', videoId: v.id } } } }));
        items.splice(Math.min(pos, items.length), 0, v.id);
        console.log(`  ✔ "${title}" ← ${v.snippet.title.slice(0, 40)}`);
      }
      pos = items.indexOf(v.id) + 1;
    }
  }
}

const AFF = {
  ko: { disclosure: '※ 아래 링크로 구매하시면 채널에 수수료가 지급될 수 있습니다. 가격은 동일합니다.', esim: '📱 eSIM', pickup: '🚆 공항 픽업·교통', hotel: '🏨 호텔', tour: '🎟 투어·입장권',
        cta: '🎓 연습 시험 시작(무료)', ctaNote: '※ 이 채널은 Mockday를 만드는 사람들이 운영합니다.' },
  en: { disclosure: '※ Links below may earn this channel a commission at no extra cost to you.', esim: '📱 eSIM', pickup: '🚆 Airport transfer', hotel: '🏨 Hotels', tour: '🎟 Tours & tickets',
        cta: '🎓 Try a free practice test', ctaNote: '※ This channel is run by the people who make Wren.' },
};
const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };
// own-product channels (wren, testhub): cfg.affiliate.default[<channel>] = { cta } — the channel's own site, no commission
async function affiliate(yt, videos, lang, seo, ch) {
  let n = 0;
  for (const v of videos) {
    const sn = v.snippet;
    // drop placeholder links (".../REPLACE...") and their old disclosure line, then add the real block once
    const t0 = AFF[(sn.defaultLanguage || lang).slice(0, 2)] || AFF.en;
    const base = sn.description.split('\n').filter((x) => !/REPLACE/.test(x) && x !== t0.disclosure);
    if (/tpk\.lv|tp\.st/.test(base.join('\n'))) continue;   // already has real affiliate links
    sn.description = base.join('\n');
    const l = (sn.defaultLanguage || lang).slice(0, 2); const t = { ...(AFF[l] || AFF.en), ...(ch && cfg.channelText?.[ch]?.ctaNote ? { ctaNote: cfg.channelText[ch].ctaNote } : {}) };   // channel's own "run by the makers" line (testhub → Mockday)
    const form = guessForm(seo, l, `${sn.title} ${(sn.tags || []).join(' ')}`);
    const country = form && cfg.affiliateByForm?.[form];
    const aff = (country && cfg.affiliate?.default?.[country]) || (ch && cfg.affiliate?.default?.[ch]) || cfg.affiliate?.fallback || {};
    if (aff.cta && hostOf(aff.cta) && sn.description.includes(hostOf(aff.cta))) continue;   // already links the channel's own site
    const comm = ['esim', 'pickup', 'hotel', 'tour'].filter((k) => aff[k]).map((k) => `${t[k]}: ${aff[k]}`);
    const lines = [...(aff.cta ? [`${t.cta}: ${aff.cta}`, t.ctaNote] : []), ...(comm.length ? [t.disclosure, ...comm] : [])];   // own-product note instead of the commission disclosure when only cta is present
    if (!lines.length) continue;
    const d = sn.description.split('\n');
    const at = Math.max(0, d.findIndex((x) => /^📌/.test(x)) + 1) || Math.min(2, d.length);   // right after the official-site line
    d.splice(at, 0, ...lines, '');
    await updateVideo(yt, { part: ['snippet'], requestBody: { id: v.id, snippet: { title: sn.title, description: d.join('\n').slice(0, 4990), tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage } } });
    n++; console.log(`  ✔ affiliate → ${v.id} (${form || 'general'})  ${sn.title.slice(0, 40)}`);
  }
  console.log(`  affiliate: ${n} video(s) updated`);
}
// paidlabel (only with --only paidlabel; owner OK 2026-12-04): a form with a fee must not say "(무료)"/"(free)" on its official-site line
async function paidLabel(yt, videos) {
  const re = new RegExp(cfg.paidTitlePattern || 'ESTA|UK ETA|영국 ETA|e-?Visa|전자비자', 'i'); let n = 0;
  for (const v of videos) {
    const sn = v.snippet; if (!re.test(sn.title)) continue;
    const d = sn.description.replace(/^(📌 공식 사이트)\s*\(무료\)/m, '$1').replace(/^(📌 Official site)\s*\(free\)/im, '$1'); if (d === sn.description) continue;
    await updateVideo(yt, { part: ['snippet'], requestBody: { id: v.id, snippet: { title: sn.title, description: d, tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage } } });
    sn.description = d; n++; console.log(`  ✔ paid label → ${v.id} (${v.status.privacyStatus})  ${sn.title.slice(0, 50)}`);
  }
  console.log(`  paidlabel: ${n} video(s) updated`);
}
// linkcheck (only with --only linkcheck, read-only): are the links in every public description alive, and does YouTube render them as clickable?
const linkCache = new Map();
async function alive(u) {
  if (linkCache.has(u)) return linkCache.get(u);
  let out; try { const r = await fetch(u, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36' }, signal: AbortSignal.timeout(20000) }); out = { ok: r.status < 400 || (r.status === 403 && /klook\.com/.test(r.url)), status: r.status, final: r.url.split('?')[0].slice(0, 90) }; } catch (e) { out = { ok: false, status: 'ERR ' + (e.cause?.code || e.name), final: '' }; }
  linkCache.set(u, out); return out;
}
async function linkCheck(videos, ch) {
  let vids = 0, bad = 0, notClickable = 0, unknown = 0;
  for (const v of videos) {
    if (v.status.privacyStatus !== 'public') continue; vids++;
    const urls = [...new Set((v.snippet.description.match(/https?:\/\/[^\s)]+/g) || []))];
    const isShort = /#shorts/i.test(v.snippet.title);
    let click = '?';
    try { const h = await (await fetch(`https://www.youtube.com/watch?v=${v.id}&hl=en`, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36', 'accept-language': 'en', cookie: 'CONSENT=YES+1; SOCS=CAI' }, signal: AbortSignal.timeout(20000) })).text();
      if (/"attributedDescription"|"shortDescription"/.test(h)) click = urls.length ? (/"commandRuns"\s*:\s*\[/.test(h.split('"attributedDescription"')[1]?.slice(0, 60000) || '') || /redirect\?event=video_description/.test(h) ? 'yes' : 'NO') : '-'; } catch { /* unknown */ }
    if (click === 'NO') notClickable++; if (click === '?') unknown++;
    const dead = []; for (const u of urls) { const r = await alive(u); if (!r.ok) dead.push(`${u} (${r.status})`); }
    bad += dead.length;
    console.log(`  LINK ${ch} ${v.id} ${isShort ? 'short' : 'main '} links ${String(urls.length).padStart(2)} clickable ${click.padEnd(3)} dead ${dead.length}${dead.length ? ' → ' + dead.join(' , ') : ''}  ${v.snippet.title.slice(0, 40)}`);
  }
  console.log(`  LINK ${ch} TOTAL public ${vids}, dead links ${bad}, not clickable ${notClickable}, unknown ${unknown}`);
  for (const [u, r] of linkCache) console.log(`  URL ${r.ok ? 'ok ' : 'BAD'} ${String(r.status).padEnd(4)} ${u.slice(0, 110)} → ${r.final}`);
}
// relink (only with --only relink): a description that still links a replaced (now private) video gets the new video's link (plan/replacements.json)
async function relink(yt, videos) {
  const f = path.join(__dirname, '..', 'plan', 'replacements.json'); if (!fs.existsSync(f)) return;
  const idOf = (u) => String(u || '').split('youtu.be/')[1]; const map = Object.values(JSON.parse(fs.readFileSync(f, 'utf8'))).filter((r) => idOf(r.old) && idOf(r.new));
  let n = 0;
  for (const v of videos) {
    const sn = v.snippet; let d = sn.description;
    for (const r of map) if (v.id !== idOf(r.old)) d = d.split(idOf(r.old)).join(idOf(r.new));
    if (d === sn.description) continue;
    await updateVideo(yt, { part: ['snippet'], requestBody: { id: v.id, snippet: { title: sn.title, description: d, tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage } } });
    sn.description = d; n++; console.log(`  ✔ relinked → ${v.id} (${v.status.privacyStatus})  ${sn.title.slice(0, 50)}`);
  }
  console.log(`  relink: ${n} video(s) updated`);
}
// subscribe: add the one-tap subscribe link to descriptions that lack it (after the "subscribe" sentence, else before hashtags)
async function subscribeLink(yt, videos, ch, lang) {
  const { subLine } = require('./metadata'); let n = 0;
  for (const v of videos) {
    const sn = v.snippet; if (/sub_confirmation=1/.test(sn.description)) continue;
    /* only videos people can find: an unlisted or private video (the Wren site videos, up to 60 a day) cost 50 quota units
       each here and used up the day's shared 10,000 (5,000 on 12-28 and 12-30); a scheduled video gets its line once public */
    if (v.status?.privacyStatus !== 'public') continue;
    const line = subLine(cfg, ch, (sn.defaultLanguage || lang).slice(0, 2)); if (!line) continue;
    const d = sn.description.split('\n');
    let at = d.findIndex((x) => /^(구독하면|Subscribe —)/.test(x)); at = at >= 0 ? at + 1 : d.findIndex((x) => x.trim().startsWith('#'));
    if (at < 0) d.push('', line); else d.splice(at, 0, line);
    await updateVideo(yt, { part: ['snippet'], requestBody: { id: v.id, snippet: { title: sn.title, description: d.join('\n').slice(0, 4990), tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage } } });
    sn.description = d.join('\n'); n++; console.log(`  ✔ subscribe link → ${v.id}  ${sn.title.slice(0, 40)}`);
  }
  console.log(`  subscribe: ${n} video(s) updated`);
}
// year (only with --only year; owner 2026-12-12 "2027 version"): the same video keeps its URL — only the year in the title changes
// (previous year → cfg.titleYear), also in localized titles. Channels: cfg.titleYearChannels. Most-watched first, at most YEAR_MAX
// updates per run (default 20, 50 quota units each); YEAR_DRY=1 only lists. Run it after the day's uploads or right after the quota reset.
async function titleYear(yt, videos, ch) {
  const to = String(cfg.titleYear || '');
  if (!/^\d{4}$/.test(to) || !(cfg.titleYearChannels || []).includes(ch)) return;
  const from = String(Number(to) - 1), has = (s) => new RegExp(`(?<![\\d.])${from}(?![\\d.])`).test(s || ''), swap = (s) => s.replace(new RegExp(`(?<![\\d.])${from}(?![\\d.])`, 'g'), to);
  const dry = process.env.YEAR_DRY === '1', max = Number(process.env.YEAR_MAX || 20);
  const hit = videos.filter((v) => v.status.privacyStatus === 'public' && has(v.snippet.title)).sort((a, b) => Number(b.statistics?.viewCount || 0) - Number(a.statistics?.viewCount || 0));
  console.log(`  YEAR ${ch}: ${hit.length} public title(s) with ${from}${dry ? ' (dry run — nothing changed)' : `, updating up to ${max}`}`);
  let n = 0;
  for (const v of hit) {
    const sn = v.snippet, title = swap(sn.title).slice(0, 100);
    if (dry || n >= max) { console.log(`  YEAR ${ch} ${dry ? 'would' : 'left '} ${v.id}  ${sn.title}  →  ${title}`); continue; }
    const loc = (await yt.videos.list({ part: ['localizations'], id: [v.id] })).data.items?.[0]?.localizations || {};
    const locHit = Object.values(loc).some((l) => has(l.title));
    for (const l of Object.values(loc)) if (has(l.title)) l.title = swap(l.title).slice(0, 100);
    await updateVideo(yt, { part: locHit ? ['snippet', 'localizations'] : ['snippet'], requestBody: { id: v.id, snippet: { title, description: sn.description, tags: sn.tags, categoryId: sn.categoryId, defaultLanguage: sn.defaultLanguage }, ...(locHit ? { localizations: loc } : {}) } });
    n++; console.log(`  YEAR ${ch} ✔ ${v.id}  ${sn.title}  →  ${title}${locHit ? '  (+ localized titles)' : ''}`);
  }
  if (!dry) console.log(`  YEAR ${ch}: ${n} updated, ${Math.max(0, hit.length - n)} left`);
}

// watermark: the small channel button shown on every video (viewers tap it to subscribe). Only with --only watermark.
async function watermark(yt, ch) {
  const id = cfg.channelIds?.[ch]; const file = path.join(__dirname, '..', 'assets', 'watermark', `${ch}.png`);
  if (!id || !fs.existsSync(file)) { console.log(`  watermark: skipped (${!id ? 'no channel id' : 'no image ' + file})`); return; }
  await yt.watermarks.set({ channelId: id, requestBody: { timing: { type: 'offsetFromStart', offsetMs: 15000 } }, media: { mimeType: 'image/png', body: fs.createReadStream(file) } });
  console.log(`  ✔ watermark set for ${ch} (appears 15 s into every video)`);
}
async function checkLinks() {
  const urls = new Set(); const all = [cfg.affiliate?.fallback, ...Object.values(cfg.affiliate?.default || {})];
  for (const a of all) for (const [k, u] of Object.entries(a || {})) if (/^https?:/.test(u)) urls.add(`${k}|${u}`);
  for (const x of urls) {
    const [k, u] = x.split('|');
    let loc = ''; try { const r = await fetch(u, { redirect: 'manual' }); loc = r.headers.get('location') || `(status ${r.status})`; } catch (e) { loc = 'ERR ' + e.message; }
    const target = decodeURIComponent(loc).match(/https?:\/\/(www\.)?(airalo|klook|agoda)[^\s&"]*/i)?.[0] || loc.slice(0, 160);
    console.log(`  link ${k.padEnd(6)} ${u} → ${target}`);
  }
}

(async () => {
  const seo = loadSeo(cfg);
  if (want('links')) await checkLinks();
  const chans = Object.entries(cfg.channelIds || { ko: null, en: null }).filter(([ch]) => !(cfg.vocabChannels || []).includes(ch));   // vocab-comic channels: not maintained here
  for (const [ch] of chans) {
    // token file missing: an ESTABLISHED channel (channelIds entry set, e.g. ko/en) → error (exit 1); a channel not set up yet
    // (channelIds entry empty, e.g. wren/testhub before check-tokens) → skipped with one log line
    if (!fs.existsSync(path.join(__dirname, 'secrets', `token-${ch}.json`))) {
      if (cfg.channelIds?.[ch]) { console.error(`  ✖ channel ${ch}: token file missing (secret YT_REFRESH_TOKEN_${ch.toUpperCase()}) although channelIds.${ch} is set — established channel, not skipping silently`); process.exitCode = 1; }
      else console.log(`▶ channel ${ch}: skipped (not set up yet — no token and channelIds.${ch} is empty; add secret YT_REFRESH_TOKEN_${ch.toUpperCase()}, run check-tokens, fill channelIds)`);
      continue;
    }
    const lang = cfg.channelLang?.[ch] || (['ko', 'en'].includes(ch) ? ch : 'en');   // description language of that channel (ko/en: token key == language)
    console.log(`▶ channel ${ch}`);
    try {
      const yt = google.youtube({ version: 'v3', auth: await authorize(ch) });
      const videos = await ourVideos(yt);
      if (only && want('stats')) {   // read-only: views per video (only when asked: --only stats)
        let pub = 0, views = 0;
        for (const v of videos) { const p = v.status.privacyStatus, n = Number(v.statistics?.viewCount || 0); if (p === 'public') { pub++; views += n; }
          console.log(`  STAT ${ch} ${p.padEnd(8)} ${String(n).padStart(6)} views  ${(v.snippet.publishedAt || '').slice(0, 10)}  ${v.status.publishAt ? '(scheduled ' + v.status.publishAt.slice(0, 16) + ') ' : ''}${v.id}  ${v.snippet.title.slice(0, 60)}`); }
        console.log(`  STAT ${ch} TOTAL public ${pub} of ${videos.length} uploaded, ${views} views`);
        try { const st = (await yt.channels.list({ part: ['statistics'], mine: true })).data.items?.[0]?.statistics || {}; console.log(`  STAT ${ch} CHANNEL subscribers ${st.hiddenSubscriberCount ? 'hidden' : st.subscriberCount} · all-time views ${st.viewCount}`); } catch (e) { console.log(`  STAT ${ch} CHANNEL (subscribers unavailable: ${e.message.slice(0, 80)})`); }
      }
      if (want('disclosure')) await disclosure(yt, videos, lang);
      if (want('playlists')) await playlists(yt, videos, lang, seo, ch);
      if (want('affiliate')) await affiliate(yt, videos, lang, seo, ch);
      if (want('subscribe')) await subscribeLink(yt, videos, ch, lang);
      if (only && want('paidlabel')) await paidLabel(yt, videos);
      if (only && want('relink')) await relink(yt, videos);
      if (only && want('linkcheck')) await linkCheck(videos, ch);
      if (only && want('watermark')) await watermark(yt, ch);
      if (only && want('year')) await titleYear(yt, videos, ch);
    } catch (e) {
      const msg = e?.response?.data?.error?.message || e.message;
      // daily YouTube API quota used up (e.g. a day of extra manual uploads): maintain is idempotent and the next run catches up,
      // so warn instead of failing the run (and mailing the owner). Other errors still fail.
      if (/quota/i.test(msg)) console.log(`  ⚠ ${ch}: YouTube API quota used up for today — skipped, next run catches up`);
      else { console.error(`  ✖ ${ch}: ${msg}`); process.exitCode = 1; }
    }
  }
})();
