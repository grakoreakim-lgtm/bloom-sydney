#!/usr/bin/env node
// Vocabulary comic episode (MASTER_PROMPT_v2 §5, HANDOFF final): one unit folder → one 16:9 video.
//   node upload/vocab-comic.js vocab/units/JR/U01 [--channel ko] [--upload] [--public] [--config upload/config.ci.json]
// Input (made elsewhere, never here): <unit>/<CODE>_U<nn>.json, panels/<image>.png|jpg (+ _OPEN/_END/_THUMB), audio/*.mp3.
// This script only assembles: no TTS, no image generation. Counts always come from the JSON.
// Uploads are PRIVATE unless --public is given (the owner asked for that video to go out).

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const chromium = { launch: (...a) => require('playwright').chromium.launch(...a) };   // loaded lazily: --check runs without playwright
const { pickBgm } = require('./mux');

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, 'config.ci.json'), 'utf8'));
const ROOT = path.join(__dirname, '..');
const UNIT = path.resolve(argv.find((a) => !a.startsWith('--') && ![opt('config'), opt('channel'), opt('lang'), opt('srt-for'), opt('video'), opt('native-cc'), opt('flow'), opt('retitle'), opt('series-link'), opt('social'), opt('social-cta')].includes(a)));
const jsonFile = fs.readdirSync(UNIT).find((f) => /^[A-Z]{2}_U\d+\.json$/.test(f));
if (!jsonFile) { console.error(`no <CODE>_U<nn>.json in ${UNIT}`); process.exit(1); }
const U = JSON.parse(fs.readFileSync(path.join(UNIT, jsonFile), 'utf8'));
const ID = jsonFile.replace('.json', '');
const LINKS = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'vocab', 'links.json'), 'utf8')); } catch { return { links: [] }; } })();
const SRTFOR = opt('srt-for');   // subtitles only: this language's text on the timeline of another edition (en), optionally added to --video <id>
const YTLANG = { ko: ['ko', '한국어'], ja: ['ja', '日本語'], zh: ['zh-TW', '繁體中文'], en: ['en', 'English'] };
const addCaption = async (channel, videoId, lang, file) => { const { google } = require('googleapis'); const { authorize } = require('./auth'); const yt = google.youtube({ version: 'v3', auth: await authorize(channel) });
  await yt.captions.insert({ part: ['snippet'], requestBody: { snippet: { videoId, language: YTLANG[lang][0], name: YTLANG[lang][1], isDraft: false } }, media: { mimeType: 'application/x-subrip', body: fs.createReadStream(file) } }); };
// native-language subtitle tracks for an English-edition video: YouTube shows the track that matches the viewer's language, it never translates on its own
const nativeCc = (videoId, channel) => { for (const l of ['ko', 'ja', 'zh']) { if (!fs.existsSync(path.join(UNIT, `${jsonFile.replace('.json', '')}.${l}.json`)) && l !== 'ko') continue;
  try { process.stdout.write(execSync(`node "${__filename}" "${UNIT}" --lang ${l} --srt-for en --video ${videoId} --channel ${channel} --config "${opt('config') || path.join(__dirname, 'config.ci.json')}"`, { stdio: ['ignore', 'pipe', 'pipe'] }).toString()); } catch (e) { console.log(`⚠ ${l} subtitles failed: ${String(e.stdout || e.message).split('\n').slice(-3).join(' ')}`); } } };
if (opt('native-cc')) { nativeCc(opt('native-cc'), opt('channel') || 'testhub'); process.exit(0); }
const LANG = opt('lang') || 'ko';   // ko (base JSON) | ja | zh | en — other languages read <ID>.<lang>.json: { title, words:{word:meaning}, panels:{n:step1} }
const TR = LANG === 'ko' ? null : JSON.parse(fs.readFileSync(path.join(UNIT, `${ID}.${LANG}.json`), 'utf8'));
const CHANNEL = opt('channel') || { ko: 'mdko', ja: 'mdja', zh: 'mdzh', en: 'testhub' }[LANG];
const OUT = path.join(ROOT, 'out', 'vocab', `${ID}-${LANG}`); fs.mkdirSync(OUT, { recursive: true });
const TMP = path.join(OUT, SRTFOR ? '_tmpsrt' : '_tmp'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], shell: '/bin/bash', maxBuffer: 1 << 26 }).toString();
const dur = (f) => Number(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${f}"`).trim());
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let seq = 0; const tmp = (ext) => path.join(TMP, `${String(++seq).padStart(5, '0')}.${ext}`);
const W = 1920, H = 1080, FPS = 30, YEL = '#FFD400', INK = '#1d2433';
const arr = (x) => (Array.isArray(x) ? x : [x]);
const FONT = { ko: "'Noto Sans CJK KR','Pretendard','Noto Sans KR'", ja: "'Noto Sans CJK JP'", zh: "'Noto Sans CJK TC'", en: "'Noto Sans','Noto Sans CJK KR'" }[LANG] + ',system-ui,sans-serif';
const S = require('../vocab/strings.json')[LANG];   // every on-screen and metadata phrase, per language
const T = (k, v = {}) => String(S[k] ?? '').replace(/\{(\w+)\}/g, (m, a) => v[a] ?? m);
const forms1 = (w) => [w, w.replace(/e$/, '') + 'ed', w + 'ed', w + 'd', w + 's', w.replace(/y$/, 'ied'), w.replace(/([^aeiou])y$/, '$1ies'), w + 'es', w + w.slice(-1) + 'ing', w + w.slice(-1) + 'ed', w.replace(/e$/, '') + 'ing', w + 'ing'];
// phrases inflect on their first word: "level off" → "levelled off", "account for" → "accounted for", "lead to" → "led to"
const PAST = { lead: 'led', make: 'made', bring: 'brought', take: 'took', give: 'gave', get: 'got', go: 'went', come: 'came', keep: 'kept', break: 'broke', set: 'set', cut: 'cut', put: 'put' };
const forms = (w) => { const m = w.match(/^(\S+)( .+)$/); return m ? [...new Set([...forms1(w), ...[...forms1(m[1]), PAST[m[1].toLowerCase()] || m[1]].map((x) => x + m[2])])] : forms1(w); };
const reOf = (w) => new RegExp(`\\b(${forms(w).sort((a, b) => b.length - a.length).map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');
const gap = (m) => `( ${m.split(' ').map((x) => x[0] + '_'.repeat(x.length - 1)).join(' ')} )`;
// localize the unit: other languages replace title, meanings and the mixed sentence; the blank line is always derived from it
if (TR) {
  U.title_local = TR.title; U.words.forEach((w) => { w.meaning = TR.words[w.word]; });
  U.panels.forEach((p) => { p.step1 = LANG === 'en' ? p.step3 : TR.panels[p.panel]; p.step2 = arr(p.step1).map((l) => p.target_words.reduce((a, w) => a.replace(LANG === 'en' ? reOf(w) : new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), gap), l)); if (!Array.isArray(p.step1)) p.step2 = p.step2[0]; });
} else { U.title_local = U.title_ko; U.words.forEach((w) => { w.meaning = w.meaning_ko; }); }
U.words.forEach((w) => { w.nuance = TR ? TR.nuances?.[w.word] : w.nuance_ko; });
// exam series (owner 2026-12-09 #8): one or two English synonyms/paraphrases per word — tests reward paraphrase. They live in
// <ID>.en.json "synonyms" (written with the translations) and show in every language edition, on the check card and in the word list.
if (['TC', 'IE', 'TF'].includes(U.series)) { try { const E = JSON.parse(fs.readFileSync(path.join(UNIT, `${ID}.en.json`), 'utf8')).synonyms || {};
  U.words.forEach((w) => { const x = String(E[w.word] || '').trim(); if (x && x.toLowerCase() !== w.word.toLowerCase()) w.synonym = x; }); } catch { /* no en file yet */ } }
// next unit of the same series, for the end-card teaser (owner 2026-12-09 #3): <ID>.next.json { unit, title_ko, title_en } written by
// vocab/import-unit.js when the next unit is already produced; ja/zh titles come from "next" in <ID>.ja/.zh.json. Missing → no teaser.
{ const f = path.join(UNIT, `${ID}.next.json`); const N = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  U.next_local = N ? (LANG === 'ko' ? N.title_ko : LANG === 'en' ? N.title_en : TR?.next) || null : null; }   // optional one-line feeling of the word, in the viewer's language
// --flow nuance (owner 2026-12-06): a "how it works" demo up front, and each word's meaning revealed right in its scene
// (sentence → "what could it mean?" → meaning + feeling), instead of a separate meaning round later. classic = MASTER §5 as before.
const FLOW = opt('flow') || cfg.vocabFlow || 'classic';
// --flow v2 (owner 2026-12-10, OWNER-RULES §34, after the viewer analysis: average view 80 s of ~6 min, Shorts 1,171 vs mains 20):
// the hook word is answered within ~8 s, Round 1 runs straight after (1.5 s guess beat), the separate CHECK lap is gone (5 laps → 4),
// Rounds 2/3 and FINAL take the pictures in a shuffled order, a thin progress bar shows how far the viewer is, the review moves to the
// end as a spaced "bonus review" (1, 3 and 7 units back), and a "how many did you get?" score card comes before the end card.
// Shorts in v2: several per unit (cfg.vocabShortsPerUnit) in a full-height vertical layout. classic stays exactly as before.
const V2 = FLOW === 'v2';
// --flow short (2026-12-25, opt-in): one tight ~4 min pass — hook question (at most 8 s) → the story once, word + meaning in the scene →
// four exam sentences → quick recall → end card. Extra input per unit: <ID>.exam.json + audio/exam/E1-E4.mp3 (vocab/exam_audio.py);
// the hook is <ID>.hook.json. Scenes and thumbnail: upload/vocab-short-flow.js. Builds only: it refuses --upload and makes no Shorts;
// the other flows are not affected.
const SFLOW = FLOW === 'short', SHORTFLOW = SFLOW ? require('./vocab-short-flow') : null;
if (SFLOW && ['shorts-only', 'social', 'srt-for', 'volume'].some((k) => flag(k))) { console.log('✖ --flow short only builds the main video'); process.exit(1); }
// --publish-at <ISO time> (owner 2026-12-25: upload hidden now, one unit opens per day): private + YouTube's own schedule, never --public.
// The unit's Shorts come from a second call: --flow v2 --shorts-only --main <video id> --publish-at <ISO time> (each a bit later than the last).
const PUBAT = opt('publish-at') || null;
if (PUBAT && (flag('public') || !(Date.parse(PUBAT) > Date.now() + 15 * 60e3))) { console.log(`✖ --publish-at ${PUBAT}: must be at least 15 minutes ahead, and not together with --public`); process.exit(1); }
if (SFLOW && flag('upload') && !PUBAT) { console.log('✖ --flow short uploads only with --publish-at (scheduled)'); process.exit(1); }
if (SFLOW && LANG !== 'ko') { console.log('✖ --flow short: Korean edition only for now'); process.exit(1); }
const EXAM = SFLOW ? SHORTFLOW.readExam(UNIT, ID) : null;
const NU = require('./vocab-nuance'), NUANCE = SFLOW || flag('shorts-only') || flag('check') ? NU.read(UNIT, ID, LANG) : null;   // two words, one meaning: main opening + the 3 Shorts
const SHORTS_ONLY = flag('shorts-only') || !!opt('social');
// --social ig|th (owner 2026-12-22: the same Shorts, lightly edited for Instagram Reels / Threads, on accounts made for English
// learners — never the Wren accounts). Builds only: writes <ID>.short<n>.<ig|th>.mp4 next to the YouTube Shorts and never uploads.
// Differences from the YouTube Short: text kept out of the Instagram top bar (~220 px), bottom caption area (~380 px) and right
// icon column (~150 px); the whole 16:9 panel shows (no crop); a quiz kicker on the first frame; the YouTube-only line
// "all N words in the main video ▶" is replaced by a follow line; a 3 s end card points to --social-cta yt (the YouTube channel,
// default for ko — Mockday does not sell in Korea) or test (Mockday free mock test, default for ja/zh/en).
const SOC = opt('social');
if (SOC && !['ig', 'th'].includes(SOC)) { console.log(`✖ --social must be ig or th (got "${SOC}")`); process.exit(1); }
if (SOC && flag('upload')) { console.log('✖ --social builds files only (posting goes through Buffer / the posting route), drop --upload'); process.exit(1); }   // owner 2026-12-10 (#6): ja/zh get Shorts only for now — build + upload the Shorts, no main video

// previous unit of the same series, for the review quiz at the start (owner 2026-12-09 #5: spaced recall across episodes).
// Read from the sibling folder in this repo (published units stay there). Used only when that unit has ja/zh/en files too, so
// every edition and every subtitle track made on the en timeline has the same scenes. 3 words on different panels.
const PREV = (() => {
  const pn = String(Number(U.unit) - 1).padStart(2, '0'), dir = path.join(UNIT, '..', `U${pn}`), pid = `${U.series}_U${pn}`;
  if (!(Number(U.unit) > 1) || !['', '.ja', '.zh', '.en'].every((x) => fs.existsSync(path.join(dir, `${pid}${x}.json`)))) return null;
  const P = JSON.parse(fs.readFileSync(path.join(dir, `${pid}.json`), 'utf8')), PT = LANG === 'ko' ? null : JSON.parse(fs.readFileSync(path.join(dir, `${pid}.${LANG}.json`), 'utf8'));
  const img = (name) => ['png', 'jpg'].map((e) => path.join(dir, 'panels', name.replace(/\.(png|jpg)$/, '') + '.' + e)).find((f) => fs.existsSync(f));
  const out = [], used = new Set(), n = P.words.length;
  for (const k of [Math.floor(n / 6), Math.floor(n / 2), Math.floor((5 * n) / 6), 0, n - 1, 1]) {   // spread over the story
    const w = P.words[Math.min(k, n - 1)]; const pan = P.panels.find((x) => x.panel === w.panel);
    if (!w || used.has(w.panel) || out.some((o) => o.word === w.word) || !pan || !img(pan.image) || !fs.existsSync(path.join(dir, w.audio))) continue;
    const meaning = PT ? PT.words?.[w.word] : w.meaning_ko; if (!meaning) continue;
    used.add(w.panel); out.push({ word: w.word, meaning, img: img(pan.image), f: path.join(dir, w.audio), d: w.audio_sec || 0 });
    if (out.length === 3) break;
  }
  return out.length === 3 ? out : null;
})();

// owner 2026-12-10 (#4, v2): spaced review — one word each from the units 1, 3 and 7 back (else the nearest earlier ones),
// same rule as PREV: only units whose ja/zh/en files exist, so every edition has the same scenes.
const SPACED = (() => {
  if (!V2) return null;
  const me = Number(U.unit), out = [];
  for (const o of [1, 3, 7, 2, 4, 5, 6, 8]) {
    if (out.length === 3) break;
    const n = me - o; if (n < 1) continue;
    const pn = String(n).padStart(2, '0'), dir = path.join(UNIT, '..', `U${pn}`), pid = `${U.series}_U${pn}`;
    if (!['', '.ja', '.zh', '.en'].every((x) => fs.existsSync(path.join(dir, `${pid}${x}.json`)))) continue;
    const P = JSON.parse(fs.readFileSync(path.join(dir, `${pid}.json`), 'utf8')), PT = LANG === 'ko' ? null : JSON.parse(fs.readFileSync(path.join(dir, `${pid}.${LANG}.json`), 'utf8'));
    const img = (name) => ['png', 'jpg'].map((e) => path.join(dir, 'panels', name.replace(/\.(png|jpg)$/, '') + '.' + e)).find((f) => fs.existsSync(f));
    const k0 = (me * 7 + o * 3) % P.words.length;   // a different word each episode
    for (let j = 0; j < P.words.length; j++) {
      const w = P.words[(k0 + j) % P.words.length], pan = P.panels.find((x) => x.panel === w.panel), meaning = PT ? PT.words?.[w.word] : w.meaning_ko;
      if (!pan || !img(pan.image) || !w.audio || !fs.existsSync(path.join(dir, w.audio)) || !meaning || out.some((x) => x.word === w.word)) continue;
      out.push({ word: w.word, meaning, img: img(pan.image), f: path.join(dir, w.audio), d: w.audio_sec || 0, from: n }); break;
    }
  }
  return out.length ? out : null;
})();
// deterministic shuffle (same order in every language edition, so the en-timeline subtitles still match)
const shuffled = (xs, salt) => { let h = 2166136261; for (const c of `${ID}:${salt}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.length > 1 && a[0] === xs[0]) a.push(a.shift());   // never start where the story starts
  return a; };

