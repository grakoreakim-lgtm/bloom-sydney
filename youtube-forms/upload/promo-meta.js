#!/usr/bin/env node
// Metadata-only mode of the promo-upload workflow (mode=meta): change the title / description / tags / privacy of videos that are
// already on the wren or testhub channel, without uploading anything.
//   node upload/promo-meta.js <meta.json>            → dry run: prints old → new for every item, changes nothing (the default)
//   node upload/promo-meta.js <meta.json> --apply    → really calls videos.update
// meta.json is a JSON array: [ { channel: 'wren'|'testhub', youtubeId, title?, description?, tags?, privacyStatus? } ]
//   - a field that is left out keeps the video's current value (tags too: a snippet update would otherwise wipe them; [] clears them)
//   - privacyStatus: private | unlisted | public — sent as a separate status update that keeps the other status fields
// Guards: every item is validated (keys, channel, id, lengths, the same blocked-word check as promo-upload) BEFORE any API call, and
// one bad item stops the whole run; the token must belong to channelIds[channel]; the video's snippet.channelId must equal
// channelIds[channel]. No window guard (no upload, no quota pressure: videos.list 1 unit + videos.update 50 units per part).
// Never prints tokens. Results go to stdout and promo-meta-results.json (workflow artifact, not committed); failed=<n> → $GITHUB_OUTPUT.
const fs = require('fs');
const path = require('path');
const { PRIVATE } = require('./promo-guard');

const CHANNELS = ['wren', 'testhub'];   // the only tokens the promo-upload workflow writes (auth.js would wait for a browser login otherwise)
const ALLOWED = ['channel', 'youtubeId', 'title', 'description', 'tags', 'privacyStatus'];
const PRIVACY = ['private', 'unlisted', 'public'];
const clip = (s, n = 80) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const sameTags = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
// YouTube counts a tag with a space as if it were quoted, plus a comma between tags; the whole list must stay within 500 characters
const tagsLength = (tags) => tags.reduce((n, t) => n + t.length + (/\s/.test(t) ? 2 : 0), 0) + Math.max(0, tags.length - 1);

// all problems in the file, before anything is sent to YouTube
function validate(items, channelIds) {
  const errors = [];
  if (!Array.isArray(items) || !items.length) return ['meta.json must be a non-empty JSON array'];
  const seen = new Set();
  items.forEach((it, i) => {
    const at = `item ${i + 1}${it && it.youtubeId ? ` (${it.youtubeId})` : ''}`;
    const err = (m) => errors.push(`${at}: ${m}`);
    if (!it || typeof it !== 'object' || Array.isArray(it)) return err('not an object');
    for (const k of Object.keys(it)) if (!ALLOWED.includes(k)) err(`key "${k}" not allowed`);
    if (!CHANNELS.includes(it.channel)) err(`channel must be one of ${CHANNELS.join(', ')}`);
    else if (!channelIds[it.channel]) err(`channelIds.${it.channel} is empty in config.ci.json`);
    if (typeof it.youtubeId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(it.youtubeId)) err('youtubeId must be an 11-character video id');
    else if (seen.has(it.youtubeId)) err('youtubeId appears twice'); else seen.add(it.youtubeId);
    if (!['title', 'description', 'tags', 'privacyStatus'].some((k) => it[k] !== undefined)) err('nothing to change');
    if (it.title !== undefined) {
      if (typeof it.title !== 'string' || !it.title.trim()) err('title must be a non-empty string');
      else if (it.title.length > 100) err(`title is ${it.title.length} characters (max 100)`);
      else if (/[<>]/.test(it.title)) err('title contains < or > (YouTube rejects them)');
    }
    if (it.description !== undefined) {
      if (typeof it.description !== 'string') err('description must be a string');
      else if (Buffer.byteLength(it.description, 'utf8') > 5000) err('description is over 5000 bytes');
      else if (/[<>]/.test(it.description)) err('description contains < or > (YouTube rejects them)');
    }
    if (it.tags !== undefined) {
      if (!Array.isArray(it.tags) || it.tags.some((t) => typeof t !== 'string' || !t.trim())) err('tags must be an array of non-empty strings');
      else if (tagsLength(it.tags) > 500) err(`tags are ${tagsLength(it.tags)} characters (max 500)`);
    }
    if (it.privacyStatus !== undefined && !PRIVACY.includes(it.privacyStatus)) err(`privacyStatus must be one of ${PRIVACY.join(', ')}`);
    const text = [it.title, it.description, Array.isArray(it.tags) ? it.tags.join(' ') : ''].filter((x) => typeof x === 'string').join('\n');
    const hit = PRIVATE.exec(text); if (hit) err(`text contains "${hit[0]}" — refusing`);
  });
  return errors;
}

