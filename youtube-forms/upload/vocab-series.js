// Vocab comics: series playlists, previous/next links and the made-for-kids flag (owner 2026-12-09, items #4 and #9).
//  - one public playlist per channel and series ("<series name> · <badge>"), videos appended in publish order (= unit order)
//  - a short block at the top of each description: 📚 whole series · ⬅ previous · ➡ next; the previous video gets its ➡ link
//    when the next one goes up
//  - JR (elementary) videos are marked made for kids: child characters + simple language = content for children (COPPA);
//    YouTube then turns off comments, the notification bell and end screens on those videos
// Used after an upload by upload/vocab-comic.js, and on its own with --series-link <videoId> for videos already up.
// Quota (one video): about 155 units (2 list calls, playlist add 50, own description 50, previous description 50; +50 for a
// new playlist, +50 for an existing JR video's kids flag).
const fs = require('fs');
const path = require('path');
const ST = require('./series-title');

// owner 2026-12-23 (OWNER-RULES §71): category playlists + numbered titles from plan/series.json, shared with upload/organize.js.
// Used only when config.ci.json "seriesTitles" is true (switched on together with the first organize.js --apply), so a
// new upload is born with its number ("아이엘츠 주제별 영단어 4과 · …") and lands in the renamed playlist.
// → { playlist, line, main: [templates], short: [templates] } or null (old behaviour)
function seriesNames(cfg, channel, series, lang) {
  if (!cfg || cfg.seriesTitles !== true) return null;
  let S; try { S = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'plan', 'series.json'), 'utf8')); } catch { return null; }
  const C = S.channels?.[channel], cat = C?.categories?.find((c) => c.match?.vocab === series);
  const l = String(lang).toLowerCase().startsWith('zh') ? 'zh' : String(lang).slice(0, 2), t = cat?.titles?.[l];
  if (!cat || !t) return null;
  return { playlist: cat.playlist[C.lang] || Object.values(cat.playlist)[0], description: cat.description?.[C.lang] || '', line: S.seriesLine?.[l], main: t.main, short: t.short };
}
// numbered title for a new vocab upload; null → caller keeps its old title
function seriesTitleFor(cfg, { channel, series, lang, n, short = false, vars = {} }) {
  const N = seriesNames(cfg, channel, series, lang); if (!N) return null;
  return ST.formatTitle(short ? N.short : N.main, { ...vars, n });
}

const MARK = /^(📚|⬅|➡) /u;
function withBlock(desc, { all, prev, next }, S) {
  const body = String(desc || '').split('\n').filter((l) => !MARK.test(l)).join('\n').replace(/^\s*\n/, '');
  const block = [all && `📚 ${S.allEp}: https://www.youtube.com/playlist?list=${all}`, prev && `⬅ ${S.prevEp}: https://youtu.be/${prev}`,
    next && `➡ ${S.nextEp}: https://youtu.be/${next}`].filter(Boolean);
  return (block.length ? `${block.join('\n')}\n\n${body}` : body).slice(0, 4990);
}

async function ensurePlaylist(yt, title, description, lang, aliases = []) {
  let pageToken; const all = [];
  do {
    const r = await yt.playlists.list({ part: ['snippet'], mine: true, maxResults: 50, pageToken });
    const hit = r.data.items.find((p) => p.snippet.title === title); if (hit) return hit.id;
    all.push(...r.data.items); pageToken = r.data.nextPageToken;
  } while (pageToken);
  const old = all.find((p) => aliases.includes(p.snippet.title)); if (old) return old.id;   // not renamed yet (organize.js renames it)
  const r = await yt.playlists.insert({ part: ['snippet', 'status'], requestBody: { snippet: { title, description, defaultLanguage: lang }, status: { privacyStatus: 'public' } } });
  console.log(`  + playlist "${title}" ${r.data.id}`);
  return r.data.id;
}

async function itemsOf(yt, playlistId) {
  const out = []; let pageToken;
  do {
    const r = await yt.playlistItems.list({ part: ['snippet'], playlistId, maxResults: 50, pageToken });
    r.data.items.forEach((it) => out.push(it.snippet.resourceId.videoId)); pageToken = r.data.nextPageToken;
  } while (pageToken);
  return out;
}

async function editDescription(yt, id, links, S) {
  const v = (await yt.videos.list({ part: ['snippet'], id: [id] })).data.items?.[0]; if (!v) return false;
  const description = withBlock(v.snippet.description, links, S); if (description === v.snippet.description) return false;
  const { title, tags, categoryId, defaultLanguage, defaultAudioLanguage } = v.snippet;
  await yt.videos.update({ part: ['snippet'], requestBody: { id, snippet: { title, description, tags, categoryId, defaultLanguage, defaultAudioLanguage } } });
  return true;
}

async function setKids(yt, id, kids) {
  const v = (await yt.videos.list({ part: ['status'], id: [id] })).data.items?.[0]; if (!v) return false;
  if (Boolean(v.status.selfDeclaredMadeForKids) === kids) return false;
  // status is replaced as a whole: send every field back, only the kids flag changed
  const { privacyStatus, embeddable, license, publicStatsViewable, publishAt, containsSyntheticMedia } = v.status;
  await yt.videos.update({ part: ['status'], requestBody: { id, status: { privacyStatus, embeddable, license, publicStatsViewable, containsSyntheticMedia, selfDeclaredMadeForKids: kids, ...(privacyStatus === 'private' && publishAt ? { publishAt } : {}) } } });
  return true;
}

// series: JR/AD/TC/IE/TF · S: strings.json for the video's language · lang: YouTube language code of the edition
async function linkSeries({ channel, videoId, series, S, lang, kids, cfg }) {
  const { google } = require('googleapis'); const { authorize } = require('./auth');
  const yt = google.youtube({ version: 'v3', auth: await authorize(channel) });
  const name = S.series[series] || series, oldTitle = `${name} · ${S.badge}`, N = seriesNames(cfg, channel, series, lang);
  if (N?.line) S = { ...S, allEp: N.line.replace(/^📚\s*/u, '').replace(/[:：]\s*\{url\}$/, '') };
  const pl = N ? await ensurePlaylist(yt, N.playlist, N.description, lang, [oldTitle]) : await ensurePlaylist(yt, oldTitle, `${S.badge} — ${name}`, lang);
  let ids = await itemsOf(yt, pl);
  if (!ids.includes(videoId)) { await yt.playlistItems.insert({ part: ['snippet'], requestBody: { snippet: { playlistId: pl, resourceId: { kind: 'youtube#video', videoId } } } }); ids = [...ids, videoId]; }
  const k = ids.indexOf(videoId), prev = ids[k - 1] || null, next = ids[k + 1] || null;
  const own = await editDescription(yt, videoId, { all: pl, prev, next }, S);
  const back = prev ? await editDescription(yt, prev, { all: pl, prev: ids[k - 2] || null, next: videoId }, S) : false;
  const kid = kids != null ? await setKids(yt, videoId, kids) : false;
  console.log(`✔ series ${series} ${lang} ${videoId}: playlist ${pl} (#${k + 1}), prev ${prev || '-'}, next ${next || '-'}${own ? ', description updated' : ''}${back ? ', previous linked' : ''}${kid ? `, made for kids ${kids}` : ''}`);
}

module.exports = { linkSeries, withBlock, seriesNames, seriesTitleFor };