// ---------- inputs ----------
const pic = (name) => { for (const e of ['png', 'jpg']) { const f = path.join(UNIT, 'panels', name.replace(/\.(png|jpg)$/, '') + '.' + e); if (fs.existsSync(f)) return f; } return null; };
const extra = (k) => pic(`${ID}_${k}`);
const aud = (rel) => (rel ? path.join(UNIT, rel) : null);
const wordOf = Object.fromEntries(U.words.map((w) => [w.word, w]));
const problems = [];
U.panels.forEach((p) => {
  if (!pic(p.image)) problems.push(`panel ${p.panel}: picture ${p.image} is missing`);
  if (!p.audio || !arr(p.audio).every((a) => fs.existsSync(aud(a)))) problems.push(`panel ${p.panel}: audio ${p.audio || '(none)'} is missing`);   // two speakers = two files
  p.target_words.forEach((w) => { if (!wordOf[w]) problems.push(`panel ${p.panel}: "${w}" is not in words[]`); else if (!(LANG === 'en' ? reOf(w).test(arr(p.step1).join(' ')) : arr(p.step1).join(' ').includes(w))) problems.push(`panel ${p.panel}: step1 does not contain "${w}"`); });
});
U.words.forEach((w) => { if (!w.meaning) problems.push(`word ${w.word}: no meaning for "${LANG}"`); if (!w.audio || !fs.existsSync(aud(w.audio))) problems.push(`word ${w.word}: audio is missing`); if (!U.panels.find((p) => p.panel === w.panel)) problems.push(`word ${w.word}: panel ${w.panel} does not exist`); });
// owner 2026-12-12 (§38): languages in cfg.vocabMixedVoice need the Gemini mixed-line clips (vocab-comics scripts/voice.py) for every panel,
// and the mixed-speech line rules hold (one English word per line, only . , ! ? — a ~ was read aloud as "물결표").
if ((cfg.vocabMixedVoice || []).includes(LANG)) U.panels.forEach((p) => {
  const f = path.join(UNIT, 'audio', LANG, `P${String(p.panel).padStart(2, '0')}.mp3`); if (!fs.existsSync(f)) problems.push(`panel ${p.panel}: Round 1 voice audio/${LANG}/P${String(p.panel).padStart(2, '0')}.mp3 is missing`);
  arr(p.step1).forEach((l) => { const n = p.target_words.filter((w) => l.toLowerCase().includes(w.toLowerCase())).length;
    if (n !== 1) problems.push(`panel ${p.panel}: ${n} English words in "${l}" (one per line)`);
    if (/[~～…]/.test(l)) problems.push(`panel ${p.panel}: ~ or … in "${l}" (only . , ! ?)`); });
});
{ let hx = null; try { hx = JSON.parse(fs.readFileSync(path.join(UNIT, `${ID}.hook.json`), 'utf8'))[LANG] || null; } catch (e) { if (fs.existsSync(path.join(UNIT, `${ID}.hook.json`))) problems.push(`${ID}.hook.json: ${e.message}`); }
  if (hx) { if (!hx.cards?.some((c) => c.word === hx.answer) || !wordOf[hx.answer]) problems.push(`hook: answer "${hx.answer}" must be a unit word and one of the cards`);
    Object.values(hx.audio || {}).forEach((a) => { if (!fs.existsSync(aud(a))) problems.push(`hook: ${a} is missing`); }); } }
if (NUANCE) problems.push(...NU.check(NUANCE, { U, ID, UNIT, wordOf }));
if (SFLOW && !(flag('thumb-only') && EXAM.missing)) problems.push(...SHORTFLOW.check({ EXAM, U, ID, UNIT, LANG, wordOf, reOf }));
if (problems.length) { console.log('QA FAIL (before build)\n' + problems.map((x) => '  ✖ ' + x).join('\n')); process.exit(1); }
if (flag('check')) { console.log(`QA OK ${ID} ${LANG}`); process.exit(0); }   // input check only (vocab/publish-daily.js)
// owner 2026-12-08: the title says you learn from the situation in the picture ("상황 보고 뉘앙스로 외우는 …", strings.json title/series)
// YouTube allows 100 characters: drop example words from the "(a, b, c…)" part until it fits, never cut a word in half
const titleOf = () => { if (LANG === 'ko') { const STD = require('./vocab-standard'); return EXAM?.title || STD.titleOf(U.series, U.unit, EXAM?.topic || STD.topic(U.series, U.unit, U.title_local)); }   // one form for all Korean series
  if (SFLOW) return SHORTFLOW.titleOf({ EXAM, U, T, S }); const t = (k) => T('title', { series: S.series[U.series] || S.series.JR, n: U.words.length, topic: U.title_local, lead: U.words.slice(0, k).map((w) => w.word).join(', '), level: U.level });
  // owner 2026-12-23 (§71): with config seriesTitles on, the title is born numbered from plan/series.json ("아이엘츠 주제별 영단어 4과 · …")
  const numbered = require('./vocab-series').seriesTitleFor(cfg, { channel: CHANNEL, series: U.series, lang: LANG, n: Number(U.unit), vars: { topic: U.title_local, count: U.words.length, title: U.title_local } });
  if (numbered) return numbered;
  for (const k of [3, 2, 1]) if (t(k).length <= 100) return t(k);
  return t(0).replace(/\s*[(（]…[)）]/, '').replace(/\s+/g, ' ').slice(0, 100); };
// --retitle <videoId>: give an already-uploaded video of this unit + language the current title (no build, no upload; 51 quota units)
if (opt('retitle')) (async () => { const { google } = require('googleapis'); const { authorize } = require('./auth'); const yt = google.youtube({ version: 'v3', auth: await authorize(CHANNEL) });
  const v = (await yt.videos.list({ part: ['snippet'], id: [opt('retitle')] })).data.items?.[0]; if (!v) throw new Error(`video ${opt('retitle')} not found on "${CHANNEL}"`);
  if (v.snippet.channelId !== cfg.channelIds?.[CHANNEL]) throw new Error(`video ${opt('retitle')} is not on channel "${CHANNEL}"`);
  const title = titleOf(); if (v.snippet.title === title) { console.log(`= ${opt('retitle')} already "${title}"`); return; }
  await yt.videos.update({ part: ['snippet'], requestBody: { id: v.id, snippet: { title, description: v.snippet.description, tags: v.snippet.tags, categoryId: v.snippet.categoryId, defaultLanguage: v.snippet.defaultLanguage } } });
  console.log(`✔ ${ID} ${LANG} ${opt('retitle')}: "${v.snippet.title}" → "${title}"`); })().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
const OPEN = extra('OPEN') || pic(U.panels[0].image), END = extra('END') || pic(U.panels.at(-1).image), THUMB = extra('THUMB') || OPEN;
const panelOf = (n) => U.panels.find((p) => p.panel === n);
// the opening quiz word (panel 2's first word); the thumbnail asks the same question, so the click and the first frame match
const HOOKP = U.panels[Math.min(1, U.panels.length - 1)], HOOKW = wordOf[HOOKP.target_words[0]];
// owner 2026-12-12 (§38, research proposal 3): optional <ID>.hook.json { <lang>: { panel, line, ask, answer, cards:[{word,meaning,nuance}], audio:{word:file}, more } }
// = a "which word?" contrast question (clean or tidy?) in the first seconds, answered right away. Without it: the v2 one-word hook.
const HOOKX = (() => { try { return JSON.parse(fs.readFileSync(path.join(UNIT, `${ID}.hook.json`), 'utf8'))[LANG] || null; } catch { return null; } })();

// ---------- Round 1 voice (owner 2026-12-08): the whole sentence is read aloud in the viewer's language, only the target word in English ----------
// ko/ja/zh: a native Chirp 3 HD narrator reads the parts around the word, and the word itself is the unit's own English word clip
// (the same sound as in the later rounds). en edition (and subtitles made for it): the panel's English line, p.audio.
const VOICE_LANG = SRTFOR || LANG;
const NATIVE_VOICE = { ko: { languageCode: 'ko-KR', name: 'ko-KR-Chirp3-HD-Leda' }, ja: { languageCode: 'ja-JP', name: 'ja-JP-Chirp3-HD-Leda' }, zh: { languageCode: 'cmn-CN', name: 'cmn-CN-Chirp3-HD-Leda' } };   // zh: no Chirp 3 HD voice for cmn-TW; Mandarin reads Traditional text the same
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TTSDIR = path.join(ROOT, 'out', 'vocab', '_tts'); fs.mkdirSync(TTSDIR, { recursive: true });
// one fixed gain to -18 LUFS (single-pass loudnorm ramps up and made the first half second too quiet), then trim the edges.
// Loudness is measured on the clip played 16 times: a 0.2 s piece ("이") is too short to measure on its own.
// Native pieces start at -38 dB so the narrator's breath (up to 0.5 s) goes; English word clips keep -45 dB so a soft "s" stays.
const level = (src, out, startDb = -45) => {
  const m = sh(`ffmpeg -hide_banner -nostats -stream_loop 15 -i "${src}" -af ebur128 -f null - 2>&1 || true`).match(/I:\s+(-?[\d.]+) LUFS\s*\n\s*Threshold/g); const i = m ? Number(m.at(-1).match(/-?[\d.]+/)[0]) : -18;
  sh(`ffmpeg -y -loglevel error -i "${src}" -af "volume=${Math.max(-12, Math.min(12, -18 - (i < -60 ? -18 : i))).toFixed(2)}dB,silenceremove=start_periods=1:start_threshold=${startDb}dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,alimiter=limit=0.89" -ar 44100 -ac 1 "${out}"`); };