// short summary of a description change: sizes, lines added / removed, the first changed line (new text)
function descSummary(a = '', b = '') {
  if (a === b) return 'unchanged';
  const A = a.split('\n'), B = b.split('\n');
  const count = (xs) => xs.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
  const ca = count(A), cb = count(B); let added = 0, removed = 0;
  for (const [x, n] of cb) added += Math.max(0, n - (ca.get(x) || 0));
  for (const [x, n] of ca) removed += Math.max(0, n - (cb.get(x) || 0));
  let i = 0; while (i < A.length && i < B.length && A[i] === B[i]) i++;
  return `${a.length} → ${b.length} chars, lines +${added} −${removed}, first change at line ${i + 1}: «${clip(B[i] ?? '(removed)')}»`;
}

// what to send for one item, given the video as videos.list(part=snippet,status) returned it
function plan(item, video, expectChannel) {
  if (!video || !video.snippet) return { error: 'video not found (or not visible to this channel token)' };
  if (video.snippet.channelId !== expectChannel) return { error: `video belongs to channel ${video.snippet.channelId}, not channelIds.${item.channel} — refusing` };
  const old = video.snippet, st = video.status || {};
  const snippet = { title: item.title ?? old.title, description: item.description ?? old.description ?? '', categoryId: old.categoryId };
  const tags = item.tags !== undefined ? item.tags : old.tags;   // absent → keep: videos.update part=snippet would wipe them
  if (tags !== undefined) snippet.tags = tags;
  if (old.defaultLanguage) snippet.defaultLanguage = old.defaultLanguage;
  if (old.defaultAudioLanguage) snippet.defaultAudioLanguage = old.defaultAudioLanguage;
  const snippetChanged = snippet.title !== old.title || snippet.description !== (old.description ?? '') || !sameTags(tags, old.tags);
  const lines = [
    `  title: ${snippet.title === old.title ? `unchanged «${clip(old.title, 100)}»` : `«${clip(old.title, 100)}» → «${clip(snippet.title, 100)}»`}`,
    `  description: ${descSummary(old.description ?? '', snippet.description)}`,
    `  tags: ${sameTags(tags, old.tags) ? `unchanged (${(old.tags || []).length})` : `${(old.tags || []).length} → ${(tags || []).length}  +[${(tags || []).filter((t) => !(old.tags || []).includes(t)).join(', ')}] −[${(old.tags || []).filter((t) => !(tags || []).includes(t)).join(', ')}]`}`,
  ];
  let status = null;
  if (item.privacyStatus && item.privacyStatus !== st.privacyStatus) {
    // keep every other status field; publishAt is dropped on purpose so a video set to private is not published later by its schedule
    status = { privacyStatus: item.privacyStatus, embeddable: st.embeddable, license: st.license, publicStatsViewable: st.publicStatsViewable,
      selfDeclaredMadeForKids: st.selfDeclaredMadeForKids ?? st.madeForKids ?? false, containsSyntheticMedia: st.containsSyntheticMedia };
    for (const k of Object.keys(status)) if (status[k] === undefined) delete status[k];
    lines.push(`  privacy: ${st.privacyStatus} → ${item.privacyStatus}${st.publishAt ? ` (scheduled publishAt ${st.publishAt} is removed)` : ''}`);
  } else lines.push(`  privacy: unchanged (${st.privacyStatus})${item.privacyStatus ? '' : ' — not requested'}`);
  return { snippet: snippetChanged ? snippet : null, status, lines };
}