async function nativeTts(text) {   // one native-voice clip, edge silence trimmed, cached by text
  const f = path.join(TTSDIR, `${VOICE_LANG}-${require('crypto').createHash('sha1').update(NATIVE_VOICE[VOICE_LANG].name + text).digest('hex').slice(0, 16)}.wav`);
  if (fs.existsSync(f)) return f;
  const raw = f.replace('.wav', '.mp3'); await require('./narration').synthesize(text, VOICE_LANG, raw, { [VOICE_LANG]: { ...NATIVE_VOICE[VOICE_LANG], split: false } });
  level(raw, f, -38); fs.rmSync(raw);
  return f;
}
const mixedCache = {};
// the panel's English line(s) as one clip: a panel with two speakers has audio [a, b] (TF_U01 P03), joined with a short pause
const panelVoiceCache = {};
function panelVoice(p) {
  if (!Array.isArray(p.audio)) return { f: aud(p.audio), d: p.audio_sec || dur(aud(p.audio)) };
  if (panelVoiceCache[p.panel]) return panelVoiceCache[p.panel];
  const out = path.join(TTSDIR, `${ID}-en-P${p.panel}.wav`), n = p.audio.length;
  sh(`ffmpeg -y -loglevel error ${p.audio.map((a) => `-i "${aud(a)}"`).join(' ')} -f lavfi -t 0.45 -i anullsrc=r=44100:cl=mono -filter_complex "${p.audio.map((_, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=mono[s${i}]`).join(';')};[${n}:a]asplit=${Math.max(1, n - 1)}${Array.from({ length: Math.max(1, n - 1) }, (_, i) => `[g${i}]`).join('')};${p.audio.map((_, i) => `[s${i}]${i < n - 1 ? `[g${i}]` : ''}`).join('')}concat=n=${2 * n - 1}:v=0:a=1[a]" -map "[a]" "${out}"`);
  return (panelVoiceCache[p.panel] = { f: out, d: dur(out) });
}
// owner 2026-12-10 '1번 방식': Round 1 lines made on the Mac (vocab-comics ./vc kovoice: ElevenLabs v4, English words as quoted IPA
// so they sound English, one voice per character) live in <unit>/audio/<lang>/P<nn>.mp3. When the file exists it replaces the Google voice.
const premade = (name) => { const src = path.join(UNIT, 'audio', VOICE_LANG, `${name}.mp3`); if (!fs.existsSync(src)) return null;
  const out = path.join(TTSDIR, `pre-${ID}-${VOICE_LANG}-${name}.wav`); if (!fs.existsSync(out)) level(src, out, -38); return out; };
async function sentenceVoice(p) {   // → { f, d } for the panel's Round 1 line(s), or null = old way (English word clips only)
  if (VOICE_LANG === 'en') return panelVoice(p);
  if (cfg.vocabSentenceVoice === false || !NATIVE_VOICE[VOICE_LANG]) return null;
  if (mixedCache[p.panel]) return mixedCache[p.panel];
  const pre = premade(`P${String(p.panel).padStart(2, '0')}`); if (pre) return (mixedCache[p.panel] = { f: pre, d: dur(pre) });
  if (!process.env.GOOGLE_TTS_API_KEY && !process.env.GOOGLE_TTS_KEY_VIA_PROXY) { if (process.env.CI) throw new Error('GOOGLE_TTS_API_KEY is not set: Round 1 reads the whole sentence in the native voice'); console.log('⚠ no GOOGLE_TTS_API_KEY: Round 1 plays only the English words (local test)'); return null; }
  if (mixedCache[p.panel]) return mixedCache[p.panel];
  const ws = [...p.target_words].sort((a, b) => b.length - a.length), re = new RegExp(`(${ws.map(reEsc).join('|')})`, 'i'), files = [];
  const gap = (s) => { const f = path.join(TTSDIR, `sil-${s}.wav`); if (!fs.existsSync(f)) sh(`ffmpeg -y -loglevel error -f lavfi -i anullsrc=r=44100:cl=mono -t ${s} "${f}"`); return f; };
  for (const [i, line] of arr(p.step1).entries()) {
    if (i) files.push(gap(0.45));
    for (const [j, seg] of line.split(re).entries()) {
      if (j % 2) { const w = U.words.find((x) => x.word.toLowerCase() === seg.toLowerCase()); const wf = path.join(TTSDIR, `w-${ID}-${w.word.replace(/\W+/g, '_')}.wav`);
        if (!fs.existsSync(wf)) level(aud(w.audio), wf);
        files.push(gap(0.12), wf, gap(0.12)); }
      else if (/[\p{L}\p{N}]/u.test(seg)) files.push(await nativeTts(seg.trim()));
    }
  }
  const out = path.join(TTSDIR, `${ID}-${VOICE_LANG}-P${p.panel}.wav`);
  sh(`ffmpeg -y -loglevel error ${files.map((f) => `-i "${f}"`).join(' ')} -filter_complex "${files.map((_, i) => `[${i}:a]`).join('')}concat=n=${files.length}:v=0:a=1[a]" -map "[a]" -ar 44100 -ac 1 "${out}"`);
  return (mixedCache[p.panel] = { f: out, d: dur(out) });
}

// ---------- overlays (transparent PNGs laid over the moving picture) ----------
const hi = (text, words, en) => { let h = esc(text); [...words].sort((a, b) => b.length - a.length).forEach((w) => { h = h.replace(en || LANG === 'en' ? reOf(w) : new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), (m) => `<b style="background:${YEL};border-radius:12px;padding:0 12px">${m}</b>`); }); return h; };
const blank = (text) => esc(text).replace(/\(\s*([^)]*_[^)]*)\)/g, (m, a) => `<b style="background:${YEL};border-radius:12px;padding:0 14px;letter-spacing:5px">${a.trim()}</b>`);
const POS = { left: 30, center: 50, right: 70 };
let PRG = null;   // v2: 0..1 progress of the four laps, drawn as a thin bar at the bottom of every lap screen (null = none)
const progBar = (x) => `<div style="position:absolute;left:0;right:0;bottom:0;height:14px;background:rgba(29,36,51,.35)"><div style="height:100%;width:${(Math.max(0, Math.min(1, x)) * 100).toFixed(1)}%;background:${YEL}"></div></div>`;
const page0 = (inner) => `<body style="margin:0;width:${W}px;height:${H}px;background:transparent;color:${INK};font-family:${FONT};font-weight:900;position:relative;overflow:hidden;word-break:keep-all">${inner}${(V2 || SFLOW) && PRG != null ? progBar(PRG) : ''}</body>`;
const chip = (label, n, total) => `<div style="position:absolute;left:40px;bottom:36px;background:${INK};color:#fff;font-size:32px;padding:10px 26px;border-radius:999px;box-shadow:0 4px 0 rgba(0,0,0,.25)">${esc(label)}${n ? ` <span style="color:${YEL}">${n}/${total}</span>` : ''}</div>`;
function bubble(html, pos, { en = false, note = '', count = '', half = '' } = {}) {
  // half 'L' | 'R' (2026-12-12): two speakers in one panel each get their own bubble, side by side in speaking order, the tail toward the speaker
  const X = POS[pos] ?? 50, x = half ? Math.max(12, Math.min(88, (X - (half === 'R' ? 50 : 0)) * 2)) : X, len = html.replace(/<[^>]+>/g, '').length;
  const fs_ = half ? (len > 30 ? 44 : len > 20 ? 50 : 56) : en ? (len > 44 ? 58 : 66) : (len > 26 ? 60 : 70);
  const wrap = half ? `position:absolute;top:34px;${half === 'L' ? 'left:0' : 'left:50%'};width:50%;display:flex;justify-content:center;padding:0 ${half === 'L' ? '14px 0 40px' : '40px 0 14px'}` : 'position:absolute;left:0;right:0;top:34px;display:flex;justify-content:center;padding:0 90px';
  return `<div style="${wrap}">
    <div style="position:relative;background:#fff;border:7px solid ${INK};border-radius:46px;padding:${half ? '22px 34px 26px' : '26px 52px 30px'};font-size:${fs_}px;line-height:1.32;text-align:center;box-shadow:0 10px 0 rgba(29,36,51,.22);max-width:1640px">
      ${html}${note ? `<div style="font-size:34px;color:#5b6477;margin-top:8px">${note}</div>` : ''}
      <div style="position:absolute;left:calc(${x}% - 34px);bottom:-52px;width:0;height:0;border-left:34px solid transparent;border-right:34px solid transparent;border-top:52px solid ${INK}"></div>
      <div style="position:absolute;left:calc(${x}% - 24px);bottom:-36px;width:0;height:0;border-left:24px solid transparent;border-right:24px solid transparent;border-top:38px solid #fff"></div>
    </div></div>${count ? `<div style="position:absolute;right:60px;bottom:50px;width:170px;height:170px;border-radius:50%;background:${YEL};border:8px solid ${INK};display:flex;align-items:center;justify-content:center;font-size:110px">${count}</div>` : ''}`;
}
// one bubble for one speaker (lines joined), two side-by-side bubbles when the panel's lines belong to two different positions
const say = (htmls, pos, o = {}) => { const P = arr(pos); if (htmls.length === 2 && P.length === 2 && P[0] !== P[1]) return bubble(htmls[0], P[0], { ...o, half: 'L', count: '' }) + bubble(htmls[1], P[1], { ...o, half: 'R' }); return bubble(htmls.join('<br>'), P[0], o); };
const guessTag = () => `<div style="position:absolute;left:0;right:0;bottom:150px;text-align:center"><span style="background:${INK};color:#fff;font-size:58px;padding:14px 46px;border-radius:999px">🤔 ${esc(T('guess'))}</span></div>`;
const revealCard = (ws) => `<div style="position:absolute;left:0;right:0;bottom:120px;display:flex;justify-content:center"><div style="background:#fff;border:7px solid ${INK};border-radius:36px;padding:20px 54px;box-shadow:0 10px 0 rgba(29,36,51,.22);max-width:1500px">${ws.map((w) => `<div style="font-size:${ws.length > 1 ? 54 : 64}px;line-height:1.3;text-align:center"><span style="background:${YEL};border-radius:12px;padding:0 14px">${esc(w.word)}</span> 👉 ${esc(w.meaning)}${w.nuance ? `<div style="font-size:${ws.length > 1 ? 34 : 40}px;color:#3b4560;font-weight:700;margin-bottom:6px">${esc(w.nuance)}</div>` : ''}</div>`).join('')}</div></div>`;
const howTag = (txt) => `<div style="position:absolute;left:0;right:0;bottom:150px;text-align:center"><span style="background:${YEL};color:${INK};font-size:56px;padding:14px 46px;border-radius:999px;border:6px solid ${INK}">${esc(txt)}</span></div>`;
// small meaning box, bottom right (owner 2026-12-06: natural sentence stays the focus; the meaning sits small in a light box,
// the picture behind it slightly blurred — the blur is done in ffmpeg from the box position, see renderGloss / scene video)
const glossBox = (ws) => `<div id="gloss" style="position:absolute;right:40px;bottom:40px;background:rgba(255,255,255,0.72);border:2px solid rgba(255,255,255,0.95);border-radius:22px;padding:12px 28px;box-shadow:0 6px 20px rgba(16,22,38,.16)">${ws.map((w) => `<div style="font-size:38px;line-height:1.3;white-space:nowrap;display:flex;align-items:center;gap:12px"><span style="color:${INK}">${esc(w.word)}</span><span style="font-size:33px;font-weight:700;color:#3b4560">${esc(w.meaning)}</span>${V2 && w.synonym ? `<span style="font-size:30px;font-weight:700;color:#0b7a3b">≈ ${esc(w.synonym)}</span>` : ''}</div>`).join('')}</div>`;
const shade = (a) => `<div style="position:absolute;inset:0;background:rgba(16,22,38,${a})"></div>`;
const ccCard = () => page0(`${shade(0.7)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center">
  <div style="font-size:120px;border:10px solid #fff;border-radius:28px;padding:0 44px;line-height:1.25">CC</div>
  <div style="font-size:84px;margin-top:30px;color:${YEL}">${esc(S.ccHead)}</div>
  <div style="font-size:48px;margin-top:22px;font-weight:700">${esc(S.ccSteps)}</div></div>`);
const roundCard = (n, head, sub, extra = '') => page0(`${shade(0.62)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center">
  <div style="font-size:50px;color:${YEL}">${esc(n)}</div><div style="font-size:104px;margin-top:8px">${esc(head)}</div><div style="font-size:48px;margin-top:20px;font-weight:700">${esc(sub)}</div></div>${extra}`);
// owner 2026-12-09 (#3): a light subscribe strip right after Round 1, where most viewers still are (the end card alone is seen by few)
const subStrip = () => `<div style="position:absolute;left:0;right:0;bottom:70px;text-align:center"><span style="background:#ff2d2d;color:#fff;font-size:46px;padding:12px 38px;border-radius:16px">🔔 ${esc(T('subscribe'))}</span></div>`;
// owner 2026-12-09 (#1): the video opens on a quiz, not on a still title card — one word of the story, "what does it mean?"
const hookCard = (p, w) => page0(bubble(arr(p.step1).map((l) => hi(l, [w.word])).join('<br>'), arr(p.speaker_position)[0]) +
  `<div style="position:absolute;left:0;right:0;bottom:120px;text-align:center"><div style="display:inline-block;background:${INK};color:#fff;font-size:66px;padding:16px 50px;border-radius:999px">🤔 ${T('hookAsk', { word: `<span style="color:${YEL}">${esc(w.word)}</span>` })}</div>
  <div style="margin-top:16px"><span style="background:rgba(255,255,255,.92);font-size:40px;font-weight:700;padding:8px 28px;border-radius:999px">${esc(T('hookSub'))}</span></div></div>` +
  `<div style="position:absolute;left:40px;bottom:36px;background:${YEL};color:${INK};font-size:30px;padding:8px 24px;border-radius:999px;border:4px solid ${INK}">${esc(T('badge'))} · ${esc(U.title_local)} · ${esc(U.level)}</div>`);
const wordCard = (w, i) => page0(`${shade(0.5)}<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#fff;border:8px solid ${INK};border-radius:48px;padding:50px 90px;text-align:center;min-width:900px;box-shadow:0 14px 0 rgba(29,36,51,.3)">
  <div style="font-size:150px;line-height:1.1">${esc(w.word)}</div>
  <div style="font-size:44px;color:#5b6477;font-weight:700;margin-top:6px">${esc(w.pos)}</div>
  <div style="font-size:${w.meaning.length > 22 ? 54 : w.meaning.length > 12 ? 68 : 84}px;margin-top:18px;max-width:1300px"><span style="background:${YEL};border-radius:16px;padding:0 22px;box-decoration-break:clone;-webkit-box-decoration-break:clone">${esc(w.meaning)}</span></div>
  ${w.synonym ? `<div style="font-size:50px;color:#0b7a3b;margin-top:22px">≈ ${esc(w.synonym)}</div>` : ''}
  ${w.collocation ? `<div style="font-size:46px;color:#3b4560;font-weight:700;margin-top:${w.synonym ? 12 : 26}px">${esc(w.collocation)}</div>` : ''}</div>${chip(T('check'), i + 1, U.words.length)}`);
const recallAsk = (i) => page0(`<div style="position:absolute;left:0;right:0;top:40px;text-align:center"><span style="background:${INK};color:#fff;font-size:60px;padding:14px 44px;border-radius:999px">${esc(T('recallAsk'))}</span></div>${chip(T('recall'), i + 1, U.words.length)}`);
// Layout rule (owner 2026-12-12): a word and its meaning that share one row are centred on the same line (flex + align-items:center), never baseline/vertical-align.
const recallShow = (w, i, c = chip(T('recall'), i + 1, U.words.length)) => page0(`<div style="position:absolute;left:0;right:0;top:30px;text-align:center"><span style="display:inline-flex;align-items:center;gap:30px;background:#fff;border:7px solid ${INK};border-radius:40px;padding:10px 60px;box-shadow:0 10px 0 rgba(29,36,51,.22)"><span style="font-size:${w.meaning.length > 22 ? 84 : 118}px;line-height:1.2">${esc(w.word)}</span><span style="font-size:${w.meaning.length > 22 ? 40 : 58}px;line-height:1.35;background:${YEL};border-radius:14px;padding:0 18px">${esc(w.meaning)}</span></span></div>${c}`);
const endCard = () => { const cols = U.words.length > 8 ? 3 : 2; return page0(`${shade(0.66)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff">
  <div style="font-size:70px">${T('endLine', { n: `<span style="color:${YEL}">${U.words.length}</span>` })}</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},auto);gap:14px 70px;margin-top:36px;font-size:46px">${U.words.map((w) => `<div><span style="color:${YEL}">${esc(w.word)}</span> <span style="font-weight:700">${esc(w.meaning)}</span></div>`).join('')}</div>
  ${U.next_local ? `<div style="font-size:52px;margin-top:40px;color:${YEL}">➡ ${esc(T('nextLine', { topic: U.next_local }))}</div>` : ''}
  <div style="font-size:48px;margin-top:${U.next_local ? 26 : 46}px;background:#ff2d2d;padding:10px 36px;border-radius:16px">🔔 ${esc(T('subscribe'))}</div>
  ${LINKS.endLine ? `<div style="font-size:40px;margin-top:20px;font-weight:700">${esc(LINKS.endLine)}</div>` : ''}</div>`); };