// ytFor(channel) → a googleapis youtube v3 client (mocked in the tests)
async function run(items, { channelIds, ytFor, apply = false, log = console.log }) {
  const errors = validate(items, channelIds);
  if (errors.length) { errors.forEach((e) => log(`✖ ${e}`)); log('✖ nothing changed — fix meta.json first'); return { results: errors.map((e) => ({ failed: e })), failed: errors.length }; }
  log(apply ? `APPLY: ${items.length} video(s)` : `DRY RUN: ${items.length} video(s) — nothing is changed (run with dry_run=false to apply)`);
  const clients = {}; const results = []; let failed = 0;
  for (const it of items) {
    const expectChannel = channelIds[it.channel];
    try {
      if (!clients[it.channel]) clients[it.channel] = (async () => {
        const yt = await ytFor(it.channel);
        // the token must be the channel's own: tags are only returned to the owner, and keeping them depends on that
        const me = (await yt.channels.list({ part: ['id'], mine: true })).data.items?.[0]?.id;
        if (me !== expectChannel) throw new Error(`token for "${it.channel}" points to channel ${me} — re-issue YT_REFRESH_TOKEN_${it.channel.toUpperCase()}`);
        return yt;
      })();
      const yt = await clients[it.channel];
      const video = (await yt.videos.list({ part: ['snippet', 'status'], id: [it.youtubeId] })).data.items?.[0];
      const p = plan(it, video, expectChannel);
      if (p.error) throw new Error(p.error);
      log(`→ ${it.youtubeId} (${it.channel})`); p.lines.forEach((l) => log(l));
      const r = { channel: it.channel, youtubeId: it.youtubeId, snippet: p.snippet ? (apply ? 'updated' : 'would update') : 'unchanged', privacy: p.status ? `${video.status.privacyStatus} → ${p.status.privacyStatus}${apply ? '' : ' (dry)'}` : 'unchanged' };
      if (apply && p.snippet) await yt.videos.update({ part: ['snippet'], requestBody: { id: it.youtubeId, snippet: p.snippet } });
      if (apply && p.status) await yt.videos.update({ part: ['status'], requestBody: { id: it.youtubeId, status: p.status } });
      if (!p.snippet && !p.status) log('  nothing to change');
      else log(apply ? `  ✓ https://youtu.be/${it.youtubeId}` : '  (dry run — not sent)');
      results.push(r);
    } catch (e) { failed++; log(`✖ ${it.youtubeId}: ${String(e.message).slice(0, 200)}`); results.push({ channel: it.channel, youtubeId: it.youtubeId, failed: String(e.message).slice(0, 200) }); }
  }
  return { results, failed };
}

if (require.main === module) {
  const [metaPath] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const apply = process.argv.includes('--apply');
  const setOut = (k, v) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
  (async () => {
    let out = { results: [], failed: 1 };
    try {
      if (!metaPath) throw new Error('usage: promo-meta.js <meta.json> [--apply]');
      const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.ci.json'), 'utf8'));
      const items = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      const ytFor = async (ch) => {   // loaded lazily: a meta.json mistake is reported before anything else is needed
        if (!fs.existsSync(path.join(__dirname, 'secrets', `token-${ch}.json`))) throw new Error(`no token for "${ch}" (YT_REFRESH_TOKEN_${ch.toUpperCase()})`);
        const { google } = require('googleapis'); const { authorize } = require('./auth');
        return google.youtube({ version: 'v3', auth: await authorize(ch) });
      };
      out = await run(items, { channelIds: cfg.channelIds || {}, ytFor, apply });
    } catch (e) { console.error('✖ ' + String(e.message).slice(0, 200)); }
    fs.writeFileSync('promo-meta-results.json', JSON.stringify(out.results, null, 1));
    setOut('failed', out.failed);
    console.log(`RESULTS ${apply ? 'apply' : 'dry-run'} failed=${out.failed} ` + JSON.stringify(out.results.map((x) => [x.youtubeId, x.failed || `${x.snippet}; privacy ${x.privacy}`])));
    if (out.failed) process.exit(1);
  })();
}

module.exports = { validate, plan, run, descSummary };