// --series-link <videoId>: put an already-uploaded video of this unit + language into its series playlist, add ⬅/➡ links, and set
// the made-for-kids flag (JR) — no build, no upload (owner 2026-12-09 #4, #9; upload/vocab-series.js). Run them in unit order.
const KIDS = U.series === 'JR';   // owner 2026-12-09 (#9): elementary series = made for kids
const seriesLink = (videoId) => require('./vocab-series').linkSeries({ channel: CHANNEL, videoId, series: U.series, S, lang: { zh: 'zh-TW' }[LANG] || LANG, kids: KIDS, cfg });
if (opt('series-link')) seriesLink(opt('series-link')).catch((e) => { console.error(String(e.message || e)); process.exit(1); });
// ---------- thumbnail: a quiz (owner 2026-12-09 #6) ----------
// the opening quiz's picture and word, big "word = ?", the series name in its own fixed colour (one look per series), the topic small.
const SERIES_COLOR = { JR: '#FFD400', AD: '#3DDC84', TC: '#4FA3FF', IE: '#B98CFF', TF: '#FF9F43' };
async function renderThumb() {
  if (SFLOW || LANG === 'ko') return require('./vocab-short-flow').thumb({ EXAM, U, T, S, INK, SERIES_COLOR, FONT, esc, pic, panelOf, chromium, out: path.join(OUT, `${ID}.thumb.png`) });
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const thumb = path.join(OUT, `${ID}.thumb.png`), th = thumb.replace('.png', '.html'), col = SERIES_COLOR[U.series] || YEL;
  const w = HOOKW.word, fsz = w.length > 11 ? 112 : w.length > 8 ? 136 : 160;
  fs.writeFileSync(th, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:1280px;height:720px;overflow:hidden}</style><body style="margin:0;width:1280px;height:720px;font-family:${FONT};font-weight:900;position:relative;overflow:hidden">
    <img src="file://${pic(HOOKP.image)}" style="position:absolute;inset:0;width:1280px;height:720px;object-fit:cover">
    <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(16,22,38,.55),rgba(16,22,38,0) 70%)"></div>
    <div style="position:absolute;left:0;right:0;bottom:0;height:200px;background:linear-gradient(transparent,rgba(16,22,38,.92))"></div>
    <div style="position:absolute;left:34px;top:28px;background:${col};color:${INK};font-size:46px;padding:6px 26px;border-radius:16px;border:5px solid ${INK}">${esc(S.series[U.series] || T('thumbBadge'))} · ${esc(U.level)}</div>
    <div style="position:absolute;left:40px;top:170px;background:#fff;border:8px solid ${INK};border-radius:36px;padding:14px 44px 22px;box-shadow:0 12px 0 rgba(0,0,0,.35);transform:rotate(-2deg)">
      <span style="font-size:${fsz}px;color:${INK};line-height:1.1">${esc(w)}</span><span style="font-size:${fsz}px;color:#ff2d2d;line-height:1.1"> = ?</span></div>
    <div style="position:absolute;left:40px;bottom:30px;max-width:760px;color:#fff;font-size:56px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 4px 0 #000">${esc(U.title_local)}</div>
    <div style="position:absolute;right:36px;bottom:30px;background:${col};color:${INK};font-size:42px;padding:6px 24px;border-radius:14px;border:5px solid ${INK};white-space:nowrap">${esc(T('thumbLine', { n: U.words.length }))}</div></body>`);
  await pg.goto(`file://${th}`); await pg.evaluate(() => document.fonts.ready); await pg.screenshot({ path: thumb }); await b.close(); fs.rmSync(th);
  return thumb;
}
// --thumb-only: just the thumbnail (no video), for checking the look
if (flag('thumb-only')) renderThumb().then((f) => console.log(`✔ ${f}`)).catch((e) => { console.error(e); process.exit(1); });
// ---------- Shorts ----------
// classic (owner 2026-12-09 #7): the opening quiz word as one ~15 s vertical video (16:9 picture in the middle).
// v2 (owner 2026-12-10 #2): cfg.vocabShortsPerUnit per series (JR stays 1: made for kids, Shorts hardly travel), each a different
// word from across the story, the picture cropped to fill the height (no empty bottom third), text kept clear of the Shorts UI.
const BGVOL = ((cfg.bgmVolume || 0.14) * 0.8).toFixed(3);
const waG = (w) => ({ f: aud(wordOf[w].audio), d: wordOf[w].audio_sec || dur(aud(wordOf[w].audio)) });
function shortPicks() {
  const want0 = V2 ? Number(cfg.vocabShortsPerUnit?.[U.series] ?? cfg.vocabShortsPerUnit?.default ?? 1) : 1;
  // owner 2026-12-19 (OWNER-RULES §54): at most 3 uploads a day per channel → ko (main + Shorts) caps its Shorts here
  const want = Math.min(want0, Number(cfg.vocabShortsMaxPerLang?.[LANG] ?? 99));
  const out = [{ p: HOOKP, w: HOOKW }];
  const n = U.panels.length, cand = U.panels.filter((p) => p !== HOOKP && p.target_words.length === 1 && wordOf[p.target_words[0]]);
  for (const at of [0.5, 0.85, 0.3, 0.7, 1]) {
    if (out.length >= want) break;
    const best = cand.filter((p) => !out.some((o) => o.p === p)).sort((x, y) => Math.abs(U.panels.indexOf(x) / (n - 1) - at) - Math.abs(U.panels.indexOf(y) / (n - 1) - at))[0];
    if (best) out.push({ p: best, w: wordOf[best.target_words[0]] });
  }
  return out.slice(0, Math.max(1, want));
}
async function buildShorts() {
  if (SOC && KIDS) { console.log('✖ --social: the elementary (JR) series is made for kids — not for Instagram/Threads'); process.exit(1); }
  const SOCCTA = SOC ? (opt('social-cta') || (LANG === 'ko' ? 'yt' : 'test')) : null;
  fs.mkdirSync(TMP, { recursive: true });   // the main build already removed its scratch folder
  const SW = 1080, SH = 1920, col = { JR: '#FFD400', AD: '#3DDC84', TC: '#4FA3FF', IE: '#B98CFF', TF: '#FF9F43' }[U.series] || YEL;
  const sb = await chromium.launch(); const sp = await sb.newPage({ viewport: { width: SW, height: SH } });
  const shot = async (inner) => { const o = tmp('png'), f = o.replace(/\.png$/, '.html');
    fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${SW}px;height:${SH}px;overflow:hidden}</style><body style="background:linear-gradient(#141b2e,#0b1220);color:#fff;font-family:${FONT};font-weight:900;position:relative;word-break:keep-all">${inner}</body>`);
    await sp.goto(`file://${f}`); await sp.evaluate(() => document.fonts.ready); await sp.screenshot({ path: o }); return o; };
  const mux = (parts, sev, si) => {
    const sl = parts.reduce((a, x) => a + x.d, 0), sil = tmp('mp4');
    sh(`ffmpeg -y -loglevel error ${parts.map((x) => `-loop 1 -t ${x.d.toFixed(3)} -framerate ${FPS} -i "${x.f}"`).join(' ')} -filter_complex "${parts.map((_, k) => `[${k}:v]fps=${FPS},format=yuv420p,setsar=1[v${k}]`).join(';')};${parts.map((_, k) => `[v${k}]`).join('')}concat=n=${parts.length}:v=1:a=0[v]" -map "[v]" -c:v libx264 -preset veryfast -crf 21 -r ${FPS} "${sil}"`);
    const svoice = tmp('wav'); sh(`ffmpeg -y -loglevel error ${sev.map((e) => `-i "${e.f}"`).join(' ')} -filter_complex "${sev.map((e, k) => `[${k}:a]aresample=44100,aformat=channel_layouts=mono,adelay=${Math.round(e.at * 1000)}[a${k}]`).join(';')};${sev.map((_, k) => `[a${k}]`).join('')}amix=inputs=${sev.length}:normalize=0:duration=longest,apad=whole_dur=${sl.toFixed(3)}[a]" -map "[a]" -t ${sl.toFixed(3)} -c:a pcm_s16le "${svoice}"`);
    const file = path.join(OUT, `${ID}.short${si ? si + 1 : ''}${SOC ? `.${SOC}` : ''}.mp4`), sbgm = pickBgm(cfg.bgm, `${ID}-short${si}`, ROOT);
    const smix = sbgm ? `-stream_loop -1 -i "${sbgm}" -filter_complex "[1:a]asplit=2[v1][sc];[2:a]volume=${BGVOL},afade=t=in:d=1,afade=t=out:st=${Math.max(0, sl - 1.5).toFixed(2)}:d=1.5[bg];[bg][sc]sidechaincompress=threshold=0.015:ratio=6:attack=30:release=600[bgd];[v1][bgd]amix=inputs=2:duration=first:normalize=0[a]" -map 0:v -map "[a]"` : '-map 0:v -map 1:a';
    sh(`ffmpeg -y -loglevel error -i "${sil}" -i "${svoice}" ${smix} -c:v copy -c:a aac -b:a 160k -ar 44100 -ac 2 -t ${sl.toFixed(3)} -movflags +faststart "${file}"`);
    return file;
  };
  const files = [];
  if (NUANCE && !SOC) {   // owner 2026-12-25: "which of the two?" instead of "what does it mean?"
    const pick = opt('shorts-pick') ? opt('shorts-pick').split(',').map(Number) : null;   // only these numbers (the others are already up)
    for (const [si, q] of NUANCE.quiz.entries()) {
      if (pick && !pick.includes(si + 1)) continue;
      const X = await NU.short(q, { U, T, S, INK, YEL, col, wordOf, esc, arr, hi, pic, aud, dur, panelOf, sentenceVoice }), parts = [];
      for (const x of X.parts) parts.push({ f: await shot(x.html), d: x.d });
      files.push({ file: mux(parts, X.sounds, si), w: wordOf[q.answer], q, si });
      console.log(`✔ short ${files.at(-1).file} (${parts.reduce((a, x) => a + x.d, 0).toFixed(1)} s, "${q.answer}" or "${q.other}")`);
    }
    await sb.close(); if (!flag('stills')) fs.rmSync(TMP, { recursive: true, force: true }); return files;
  }
  for (const [si, { p, w }] of shortPicks().entries()) {
    const sentence = arr(p.step1).map((l) => hi(l, [w.word])).join('<br>');
    const badge = SOC ? `<div style="position:absolute;left:60px;top:240px;background:${col};color:${INK};font-size:42px;padding:8px 28px;border-radius:16px;border:5px solid ${INK}">${esc(S.series[U.series] || T('badge'))} · ${esc(T('socKicker'))}</div>`
      : `<div style="position:absolute;left:60px;top:${V2 ? 70 : 90}px;background:${col};color:${INK};font-size:44px;padding:8px 30px;border-radius:16px;border:5px solid ${INK}">${esc(S.series[U.series] || T('badge'))} · ${esc(U.level)}</div>`;
    const xPos = { left: 30, center: 50, right: 70 }[arr(p.speaker_position)[0]] ?? 50;
    const frame = SOC
      ? (top, mid = '', dim = false) => `${badge}
      <div style="position:absolute;left:0;right:0;top:330px;height:230px;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 60px">${top}</div>
      <img src="file://${pic(p.image)}" style="position:absolute;left:0;top:570px;width:${SW}px;height:${Math.round(SW * 9 / 16)}px;object-fit:cover;${dim ? 'filter:brightness(.45)' : ''}">
      <div style="position:absolute;left:60px;right:150px;top:1150px;background:#fff;color:${INK};border:7px solid ${INK};border-radius:36px;padding:22px 30px;font-size:48px;line-height:1.35;text-align:center">${sentence}</div>${mid}`
      : V2
      ? (top, mid = '', dim = false) => `${badge}
      <div style="position:absolute;left:0;right:0;top:150px;height:270px;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 50px">${top}</div>
      <div style="position:absolute;left:0;top:430px;width:${SW}px;height:900px;overflow:hidden"><img src="file://${pic(p.image)}" style="width:100%;height:100%;object-fit:cover;object-position:${xPos}% 40%;${dim ? 'filter:brightness(.45)' : ''}"></div>
      <div style="position:absolute;left:40px;right:130px;top:1270px;background:#fff;color:${INK};border:7px solid ${INK};border-radius:36px;padding:24px 34px;font-size:52px;line-height:1.35;text-align:center">${sentence}</div>${mid}`
      : (top, mid = '', dim = false) => `${badge}
      <div style="position:absolute;left:0;right:0;top:170px;height:350px;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 50px">${top}</div>
      <img src="file://${pic(p.image)}" style="position:absolute;left:0;top:540px;width:${SW}px;height:${Math.round(SW * 9 / 16)}px;object-fit:cover;${dim ? 'filter:brightness(.45)' : ''}">
      <div style="position:absolute;left:50px;right:50px;top:1180px;background:#fff;color:${INK};border:7px solid ${INK};border-radius:36px;padding:26px 36px;font-size:54px;line-height:1.35;text-align:center">${sentence}</div>${mid}`;
    const ask = `<div style="font-size:${V2 ? 86 : 92}px;line-height:1.2">🤔 ${T('hookAsk', { word: `<span style="color:${YEL}">${esc(w.word)}</span>` })}</div>`;
    const count = (n) => SOC ? `<div style="position:absolute;left:50%;top:960px;transform:translateX(-50%);width:170px;height:170px;border-radius:50%;background:${YEL};border:9px solid ${INK};color:${INK};display:flex;align-items:center;justify-content:center;font-size:110px">${n}</div>`
      : V2 ? `<div style="position:absolute;left:50%;top:1110px;transform:translateX(-50%);width:170px;height:170px;border-radius:50%;background:${YEL};border:9px solid ${INK};color:${INK};display:flex;align-items:center;justify-content:center;font-size:110px">${n}</div>`
      : `<div style="position:absolute;left:50%;top:1400px;transform:translateX(-50%);width:170px;height:170px;border-radius:50%;background:${YEL};border:9px solid ${INK};color:${INK};display:flex;align-items:center;justify-content:center;font-size:110px">${n}</div>`;
    const reveal = `<div style="background:#fff;color:${INK};border:8px solid ${INK};border-radius:40px;padding:${V2 || SOC ? '18px 44px' : '24px 50px'}"><div style="font-size:${w.word.length > 10 ? 90 : 116}px;line-height:1.1">${esc(w.word)}</div><div style="font-size:${w.meaning.length > 14 ? 52 : 66}px;margin-top:10px"><span style="background:${YEL};border-radius:14px;padding:0 18px">${esc(w.meaning)}</span></div></div>`;
    const more = SOC ? `<div style="position:absolute;left:0;right:0;top:1000px;text-align:center"><span style="background:#ff2d2d;color:#fff;font-size:50px;padding:16px 40px;border-radius:20px">${esc(T('socFollow'))}</span></div>`
      : `<div style="position:absolute;left:0;right:0;top:${V2 ? 1150 : 1420}px;text-align:center"><span style="background:#ff2d2d;color:#fff;font-size:${V2 ? 52 : 56}px;padding:16px 40px;border-radius:20px">${esc(T('shortMore', { n: U.words.length }))}</span></div>`;
    const sv = await sentenceVoice(p), wa1 = waG(w.word), dA = Math.max(2.4, (sv ? sv.d : wa1.d) + 1.0);
    const parts = [{ f: await shot(frame(ask)), d: dA }];
    for (const n of [3, 2, 1]) parts.push({ f: await shot(frame(ask, count(n))), d: 0.8 });
    const dR = Math.max(3.0, 0.3 + wa1.d * 2 + 1.4); parts.push({ f: await shot(frame(reveal)), d: dR });
    parts.push({ f: await shot(frame(reveal, more, true)), d: 3.2 });
    if (SOC) {   // end card: where to go next (inside the safe area: 330–1400 px, clear of the right icon column)
      const exam = { IE: 'IELTS', TF: 'TOEFL', TC: 'TOEIC' }[U.series] || 'IELTS';
      const go = SOCCTA === 'yt' ? T('socYt', { n: U.words.length, handle: cfg.channelHandles?.[CHANNEL] || '' }) : T('socTest', { exam });
      parts.push({ f: await shot(`<div style="position:absolute;left:70px;right:150px;top:420px;height:980px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:56px;text-align:center">
        <div style="background:${col};color:${INK};font-size:54px;padding:12px 36px;border-radius:20px;border:6px solid ${INK}">${esc(S.series[U.series] || T('badge'))}</div>
        <div style="font-size:72px;line-height:1.3">${esc(w.word)} = <span style="color:${YEL}">${esc(w.meaning)}</span></div>
        <div style="background:#fff;color:${INK};border:8px solid ${INK};border-radius:36px;padding:30px 40px;font-size:56px;line-height:1.35">${esc(go)}</div>
        <div style="font-size:50px;color:#cfd6e6">${esc(T('socFollow'))}</div></div>`), d: 3.0 });
    }
    const tR = dA + 2.4, sev = [{ f: sv ? sv.f : wa1.f, at: 0.4 }, { f: wa1.f, at: tR + 0.3 }, { f: wa1.f, at: tR + 0.3 + wa1.d + 0.6 }];
    const file = mux(parts, sev, si), sl = parts.reduce((a, x) => a + x.d, 0);
    console.log(`✔ short ${file} (${sl.toFixed(1)} s, word "${w.word}")`);
    files.push({ file, w });
  }
  await sb.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  return files;
}
// public Shorts; each description's first line links the main video when there is one. The publisher reads every
// "short uploaded …" line (plan/shorts.json → the PC helper sets "Related video", no API for that).
async function uploadShorts(files, mainId) {
  const { upload } = require('./upload');
  const sub = cfg.channelIds?.[CHANNEL] ? `🔔 ${T('subWord')}: https://www.youtube.com/channel/${cfg.channelIds[CHANNEL]}?sub_confirmation=1` : null;
  for (const [i, { file, w, q, si = i }] of files.entries()) { try { const ask = q ? NU.shortTitle(q, wordOf, T) : T('hookAsk', { word: w.word });
    const at = !PUBAT ? undefined : U.series === 'IE' ? require('../vocab/schedule').shortAt(Number(U.unit), si) : new Date(Date.parse(PUBAT) + si * 2 * 3600e3).toISOString();   // scheduled: IELTS from vocab/schedule.js, others 2 hours apart
    const sTitle = require('./vocab-series').seriesTitleFor(cfg, { channel: CHANNEL, series: U.series, lang: LANG, n: Number(U.unit), short: true, vars: { title: ask } })
      || `${ask} | ${S.series[U.series] || T('badge')} #shorts`.slice(0, 100);
    const sDesc = [mainId ? `▶ ${T('shortMore', { n: U.words.length })}: https://youtu.be/${mainId}` : sub, '', q ? NU.shortText(q, wordOf) : `${w.word} — ${w.meaning}`, '', T('aiNote'), '', [...S.hashtags, 'shorts'].map((h) => `#${h}`).join(' ')].filter((x) => x !== null).join('\n');
    const su = await upload(CHANNEL, { title: sTitle, description: sDesc, tags: [...S.tags, w.word, 'shorts'].slice(0, 20), categoryId: '27', publishAt: at, defaultLanguage: { zh: 'zh-TW' }[LANG] || LANG }, file, null, { review: false, publishNow: !PUBAT, expectChannel: cfg.channelIds?.[CHANNEL] || null, madeForKids: KIDS, allowDuplicate: flag('replace') });
    console.log(`✔ short uploaded to "${CHANNEL}" (${at ? `scheduled ${at}` : 'PUBLIC'}) ${su.url}${mainId ? ` for https://youtu.be/${mainId}` : ' (shorts only)'}${su.duplicate ? ' (already there)' : ''}`);
  } catch (e) { console.log(`⚠ short NOT uploaded (${String(e.message).split('\n')[0]})`); } }
}
// --shorts-only (owner 2026-12-10 #6: ja/zh mains paused): build the Shorts; with --upload --public put them up without a main video
if (SHORTS_ONLY && !opt('retitle') && !opt('series-link')) (async () => {
  const files = await buildShorts();
  if (flag('upload') && (flag('public') || PUBAT)) await uploadShorts(files, opt('main') || null);
})().catch((e) => { console.error(e.stderr?.toString() || e); process.exit(1); });

// ---------- --volume (owner 2026-12-12, OWNER-RULES §29/§45-5): this unit's three voice-only parts for the "권" long video ----------
// upload/vocab-volume.js joins the parts of several units (title card, music, before-sleep review, chapters). Per §29:
//   ① story   — every panel's mixed line (audio/<lang>/Pnn.mp3), the guess beat, then the small word/meaning box (= Round 1, no hook)
//   ② words   — each word on its panel picture: English → pause → meaning (narrator clip audio/<lang>/M_<word>.mp3) → English again
//   ③ english — every panel's English line, a little slower, with a pause after it
// Writes out/vocab/<ID>-<lang>/<ID>.vol.{story,words,english}.mp4 + <ID>.vol.json. No music, no progress bar, no chips (§43).
const VOLUME = flag('volume');
const VOL_TXT = { ko: { story: ['① 이야기로 듣기', '영어 단어가 나오면 뜻을 먼저 짐작해 보세요'], words: ['② 단어 익히기', '영어 → 잠깐 생각 → 뜻'], english: ['③ 영어로만 듣기', '눈 감고 들어도 괜찮아요'], unit: (n) => `${n}과` } }[LANG];
const mClip = (w) => path.join(UNIT, 'audio', LANG, `M_${w.word.replace(/\W+/g, '_').replace(/^_|_$/g, '')}.mp3`);
// --volume-info: only this unit's word data for the volume Shorts (upload/vocab-volume.js --shorts) — no rendering
if (flag('volume-info')) {
  const miss = U.words.filter((w) => !fs.existsSync(mClip(w))).map((w) => path.relative(UNIT, mClip(w)));
  if (miss.length) { console.log(`QA FAIL (volume) — meaning clips missing (vocab-comics scripts/meaning_voice.py):\n${miss.map((x) => '  ✖ ' + x).join('\n')}`); process.exit(1); }
  const info = { unit: ID, lang: LANG, series: U.series, n: Number(U.unit), title: U.title_local, open: OPEN,
    words: U.words.map((w) => ({ word: w.word, meaning: w.meaning, en: aud(w.audio), m: mClip(w), img: pic(panelOf(w.panel).image) })) };
  fs.writeFileSync(path.join(OUT, `${ID}.volinfo.json`), JSON.stringify(info, null, 1)); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`VOLUME INFO OK ${ID} ${LANG} (${info.words.length} words)`); process.exit(0);
}
if (VOLUME) (async () => {
  if (!VOL_TXT) throw new Error(`--volume: no volume texts for "${LANG}" yet (ko only)`);
  const miss = U.words.filter((w) => !fs.existsSync(mClip(w))).map((w) => path.relative(UNIT, mClip(w)));
  if (miss.length) { console.log(`QA FAIL (volume) — meaning clips missing (vocab-comics scripts/meaning_voice.py):\n${miss.map((x) => '  ✖ ' + x).join('\n')}`); process.exit(1); }
  const { encodeScenes } = require('./vocab-scenes');
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: W, height: H } });
  const render = async (html) => { const o = tmp('png'), f = o.replace(/\.png$/, '.html'); fs.writeFileSync(f, `<!doctype html><meta charset="utf-8">${html}`);
    await page.goto(`file://${f}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: o, omitBackground: true }); return o; };
  const renderGloss = async (html) => { const ov = await render(html);   // same as the daily build: overlay + rounded mask of #gloss for the blurred backdrop
    const r = await page.evaluate(() => { const b = document.getElementById('gloss').getBoundingClientRect(); const g = document.getElementById('gloss');
      document.body.style.background = '#000'; [...document.body.children].forEach((e) => { if (e !== g) e.style.visibility = 'hidden'; });
      g.style.background = '#fff'; g.style.boxShadow = 'none'; g.style.border = '2px solid #fff'; g.style.color = '#fff'; g.querySelectorAll('*').forEach((e) => { e.style.color = '#fff'; });
      const ev = (v) => v + (v % 2); const x = Math.floor(b.x / 2) * 2, y = Math.floor(b.y / 2) * 2; return { x, y, w: ev(Math.ceil(b.right) - x), h: ev(Math.ceil(b.bottom) - y) }; });
    const mask = tmp('png'); await page.screenshot({ path: mask, clip: { x: r.x, y: r.y, width: r.w, height: r.h } });
    return { ov, blur: { ...r, mask } }; };
  const wa = (w) => ({ f: aud(wordOf[w].audio), d: wordOf[w].audio_sec || dur(aud(wordOf[w].audio)) });
  const head = async (k) => ({ img: OPEN, parts: [{ ov: await render(roundCard(`${VOL_TXT.unit(Number(U.unit))} · ${U.title_local}`, VOL_TXT[k][0], VOL_TXT[k][1])), d: 2.6 }], sounds: [] });
  const parts = {};
  // ① story
  { const sc = [await head('story')];
    for (const p of U.panels) {
      const lines = arr(p.step1), pos = arr(p.speaker_position), sounds = []; const sv = await sentenceVoice(p);
      if (!sv) throw new Error(`panel ${p.panel}: no mixed line voice`);
      sounds.push({ f: sv.f, at: 0.6 }); const dA = 0.6 + sv.d + 0.5 + 0.4, dQ = Number(cfg.vocabGuessSec) || 2.5;
      let tw = dA + dQ + 0.3; p.target_words.forEach((x) => { sounds.push({ f: wa(x).f, at: tw }); tw += wa(x).d + 0.5; });
      const b1 = say(lines.map((l) => hi(l, p.target_words)), pos), G = await renderGloss(page0(b1 + glossBox(p.target_words.map((x) => wordOf[x]))));
      sc.push({ img: pic(p.image), parts: [{ ov: await render(page0(b1)), d: dA }, { ov: await render(page0(b1 + guessTag())), d: dQ }, { ov: G.ov, blur: G.blur, d: Math.max(2.4, tw - dA - dQ + 0.8) }], sounds });
    }
    parts.story = sc; }
  // ② words (story order)
  { const sc = [await head('words')];
    const card = (w, show) => page0(`${shade(0.45)}<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#fff;border:8px solid ${INK};border-radius:48px;padding:50px 90px;text-align:center;min-width:900px;box-shadow:0 14px 0 rgba(29,36,51,.3)">
      <div style="font-size:${w.word.length > 10 ? 120 : 150}px;line-height:1.1">${esc(w.word)}</div>
      <div style="font-size:${w.meaning.length > 22 ? 54 : w.meaning.length > 12 ? 68 : 84}px;margin-top:22px;max-width:1300px;${show ? '' : 'visibility:hidden'}"><span style="background:${YEL};border-radius:16px;padding:0 22px;box-decoration-break:clone;-webkit-box-decoration-break:clone">${esc(w.meaning)}</span></div></div>`);
    for (const w of U.words) {
      const e = wa(w.word), m = { f: mClip(w), d: dur(mClip(w)) }, dA = 0.5 + e.d + 2.5;
      sc.push({ img: pic(panelOf(w.panel).image), parts: [{ ov: await render(card(w, false)), d: dA }, { ov: await render(card(w, true)), d: 0.3 + m.d + 0.6 + e.d + 1.0 }],
        sounds: [{ f: e.f, at: 0.5 }, { f: m.f, at: dA + 0.3 }, { f: e.f, at: dA + 0.3 + m.d + 0.6 }] });
    }
    parts.words = sc; }
  // ③ english (a little slower: atempo 0.9)
  { const sc = [await head('english')];
    for (const p of U.panels) {
      const pv = panelVoice(p), slow = path.join(TTSDIR, `slow-${ID}-P${p.panel}.wav`);
      if (!fs.existsSync(slow)) sh(`ffmpeg -y -loglevel error -i "${pv.f}" -af atempo=0.9 -ar 44100 -ac 1 "${slow}"`);
      const d = dur(slow), en = arr(p.step3).map((l) => hi(l, p.target_words, true)).join('<br>');
      sc.push({ img: pic(p.image), parts: [{ ov: await render(page0(bubble(en, arr(p.speaker_position)[0], { en: true }))), d: 0.5 + d + 1.5 }], sounds: [{ f: slow, at: 0.5 }] });
    }
    parts.english = sc; }
  await browser.close();
  const info = { unit: ID, lang: LANG, series: U.series, n: Number(U.unit), title: U.title_local, parts: [], words: U.words.map((w) => ({ word: w.word, meaning: w.meaning, en: aud(w.audio), m: mClip(w), img: pic(panelOf(w.panel).image) })) };
  for (const k of ['story', 'words', 'english']) {
    const f = path.join(OUT, `${ID}.vol.${k}.mp4`); const d = encodeScenes(parts[k], f, { tmpDir: path.join(TMP, k), W, H, FPS, log: console.log });
    info.parts.push({ name: k, label: VOL_TXT[k][0], file: f, d }); console.log(`✔ ${f} (${mmss(d)})`);
  }
  fs.writeFileSync(path.join(OUT, `${ID}.vol.json`), JSON.stringify(info, null, 1));
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`VOLUME PARTS OK ${ID} ${LANG} — ${mmss(info.parts.reduce((a, x) => a + x.d, 0))}`);
})().catch((e) => { console.error(e.stderr?.toString() || e); process.exit(1); });

if (!opt('retitle') && !opt('series-link') && !flag('thumb-only') && !SHORTS_ONLY && !VOLUME) (async () => {
  const browser = SRTFOR ? { close() {} } : await chromium.launch();
  const page = SRTFOR ? null : await browser.newPage({ viewport: { width: W, height: H } });
  const render = async (html, out, opaque) => { if (SRTFOR) return null; const o = out || tmp('png'), f = o.replace(/\.png$/, '.html'); fs.writeFileSync(f, `<!doctype html><meta charset="utf-8">${html}`);
    await page.goto(`file://${f}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: o, omitBackground: !opaque }); return o; };
  // overlay + where #gloss is + a rounded white-on-black mask of it (for the blurred backdrop)
  const renderGloss = async (html) => { const ov = await render(html); if (!ov) return { ov: null };
    const r = await page.evaluate(() => { const b = document.getElementById('gloss').getBoundingClientRect(); const g = document.getElementById('gloss');
      document.body.style.background = '#000'; [...document.body.children].forEach((e) => { if (e !== g) e.style.visibility = 'hidden'; });
      g.style.background = '#fff'; g.style.boxShadow = 'none'; g.style.border = '2px solid #fff'; g.style.color = '#fff'; g.querySelectorAll('*').forEach((e) => { e.style.color = '#fff'; });
      const ev = (v) => v + (v % 2); const x = Math.floor(b.x / 2) * 2, y = Math.floor(b.y / 2) * 2; return { x, y, w: ev(Math.ceil(b.right) - x), h: ev(Math.ceil(b.bottom) - y) }; });   // even numbers: the video is yuv420
    const mask = tmp('png'); await page.screenshot({ path: mask, clip: { x: r.x, y: r.y, width: r.w, height: r.h } });
    return { ov, blur: { ...r, mask } }; };

  // ---------- timeline: scenes = one picture (slow zoom) + overlays shown for part of the scene + sounds ----------
  const scenes = [], chapters = [];
  const scene = (img, parts, sounds = []) => scenes.push({ img, parts, sounds, d: parts.reduce((a, p) => a + p.d, 0) });
  const now = () => scenes.reduce((a, s) => a + s.d, 0);
  const wa = (w) => ({ f: aud(wordOf[w].audio), d: wordOf[w].audio_sec || dur(aud(wordOf[w].audio)) });
  const total = U.panels.length;

  if (SFLOW) await SHORTFLOW.build({ EXAM, HOOKX, NUANCE, U, T, S, INK, YEL, SERIES_COLOR, OPEN, END, wordOf, scene, now, chapters, render, renderGloss, page0, bubble, say, hi, chip, shade, esc, arr, pic, aud, dur, wa, panelOf, sentenceVoice, shuffled, progress: (x) => { PRG = x; } });
  else {   // every other flow, unchanged (not re-indented on purpose)
  if (V2 && HOOKX) {   // owner 2026-12-12 (§38): "which word?" contrast question — two words, 3-2-1, both meanings, answer
    const hp = U.panels.find((p) => p.panel === HOOKX.panel) || HOOKP, b = bubble(esc(HOOKX.line), arr(hp.speaker_position)[0]);
    const ws = HOOKX.cards.map((c) => c.word), wf = (w) => (HOOKX.audio?.[w] ? { f: aud(HOOKX.audio[w]), d: dur(aud(HOOKX.audio[w])) } : wa(w));
    const askHtml = esc(HOOKX.ask).replace(new RegExp(`\\b(${ws.map(reEsc).join('|')})\\b`, 'g'), `<span style="color:${YEL}">$1</span>`);
    const askP = (n) => page0(b + `<div style="position:absolute;left:0;right:0;bottom:120px;text-align:center"><div style="display:inline-block;background:${INK};color:#fff;font-size:72px;padding:18px 56px;border-radius:999px">🤔 ${askHtml}</div></div>` +
      (n ? `<div style="position:absolute;right:60px;bottom:50px;width:170px;height:170px;border-radius:50%;background:${YEL};border:8px solid ${INK};display:flex;align-items:center;justify-content:center;font-size:110px">${n}</div>` : ''));
    const sounds = []; let t = 0.6; for (const w of ws) { const a = wf(w); sounds.push({ f: a.f, at: t }); t += a.d + 0.5; }
    const parts = [{ ov: await render(askP(0)), d: Math.max(2.0, t + 0.2), cc: HOOKX.ask }];
    for (const n of [3, 2, 1]) parts.push({ ov: await render(askP(n)), d: 0.8, cc: HOOKX.ask });
    const tR = parts.reduce((a, x) => a + x.d, 0), ans = wf(HOOKX.answer);
    sounds.push({ f: ans.f, at: tR + 0.3 }, { f: ans.f, at: tR + 0.3 + ans.d + 0.5 });
    const topTag = `<div style="position:absolute;left:0;right:0;top:60px;text-align:center"><span style="background:${YEL};color:${INK};font-size:56px;padding:14px 46px;border-radius:999px;border:6px solid ${INK}">${esc(HOOKX.more)}</span></div>`;
    parts.push({ ov: await render(page0(revealCard(HOOKX.cards) + topTag)), d: Math.max(4.6, 0.3 + 2 * ans.d + 2.6), cc: `${HOOKX.cards.map((c) => `${c.word} = ${c.meaning}`).join(' / ')} — ${HOOKX.more}` });
    scene(pic(hp.image), parts, sounds);
  } else if (V2) {   // v2: ask, 3-2-1, answer — the hook is paid off within ~8 s, then straight into the story
    const hp = HOOKP, hw = HOOKW, ha = wa(hw.word), b = bubble(arr(hp.step1).map((l) => hi(l, [hw.word])).join('<br>'), arr(hp.speaker_position)[0]);
    const askP = (n) => page0(b + `<div style="position:absolute;left:0;right:0;bottom:120px;text-align:center"><div style="display:inline-block;background:${INK};color:#fff;font-size:66px;padding:16px 50px;border-radius:999px">🤔 ${T('hookAsk', { word: `<span style="color:${YEL}">${esc(hw.word)}</span>` })}</div></div>` +
      (n ? `<div style="position:absolute;right:60px;bottom:50px;width:170px;height:170px;border-radius:50%;background:${YEL};border:8px solid ${INK};display:flex;align-items:center;justify-content:center;font-size:110px">${n}</div>` : ''));
    const parts = [{ ov: await render(askP(0)), d: Math.max(1.6, 0.5 + ha.d + 0.6), cc: T('hookAsk', { word: hw.word }) }];
    for (const n of [3, 2, 1]) parts.push({ ov: await render(askP(n)), d: 0.8, cc: T('hookAsk', { word: hw.word }) });
    const tR = parts.reduce((a, x) => a + x.d, 0);
    parts.push({ ov: await render(page0(b + revealCard([hw]) + howTag(T('hookMore', { n: U.words.length })))), d: Math.max(2.8, 0.3 + ha.d + 1.8), cc: `${hw.word} = ${hw.meaning} — ${T('hookMore', { n: U.words.length })}` });
    scene(pic(hp.image), parts, [{ f: ha.f, at: 0.5 }, { f: ha.f, at: tR + 0.3 }]);
  } else { const hp = HOOKP, hw = HOOKW, ha = wa(hw.word);   // panel 2's word: the answer comes ~15 s later in Round 1
    scene(pic(hp.image), [{ ov: await render(hookCard(hp, hw)), d: Math.max(4.2, 2.0 + ha.d + 1.0), cc: `${T('hookAsk', { word: hw.word })} ${T('hookSub')}` }], [{ f: ha.f, at: 0.5 }, { f: ha.f, at: 2.0 }]); }
  if (S.ccHead || SRTFOR) scene(OPEN, [{ ov: await render(ccCard()), d: 5, cc: S.ccHead ? `${S.ccHead} ${S.ccSteps}` : T('ccNote') }]);   // English edition: meanings in the viewer's own language come from auto-translated subtitles

  const reviewScenes = async (list, head, sub) => {   // picture → 3-2-1 → word + meaning (classic: previous unit at the start; v2: spaced, at the end)
    scene(OPEN, [{ ov: await render(roundCard('REVIEW', head, sub)), d: 2.4, cc: `${head} — ${sub}` }]);
    for (const [i, w] of list.entries()) {
      const d = w.d || dur(w.f), c = chip(head, i + 1, list.length), ask = (n) => page0(`<div style="position:absolute;left:0;right:0;top:40px;text-align:center"><span style="background:${INK};color:#fff;font-size:60px;padding:14px 44px;border-radius:999px">${esc(T('recallAsk'))} <span style="color:${YEL};letter-spacing:4px">${esc(gap(w.word))}</span></span></div><div style="position:absolute;right:60px;bottom:50px;width:150px;height:150px;border-radius:50%;background:${YEL};border:8px solid ${INK};display:flex;align-items:center;justify-content:center;font-size:96px;color:${INK}">${n}</div>${c}`);
      const parts = []; for (const n of [3, 2, 1]) parts.push({ ov: await render(ask(n)), d: 0.8, cc: `${T('recallAsk')} ${gap(w.word)}` });
      parts.push({ ov: await render(recallShow(w, i, c)), d: Math.max(1.8, d + 1.0), cc: `${w.word} = ${w.meaning}` });
      scene(w.img, parts, [{ f: w.f, at: 2.5 }]);
    }
  };
  if (PREV && !V2) {   // owner 2026-12-09 (#5): three words from the previous unit, picture → 3-2-1 → word + meaning
    chapters.push({ t: 0, label: T('reviewHead') });
    await reviewScenes(PREV, T('reviewHead'), T('reviewSub'));
  }
  if (FLOW === 'nuance') {   // 7-second demo of the method on the first word, so the viewer gets the idea before the story starts
    const p = U.panels[0], w = wordOf[p.target_words[0]], pos = arr(p.speaker_position)[0], b = bubble(arr(p.step1).map((l) => hi(l, [w.word])).join('<br>'), pos);
    scene(pic(p.image), [{ ov: await render(page0(b + howTag(T('how1')))), d: 2.6, cc: T('how1') }, { ov: await render(page0(b + guessTag())), d: 1.4, cc: T('guess') },
      { ov: await render(page0(b + revealCard([w]) )), d: 2.2, cc: `${w.word} = ${w.meaning}` }, { ov: await render(page0(b + revealCard([w]) + howTag(T('how2')))), d: 2.6, cc: T('how2') }], [{ f: wa(w.word).f, at: 0.6 }, { f: wa(w.word).f, at: 4.2 }]);
  }
  chapters.push({ t: chapters.length ? now() : 0, label: T('r1') });   // no review: Round 1 is the first chapter (00:00, hook included)
  scene(OPEN, [{ ov: await render(roundCard('ROUND 1', T(FLOW === 'nuance' ? 'r1HeadN' : 'r1Head'), T(FLOW === 'nuance' ? 'r1SubN' : 'r1Sub'))), d: 2.6, cc: FLOW === 'nuance' ? `${T('r1HeadN')} ${T('r1SubN')}` : `${T('r1Head')} ${T('r1Sub')}` }]);
  for (const [k, p] of U.panels.entries()) {
    PRG = k / total * 0.25;
    const lines = arr(p.step1), pos = arr(p.speaker_position), sounds = []; let t = 1.3;
    const sv = await sentenceVoice(p);   // whole sentence: native language with the English word (owner 2026-12-08)
    if (sv) { sounds.push({ f: sv.f, at: 0.6 }); t = 0.6 + sv.d + 0.5; }
    else p.target_words.forEach((w) => { sounds.push({ f: wa(w).f, at: t }); t += wa(w).d + 0.7; });
    if (FLOW === 'nuance') {   // sentence → guess → meaning + feeling, all on the same picture
      const b = say(lines.map((l) => hi(l, p.target_words)), pos) + chip(T('r1'), k + 1, total), ws = p.target_words.map((x) => wordOf[x]);
      const dA = t + 0.3, dB = 1.4; let tc = dA + dB + 0.3; ws.forEach((x) => { sounds.push({ f: wa(x.word).f, at: tc }); tc += wa(x.word).d + 0.5; });
      scene(pic(p.image), [{ ov: await render(page0(b)), d: dA, cc: lines.join(' ') }, { ov: await render(page0(b + guessTag())), d: dB, cc: T('guess') },
        { ov: await render(page0(b + revealCard(ws))), d: Math.max(2.6 + 1.2 * (ws.length - 1), tc - dA - dB + 1.0), cc: ws.map((x) => `${x.word} = ${x.meaning}${x.nuance ? ` (${x.nuance})` : ''}`).join(' / ') }], sounds);
      continue;
    }
    // owner 2026-12-06 (final): first version + small word/meaning box bottom right (cfg.vocabGloss true; false = sentence only)
    const b1 = say(lines.map((l) => hi(l, p.target_words)), pos) + chip(T('r1'), k + 1, total);
    if (!cfg.vocabGloss) { scene(pic(p.image), [{ ov: await render(page0(b1)), d: Math.max(5.5, t + 2.2), cc: lines.join(' ') }], sounds); continue; }
    // with the sentence voice, the English word is heard once more while its meaning box is up
    // owner 2026-12-09 (#2): a 1-second "what could it mean?" beat before the meaning box, so Round 1 really is a guess
    let dB = Math.max(2.6, 5.5 - (t + 0.4)); const dA = t + 0.4, dQ = Number(opt('guess-sec')) || Number(cfg.vocabGuessSec) || (V2 ? 1.5 : 1.0);   // v2 (owner 2026-12-10): 1.5 s; owner 2026-12-12 (§38): cfg.vocabGuessSec 2.5
    if (sv) { let tw = dA + dQ + 0.3; p.target_words.forEach((x) => { sounds.push({ f: wa(x).f, at: tw }); tw += wa(x).d + 0.5; }); dB = Math.max(2.2, tw - dA - dQ + 0.6); }
    const G = await renderGloss(page0(b1 + glossBox(p.target_words.map((x) => wordOf[x]))));
    scene(pic(p.image), [{ ov: await render(page0(b1)), d: dA, cc: lines.join(' ') }, { ov: await render(page0(b1 + guessTag())), d: dQ, cc: T('guess') }, { ov: G.ov, blur: G.blur, d: dB, cc: lines.join(' ') }], sounds);
  }

  PRG = null;
  if (FLOW !== 'nuance' && !V2) chapters.push({ t: now(), label: T('check') });
  if (FLOW !== 'nuance' && !V2) scene(OPEN, [{ ov: await render(roundCard('CHECK', T('check'), T('checkSub'), subStrip())), d: 3.2, cc: `${T('check')} — ${T('checkSub')}` }]);
  for (const [i, w] of (FLOW === 'nuance' || V2 ? [] : U.words).entries()) { const a = wa(w.word);
    scene(pic(panelOf(w.panel).image), [{ ov: await render(wordCard(w, i)), d: Math.max(2.4, 0.4 + a.d + 1.2), cc: `${w.word} (${w.pos}) = ${w.meaning}${w.synonym ? ` (≈ ${w.synonym})` : ''}${w.collocation ? `. ${w.collocation}` : ''}` }], [{ f: a.f, at: 0.4 }]); }   // owner 2026-12-09 (#2): shorter check

  chapters.push({ t: now(), label: T('r2') });
  const tipLine = V2 ? `<div style="position:absolute;left:0;right:0;top:110px;text-align:center"><span style="background:${YEL};color:${INK};font-size:44px;padding:10px 34px;border-radius:999px;border:5px solid ${INK}">✋ ${esc(T('scoreTip'))}</span></div>` : '';
  scene(OPEN, [{ ov: await render(roundCard('ROUND 2', T('r2Head'), T('r2Sub'), (FLOW === 'nuance' || V2 ? subStrip() : '') + tipLine)), d: FLOW === 'nuance' || V2 ? 3.4 : 2.6, cc: `${T('r2Head')} — ${T('r2Sub')}${V2 ? ` ${T('scoreTip')}` : ''}` }]);
  for (const [k, p] of (V2 ? shuffled(U.panels, 'r2') : U.panels).entries()) {
    PRG = V2 ? 0.25 + k / total * 0.25 : null;
    const pos = arr(p.speaker_position), q = arr(p.step2).map(blank), a = arr(p.step1).map((l) => hi(l, p.target_words)), c = chip(T('r2'), k + 1, total);
    const qc = arr(p.step2).join(' ').replace(/[()]/g, '').replace(/_+/g, '…').replace(/\s+/g, ' ');
    const parts = [{ ov: await render(page0(say(q, pos) + c)), d: V2 ? 1.0 : 1.6, cc: qc }];
    for (const n of [3, 2, 1]) parts.push({ ov: await render(page0(say(q, pos, { count: n }) + c)), d: 1, cc: qc });
    const t0 = V2 ? 4.0 : 4.6, sounds = []; let t = t0 + 0.25; p.target_words.forEach((w) => { sounds.push({ f: wa(w).f, at: t }); t += wa(w).d + 0.6; });
    parts.push({ ov: await render(page0(say(a, pos) + c)), d: Math.max(V2 ? 2.4 : 2.8, t - t0 + 1.2), cc: arr(p.step1).join(' ') });
    scene(pic(p.image), parts, sounds);
  }

  chapters.push({ t: now(), label: T('r3') });
  PRG = null;
  scene(OPEN, [{ ov: await render(roundCard('ROUND 3', T('r3Head'), T('r3Sub'))), d: V2 ? 2.2 : 2.6, cc: `${T('r3Head')} — ${T('r3Sub')}` }]);
  for (const [k, p] of (V2 ? shuffled(U.panels, 'r3') : U.panels).entries()) {
    PRG = V2 ? 0.5 + k / total * 0.25 : null;
    const pos = arr(p.speaker_position)[0], en = arr(p.step3).map((l) => hi(l, p.target_words, true)).join('<br>');
    const pv = panelVoice(p), c = chip(T('r3'), k + 1, total), d = pv.d, r3cc = SRTFOR ? arr(p.step1).join(' ') : arr(p.step3).join(' ');
    // owner 2026-12-12: no "🔊 listen" label under the English sentence (it only reserves the space of the "repeat" line so the bubble does not jump). Do not add it back.
    scene(pic(p.image), [{ ov: await render(page0(bubble(en, pos, { en: true, note: `<span style="visibility:hidden">🎤 ${T('repeat')}</span>` }) + c)), d: 0.5 + d + 0.4, cc: r3cc }, { ov: await render(page0(bubble(en, pos, { en: true, note: `🎤 ${T('repeat')}` }) + c)), d: d + 1.1, cc: r3cc }], [{ f: pv.f, at: 0.5 }]);
  }

  chapters.push({ t: now(), label: T('chRecall') });
  PRG = null;
  scene(OPEN, [{ ov: await render(roundCard('FINAL', T('recall'), T('recallSub'))), d: V2 ? 2.2 : 2.6, cc: `${T('recall')} — ${T('recallSub')}` }]);
  const finalWords = V2 ? shuffled(U.words, 'final') : U.words;
  for (const [i, w] of finalWords.entries()) {
    PRG = V2 ? 0.75 + i / finalWords.length * 0.25 : null;
    scene(pic(panelOf(w.panel).image), [{ ov: await render(recallAsk(i)), d: 2, cc: T('recallAsk') }, { ov: await render(recallShow(w, i)), d: Math.max(1.6, wa(w.word).d + 0.9), cc: `${w.word} = ${w.meaning}` }], [{ f: wa(w.word).f, at: 2.15 }]);
  }

  PRG = null;
  if (V2 && SPACED) { chapters.push({ t: now(), label: T('bonusHead') }); await reviewScenes(SPACED, T('bonusHead'), T('bonusSub')); }
  if (V2) {   // how many did you get? (self-score; asks for a comment only where comments exist — not on made-for-kids videos)
    const n = U.words.length, a = Math.ceil(n * 0.83), b = Math.ceil(n * 0.58);
    const lines = T('scoreLines', { a, b, c: a - 1 }), ask = KIDS ? '' : `<div style="font-size:44px;margin-top:26px;background:#fff;color:${INK};padding:8px 30px;border-radius:999px">💬 ${esc(T('scoreAsk'))}</div>`;
    scene(END, [{ ov: await render(page0(`${shade(0.7)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center">
      <div style="font-size:50px;color:${YEL}">SCORE</div><div style="font-size:110px;margin-top:6px">${esc(T('scoreHead'))}</div><div style="font-size:46px;margin-top:22px;font-weight:700;max-width:1600px">${esc(lines)}</div>${ask}</div>`)), d: 4.5, cc: `${T('scoreHead')} ${lines}${KIDS ? '' : ` ${T('scoreAsk')}`}` }]);
  }
  scene(END, [{ ov: await render(endCard()), d: V2 ? 8 : 9, cc: `${T('endLine', { n: U.words.length })} ${U.words.map((w) => w.word).join(', ')}` }]);
  }

  // ---------- subtitles (.srt): what each screen says, so YouTube can auto-translate it into the viewer's language ----------
  const cues = []; { let t = 0; for (const s of scenes) for (const p of s.parts) { if (p.cc) { const last = cues.at(-1); if (last && last.text === p.cc && Math.abs(last.b - t) < 0.01) last.b = t + p.d; else cues.push({ a: t, b: t + p.d, text: p.cc }); } t += p.d; } }
  const st = (x) => { const ms = Math.round(x * 1000); return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  const srt = path.join(OUT, SRTFOR ? `${ID}.${SRTFOR}-edition.${LANG}.srt` : `${ID}.${LANG}.srt`); fs.writeFileSync(srt, cues.map((c, i) => `${i + 1}\n${st(c.a)} --> ${st(c.b - 0.04)}\n${c.text}\n`).join('\n'));

  if (SRTFOR) { fs.rmSync(TMP, { recursive: true, force: true }); console.log(`✔ ${srt} (${cues.length} lines, ${LANG} text on the ${SRTFOR} edition's timeline)`);
    if (opt('video')) { await addCaption(CHANNEL, opt('video'), LANG, srt); console.log(`✔ ${YTLANG[LANG][1]} subtitles added to https://youtu.be/${opt('video')}`); } return; }

  // --flow short --stills: one picture of every screen + the timeline, no video (a quick look before the long render)
  if (SFLOW && flag('stills')) { await browser.close(); const dir = path.join(OUT, 'stills'); SHORTFLOW.stills({ scenes, dir, sh }); SHORTFLOW.writeTimeline(path.join(OUT, `${ID}.timeline.json`), { length: now(), chapters, scenes, dur });
    fs.rmSync(TMP, { recursive: true, force: true }); console.log(`STILLS OK ${ID} — ${mmss(now())} (${scenes.length} scenes) → ${dir}`); SHORTFLOW.warn(now()).forEach((x) => console.log('  ⚠ ' + x)); return; }

  // ---------- video: per scene, picture with a slow 5% zoom, overlays switched on by time ----------
  const vids = [];
  for (const [i, s] of scenes.entries()) {
    const o = tmp('mp4'), n = Math.round(s.d * FPS); let t = 0;
    const ins = s.parts.map((p) => `-loop 1 -t ${s.d.toFixed(3)} -i "${p.ov}"`).join(' '), masks = s.parts.filter((p) => p.blur);
    const mIns = masks.map((p) => `-loop 1 -t ${s.d.toFixed(3)} -i "${p.blur.mask}"`).join(' ');
    let chain = `[0:v]scale=${W * 2}:${H * 2},zoompan=z='1+0.05*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${n}:s=${W}x${H}:fps=${FPS}[b0]`;
    s.parts.forEach((p, k) => { const en = `enable='between(t,${t.toFixed(3)},${(t + p.d - 0.001).toFixed(3)})'`; let src = `b${k}`;
      if (p.blur) { const B = p.blur, mi = s.parts.length + 1 + masks.indexOf(p);
        chain += `;[b${k}]split[s${k}a][s${k}b];[s${k}b]crop=${B.w}:${B.h}:${B.x}:${B.y},boxblur=14:2,format=rgba[bl${k}];[${mi}:v]format=gray,scale=${B.w}:${B.h}[mk${k}];[bl${k}][mk${k}]alphamerge[bm${k}];[s${k}a][bm${k}]overlay=${B.x}:${B.y}:${en}[c${k}]`; src = `c${k}`; }
      chain += `;[${src}][${k + 1}:v]overlay=0:0:${en}[b${k + 1}]`; t += p.d; });
    chain += `;[b${s.parts.length}]fade=t=in:st=0:d=0.25,format=yuv420p[v]`;
    sh(`ffmpeg -y -loglevel error -i "${s.img}" ${ins} ${mIns} -filter_complex "${chain}" -map "[v]" -frames:v ${n} -r ${FPS} -c:v libx264 -preset veryfast -crf 20 "${o}"`);
    vids.push(o); s.d = n / FPS; if (i % 10 === 9) console.log(`  scenes ${i + 1}/${scenes.length}`);
  }
  await browser.close();
  const vList = tmp('txt'); fs.writeFileSync(vList, vids.map((f) => `file '${f}'`).join('\n'));
  const silent = tmp('mp4'); sh(`ffmpeg -y -loglevel error -f concat -safe 0 -i "${vList}" -c copy "${silent}"`);
  const length = scenes.reduce((a, s) => a + s.d, 0);

  // ---------- sound: every clip placed on one timeline, music ducked under the voices ----------
  const ev = []; let t0 = 0; for (const s of scenes) { s.sounds.forEach((x) => ev.push({ f: x.f, at: t0 + x.at })); t0 += s.d; }
  const voice = tmp('wav'), script = tmp('txt');
  fs.writeFileSync(script, ev.map((e, k) => `[${k}:a]aresample=44100,aformat=channel_layouts=mono,adelay=${Math.round(e.at * 1000)}[a${k}]`).join(';') + `;${ev.map((_, k) => `[a${k}]`).join('')}amix=inputs=${ev.length}:normalize=0:duration=longest,apad=whole_dur=${length.toFixed(3)}[a]`);
  sh(`ffmpeg -y -loglevel error ${ev.map((e) => `-i "${e.f}"`).join(' ')} -filter_complex_script "${script}" -map "[a]" -t ${length.toFixed(3)} -c:a pcm_s16le "${voice}"`);
  const main = path.join(OUT, `${ID}.mp4`), bgm = pickBgm(cfg.bgm, ID, ROOT), vol = ((cfg.bgmVolume || 0.14) * 0.8).toFixed(3);
  const mix = bgm ? `-stream_loop -1 -i "${bgm}" -filter_complex "[1:a]asplit=2[v1][sc];[2:a]volume=${vol},afade=t=in:d=2,afade=t=out:st=${Math.max(0, length - 3).toFixed(2)}:d=3[bg];[bg][sc]sidechaincompress=threshold=0.015:ratio=6:attack=30:release=600[bgd];[v1][bgd]amix=inputs=2:duration=first:normalize=0[a]" -map 0:v -map "[a]"` : '-map 0:v -map 1:a';
  sh(`ffmpeg -y -loglevel error -i "${silent}" -i "${voice}" ${mix} -c:v copy -c:a aac -b:a 160k -ar 44100 -ac 2 -t ${length.toFixed(3)} -movflags +faststart "${main}"`);

  // ---------- thumbnail ----------
  const thumb = await renderThumb();
  fs.rmSync(TMP, { recursive: true, force: true });

  // ---------- Shorts (owner 2026-12-09 #7; v2 2026-12-10 #2: several per unit, full-height layout) — see buildShorts() ----------
  const shortFiles = !SFLOW && (cfg.vocabShorts || []).includes(CHANNEL) ? await buildShorts() : [];
  const shortFile = shortFiles[0]?.file || null;

  // ---------- QA + metadata ----------
  const warnings = SFLOW ? SHORTFLOW.warn(length) : []; if (length > 8 * 60) warnings.push(`video is ${mmss(length)} (longer than 8 minutes)`);
  const real = dur(main); if (Math.abs(real - length) > 0.5) warnings.push(`file is ${real.toFixed(1)} s, timeline is ${length.toFixed(1)} s`);
  const title = titleOf();
  const { subLine } = require('./metadata');
  // {exam} = Mockday vocab slug of the series, {n} = unit without padding, {mdlang} = Mockday path prefix for this edition ('' for en)
  const MD_EXAM = { TC: 'toeic', IE: 'ielts', TF: 'toefl' }, MD_LANG = { en: '', ko: 'ko/', ja: 'ja/', zh: 'zh-TW/' };
  const fill = (u) => u.replace(/\{series\}/g, U.series).replace(/\{unit\}/g, String(U.unit).padStart(2, '0')).replace(/\{lang\}/g, LANG)
    .replace(/\{exam\}/g, MD_EXAM[U.series] || '').replace(/\{n\}/g, String(U.unit)).replace(/\{mdlang\}/g, MD_LANG[LANG] ?? '');
  const links = (LINKS.links || []).filter((l) => l.url && (!l.series || l.series.includes(U.series)) && (!l.langs || l.langs.includes(LANG)) && (l.slots || ['description']).includes('description')).sort((a, b) => (a.priority || 9) - (b.priority || 9));
  const sub = cfg.channelIds?.[CHANNEL] ? `🔔 ${T('subWord')}: https://www.youtube.com/channel/${cfg.channelIds[CHANNEL]}?sub_confirmation=1` : null;
  const description = [
    ...links.map((l) => `${l.label?.[LANG] || l.label}: ${fill(l.url)}`), ...(links.length ? [''] : []),
    ...(S.ccDesc ? [S.ccDesc, ''] : []), T(SFLOW ? 'sfDesc' : 'descLead', { n: U.words.length }), '',
    `📖 ${T('wordsHead')}`, ...U.words.map((w, i) => `${i + 1}. ${w.word} (${w.pos}) — ${w.meaning}${w.collocation ? ` · ${w.collocation}` : ''}${w.synonym ? ` · ≈ ${w.synonym}` : ''}`), '',
    `⏱ ${T('chaptersHead')}`, ...chapters.map((c) => `${mmss(c.t)} ${c.label}`), '',
    sub, T('aiNote'), '', S.hashtags.map((h) => `#${h}`).join(' '),
  ].filter((x) => x !== null).join('\n').slice(0, 4900);
  fs.writeFileSync(path.join(OUT, `${ID}.description.txt`), `${title}\n\n${description}`);
  console.log(`QA PASS — ${U.panels.length} panels, ${U.words.length} words, ${mmss(length)} (${scenes.length} scenes, ${ev.length} sounds)`); warnings.forEach((x) => console.log('  ⚠ ' + x));
  console.log(`✔ ${main}`);
  if (SFLOW) SHORTFLOW.writeTimeline(path.join(OUT, `${ID}.timeline.json`), { length, chapters, scenes, dur });   // for checking picture against sound
  if (!flag('upload')) return;
  if (!cfg.channelIds?.[CHANNEL]) { console.log(`not uploading: channel "${CHANNEL}" has no channelIds entry yet (never upload without the channel guard)`); process.exit(1); }
  const { upload } = require('./upload');
  const pub = flag('public');
  // --replace (2026-12-11): a new version of a unit already on the channel (ledger.replaced) — upload even though the title is
  // the same; without it upload.js returns the OLD video as "already there" and the publisher would set that one private.
  const up = await upload(CHANNEL, { title, description, tags: [...S.tags, U.title_local, ...U.words.map((w) => w.word)].slice(0, 25), categoryId: '27', publishAt: PUBAT || undefined, defaultLanguage: { zh: 'zh-TW' }[LANG] || LANG }, main, thumb, { review: !pub && !PUBAT, publishNow: pub, expectChannel: cfg.channelIds?.[CHANNEL] || null, madeForKids: KIDS, allowDuplicate: flag('replace') });
  console.log(`✔ uploaded to "${CHANNEL}" (${pub ? 'PUBLIC' : PUBAT ? `scheduled ${PUBAT}` : 'private'}) ${up.url}${up.duplicate ? ' (already there)' : ''}`);
  if (S.ccHead && up.id && !up.duplicate) {   // the "turn on subtitles" notice only makes sense with a real subtitle track
    try { await addCaption(CHANNEL, up.id, 'en', srt); console.log('✔ subtitles uploaded (English)'); } catch (e) { console.log(`⚠ subtitles NOT uploaded (${String(e.message).split('\n')[0]}) — the .srt file is in the run's artifact`); }
    nativeCc(up.id, CHANNEL);
  }
  // the Short goes up only with a public main video; its first description line points to it. The publisher records
  // "short uploaded … for <main>" and lists the pair in plan/shorts.json, so the PC helper sets the Shorts "Related video" (no API for that).
  if (shortFile && pub && up.id) await uploadShorts(shortFiles, up.id);
  // owner 2026-12-10 (#5): adult/exam series — a comment with the word list and the score question (no comments on made-for-kids
  // videos). The API cannot pin a comment or add end screens; those stay manual / PC helper.
  if (V2 && pub && up.id && !up.duplicate && !KIDS && cfg.vocabWordComment !== false) { try {
    const { google } = require('googleapis'); const { authorize } = require('./auth'); const yt = google.youtube({ version: 'v3', auth: await authorize(CHANNEL) });
    const cLinks = (LINKS.links || []).filter((l) => l.url && (!l.series || l.series.includes(U.series)) && (!l.langs || l.langs.includes(LANG)) && (l.slots || ['description']).includes('comment')).sort((a, b) => (a.priority || 9) - (b.priority || 9));
    const text = [`📖 ${T('wordsHead')}`, ...U.words.map((w, i) => `${i + 1}. ${w.word} — ${w.meaning}${w.synonym ? ` (≈ ${w.synonym})` : ''}`), '',
      ...cLinks.map((l) => `${l.label?.[LANG] || l.label}: ${fill(l.url)}`), ...(cLinks.length ? [''] : []), `💬 ${T('scoreHead')} ${T('scoreAsk')}`].join('\n').slice(0, 9000);
    await yt.commentThreads.insert({ part: ['snippet'], requestBody: { snippet: { channelId: cfg.channelIds[CHANNEL], videoId: up.id, topLevelComment: { snippet: { textOriginal: text } } } } });
    console.log('✔ word-list comment posted (pin it in Studio)');
  } catch (e) { console.log(`⚠ word-list comment NOT posted (${String(e.message).split('\n')[0]})`); } }
  if (pub && up.id && cfg.vocabSeriesLink !== false) { try { await seriesLink(up.id); } catch (e) { console.log(`⚠ series playlist/links NOT done (${String(e.message).split('\n')[0]}) — run again with --series-link ${up.id}`); } }
  fs.writeFileSync(path.join(OUT, `${ID}.upload.json`), JSON.stringify({ unit: ID, lang: LANG, channel: CHANNEL, public: pub, publishAt: PUBAT, ...up }, null, 1));
})().catch((e) => { console.error(e.stderr?.toString() || e); process.exit(1); });
