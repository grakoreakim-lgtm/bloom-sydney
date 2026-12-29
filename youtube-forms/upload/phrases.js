#!/usr/bin/env node
// Travel-phrase videos ("도착 후 가이드" series): a phrases/<id>.json → one 16:9 lesson video + vertical Shorts.
// Each phrase: situation (Korean) → phrase twice (normal, slow) → a pause to repeat → a short tip.
// Every image is shown exactly as long as its own audio, so the screen and the voice cannot drift apart.
//
//   node upload/phrases.js phrases/jp-restaurant.json [--fake-tts] [--upload] [--no-shorts] [--config upload/config.ci.json]
//   node upload/phrases.js --next --channel testhub --upload --date <D> --budget N   # an extra channel's own nightly episode
//   node upload/phrases.js phrases/<id>.json --sched --no-shorts --date <D> --at <ISO> --upload      # travel-day.js: one scheduled main
//   node upload/phrases.js phrases/<id>.json --only-short <idx> --date <D> --at <ISO> --upload           # travel-day.js: one scheduled Short
//   (same for wren; with --channel, channelSchedule.<ch>.days/perDay apply, counting that night's run-day videos too)
// Optional per-episode keys: ui {string overrides of the UI wording}, cta (own-product link with a per-video ?src tag),
// links [extra description lines after the cta, e.g. the matching guide], thumbYear (badge on the thumbnail, e.g. the test year),
// compactCards (smaller text on tip cards, no brand line: long explainer tips stay above the bottom bar).
//
// Output: out/phrases/<id>/<id>.mp4, .png, .qa.json, <id>.short<n>.mp4; --upload sends everything PRIVATE.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { chromium } = require('playwright');
const { synthesize, setBudget } = require('./narration');
const { pickBgm } = require('./mux');

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, 'config.ci.json'), 'utf8'));
const ROOT = path.join(__dirname, '..');
// --next --date <YYYY-MM-DD>: take the first episode in config.phraseQueue that is not in plan/produced.json yet
// (daily production; uploads are scheduled for that date's publish window instead of private)
const PRODUCED = path.join(ROOT, 'plan', 'produced.json');
const produced = fs.existsSync(PRODUCED) ? JSON.parse(fs.readFileSync(PRODUCED, 'utf8')) : {};
let file = argv.find((a) => !a.startsWith('--') && ![opt('config'), opt('date'), opt('budget'), opt('max'), opt('channel'), opt('lang'), opt('at'), opt('only-short')].includes(a));
// --channel <ch>: only episodes of that channel (e.g. testhub). Without it, episodes of the extra channels
// (keys of cfg.channelSchedule: gov, apps, wren, testhub …) are left out, so the main nightly pass (KO/EN) never
// spends its one slot on them — each extra channel gets its own pass with --channel.
const CH = opt('channel');
const chCache = {};
const channelOf = (id) => { if (!(id in chCache)) { try { chCache[id] = JSON.parse(fs.readFileSync(path.join(ROOT, 'phrases', `${id}.json`), 'utf8')).channel || 'ko'; } catch { chCache[id] = null; } } return chCache[id]; };
const chOk = (id) => (CH ? channelOf(id) === CH : !(cfg.channelSchedule && channelOf(id) in cfg.channelSchedule));
if (flag('next') && CH && opt('date') && cfg.channelSchedule?.[CH]) {
  // an extra channel's own pass: its weekdays and perDay (channelSchedule) count form videos made by run-day the same night too
  const sch = cfg.channelSchedule[CH], D = opt('date');
  const formsOfCh = new Set((cfg.extraTopics || []).filter((t) => t.channel === CH).map((t) => t.form));
  const made = Object.entries(produced).filter(([k, v]) => v?.date === D && (k.startsWith('phrases:') ? channelOf(k.slice(8)) === CH : formsOfCh.has(k.split(':')[0]))).length;
  if (!(sch.days || [0, 1, 2, 3, 4, 5, 6]).includes(new Date(`${D}T00:00:00Z`).getUTCDay())) { console.log(`PHRASES skipped: ${D} is not a ${CH} day (channelSchedule.${CH}.days)`); process.exit(0); }
  if (made >= (sch.perDay || 1)) { console.log(`PHRASES skipped: ${CH} already has ${made} video(s) for ${D} (channelSchedule.${CH}.perDay ${sch.perDay || 1})`); process.exit(0); }
}
if (flag('next')) {
  // phraseLimits (2026-12-06 owner: fewer Japanese conversation long videos for now): at most max mains per prefix in the last days
  const D0 = opt('date') || new Date().toISOString().slice(0, 10);
  const limited = (x) => (cfg.phraseLimits || []).some((l) => x.startsWith(l.prefix) && Object.entries(produced).filter(([k, v]) => k.startsWith(`phrases:${l.prefix}`) && v?.date && (Date.parse(D0) - Date.parse(v.date)) / 864e5 < (l.days || 7) && (Date.parse(D0) - Date.parse(v.date)) >= 0).length >= (l.max ?? 1));
  const id = (cfg.phraseQueue || []).find((x) => !produced[`phrases:${x}`] && chOk(x) && !limited(x));
  if (!id) { console.log('PHRASES none left in config.phraseQueue'); process.exit(0); }
  file = path.join(ROOT, 'phrases', `${id}.json`);
}
// --quiz-next --date D --budget N [--max 2]: extra quiz Shorts from finished comic episodes (no new art, no Gemini voice
// except the short hook line). Picks the first episode whose main video is on YouTube, whose art exists, and that still
// has phrases without a Short. Each phrase gets at most one Short (plan/shorts.json records form + idx).
const ONLY = opt('only-short') != null ? Number(opt('only-short')) : null;   // one given phrase as a Short of its public main
const QUIZ = flag('quiz-next') || ONLY != null;
const TRAVEL = require('./travel-plan').travelIds(cfg);   // the travel series has its own pace (travel-day.js): --quiz-next never takes or counts it
// --lang ko|en (with --quiz-next): only episodes of that language, no fallback — the extra daily one-liner Short in the
// language that is not the day's main quiz language (YT-2, owner 2026-12-09), so both KO and EN get a Short every day.
const QLANG = opt('lang');
const isEnId = (id) => String(id).endsWith('-en');
const SHORTS_FILE = path.join(ROOT, 'plan', 'shorts.json');
const shortsMap = fs.existsSync(SHORTS_FILE) ? JSON.parse(fs.readFileSync(SHORTS_FILE, 'utf8')) : {};
const mainOf = (id) => cfg.comicMains?.[id] || produced[`phrases:${id}`]?.url || null;
const doneIdx = (id, E) => {   // phrases that already have a Short (older card Shorts have no idx: they covered the phrases with a "short" line)
  const mine = Object.values(shortsMap).filter((v) => v.form === `phrases:${id}`);
  const set = new Set([...mine.filter((v) => v.idx != null).map((v) => v.idx), ...(cfg.quizSkip?.[id] || [])]);   // quizSkip: phrases already covered by Shorts made before tracking
  if (E && !cfg.quizSkip?.[id] && mine.some((v) => v.idx == null)) E.phrases.forEach((p, i) => { if (p.short) set.add(i); });   // an explicit quizSkip list wins over this guess
  return set;
};
if (flag('quiz-next')) {
  // alternate channels day by day (KO on even days, EN on odd days), falling back to the other one.
  // Comic episodes first; then the card episodes listed in cfg.quizCards (already public, no art needed: card-style Short).
  const all = [...new Set([...Object.keys(cfg.comicMains || {}), ...(cfg.phraseQueue || []).filter((x) => !(cfg.quizCards || []).includes(x)), ...(cfg.quizCards || [])])];
  const enDay = Number((opt('date') || new Date().toISOString()).slice(8, 10)) % 2 === 1;
  const ids = QLANG ? all.filter((x) => isEnId(x) === (QLANG === 'en')) : [...all.filter((x) => x.endsWith('-en') === enDay), ...all.filter((x) => x.endsWith('-en') !== enDay)];
  const pick = ids.find((id) => {
    if (!chOk(id) || TRAVEL.has(id)) return false;
    const fp = path.join(ROOT, 'phrases', `${id}.json`); if (!fs.existsSync(fp) || !mainOf(id)) return false;
    const E = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (!E.comic) { if (!(cfg.quizCards || []).includes(id)) return false; }
    else { const art = path.join(ROOT, 'phrases', 'art', E.comic.artFrom || E.id);
      if (!E.phrases.every((_, i) => fs.existsSync(path.join(art, `p${i + 1}.jpg`)))) return false; }
    return E.phrases.some((_, i) => !doneIdx(id, E).has(i));
  });
  if (!pick) { console.log('QUIZ none: no finished comic episode with phrases left'); process.exit(0); }
  file = path.join(ROOT, 'phrases', `${pick}.json`);
}
const P = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
// a new channel whose token is not in GitHub Secrets yet: skip before rendering costs anything (same as run-day.js)
if (flag('upload') && P.channel && !fs.existsSync(path.join(__dirname, 'secrets', `token-${P.channel}.json`))) { console.log(`PHRASES skipped ${P.id}: no token for channel ${P.channel} yet (add secret YT_REFRESH_TOKEN_${P.channel.toUpperCase()})`); process.exit(0); }
// never upload without a verified channel id: the upload guard (expectChannel) needs cfg.channelIds[<channel>] from check-tokens
if (flag('upload') && P.channel && !cfg.channelIds?.[P.channel]) { console.log(`PHRASES skipped ${P.id}: channelIds.${P.channel} is empty — run the check-tokens workflow and fill it in config.ci.json (no upload without a verified channel id)`); process.exit(0); }
// the language being taught, for on-screen and spoken labels (P.target.label; default Japanese as in the first series)
const TL = P.target?.label?.[P.lang || 'ko'] || ((P.lang || 'ko') === 'ko' ? '일본어' : 'Japanese');
// daily mode: a comic episode waits until its reviewed art is committed (never ship it as plain cards by accident)
if (flag('next') && P.comic) {
  const artDir = path.join(ROOT, 'phrases', 'art', P.comic.artFrom || P.id);
  const need = P.phrases.length + (P.bonus ? 1 : 0);
  const have = Array.from({ length: need }, (_, i) => fs.existsSync(path.join(artDir, `p${i + 1}.jpg`))).filter(Boolean).length;
  if (have < need) { console.log(`PHRASES waiting for art: ${P.id} (${have}/${need} panels in phrases/art/${P.comic.artFrom || P.id})`); process.exit(0); }
}
const DATE = opt('date');   // with --next: the publish date (KST)
let BUDGET = opt('budget') != null ? Number(opt('budget')) : 99;   // uploads left today (shared YouTube quota)
// a second run for the same date (hand run + late scheduled run, 2026-11-30) must not add more quiz Shorts to that day
if (flag('quiz-next') && DATE) { const made = Object.values(shortsMap).filter((v) => v.date === DATE && v.idx != null && !TRAVEL.has(String(v.form).slice(8)) && String(v.form).startsWith('phrases:') && (!QLANG || isEnId(String(v.form).slice(8)) === (QLANG === 'en'))).length;
  if (made) { BUDGET = Math.min(BUDGET, Number(opt('max') || 2) - made); console.log(`QUIZ ${DATE}: ${made} phrase Short(s) already scheduled for this date`); } }
if ((flag('next') || QUIZ) && BUDGET < 1) { console.log(`PHRASES skipped ${P.id}: no upload budget left today`); process.exit(0); }
if (ONLY != null && (!P.phrases[ONLY] || !mainOf(P.id))) { console.log(`SHORT skipped ${P.id} #${ONLY + 1}: ${mainOf(P.id) ? 'no such phrase' : 'its main video is not up yet'}`); process.exit(0); }
const OUT = path.join(ROOT, 'out', 'phrases', P.id); fs.mkdirSync(OUT, { recursive: true });
const TMP = path.join(OUT, '_tmp'); fs.mkdirSync(TMP, { recursive: true });
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], shell: '/bin/bash' }).toString();
const dur = (f) => Number(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${f}"`).trim());
const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const bold = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fake = flag('fake-tts');
const all = [...P.phrases, ...(P.bonus ? [{ ...P.bonus, bonus: true }] : [])];
const N = P.phrases.length;
let seq = 0; const tmp = (ext) => path.join(TMP, `${String(++seq).padStart(4, '0')}.${ext}`);

// ---------- audio: every clip becomes 24 kHz mono WAV so they join without gaps or clicks ----------
const wav = (src) => { const o = tmp('wav'); sh(`ffmpeg -y -loglevel error -i "${src}" -ar 24000 -ac 1 -c:a pcm_s16le "${o}"`); return o; };
const silence = (sec) => { const o = tmp('wav'); sh(`ffmpeg -y -loglevel error -f lavfi -i anullsrc=r=24000:cl=mono -t ${sec.toFixed(3)} -c:a pcm_s16le "${o}"`); return o; };
let fellBack = false; const koDone = {};
const CACHE = path.join(ROOT, 'out', 'tts-cache'); fs.mkdirSync(CACHE, { recursive: true });
async function cachedTts(text, lang, voices, rate) {   // → wav; the same line in the same voice is made only once, ever
  const h = require('crypto').createHash('sha1').update(`ph|${lang}|${JSON.stringify(voices[lang] || voices)}|${rate || 1}|${text}`).digest('hex').slice(0, 14);
  const f = path.join(CACHE, `ph-${lang}-${h}.mp3`);
  if (!fs.existsSync(f)) { const t = tmp('mp3'); await synthesize(text, lang, t, voices, rate); fs.copyFileSync(t, f); }
  return wav(f);
}
// All Korean lines are made up front with ONE voice: if the main voice fails or runs past its time budget on any
// line, every line is redone with the fallback voice, so a video never mixes two voices.
async function prepareKo(texts) {
  const uniq = [...new Set(texts.filter(Boolean))];
  if (fake) { for (const t of uniq) koDone[t] = silence(Math.max(1.2, t.length / 7)); return; }
  setBudget(cfg.tts?.maxMinutesPerVideo || 15);   // one budget for the whole video
  try { for (const t of uniq) koDone[t] = await cachedTts(t, LANG, VOICES, cfg.tts?.speakingRate); }
  catch (e) {
    if (!FALLBACK[LANG]) throw e;
    console.log(`VOICE_FALLBACK phrases:${P.id} — ${e.message.replace(/\s+/g, ' ').slice(0, 160)}`); fellBack = true;
    for (const t of uniq) koDone[t] = await cachedTts(t, LANG, { [LANG]: { ...FALLBACK[LANG], filler: undefined } }, cfg.tts?.speakingRate);
  } finally { setBudget(0); }
  console.log(`  narration voice (${LANG}): ${fellBack ? 'fallback' : 'main'} (${uniq.length} lines)`);
}
async function ko(text) { if (!koDone[text]) throw new Error(`Korean line not prepared: ${text}`); return koDone[text]; }
const jaCache = {};
async function target(text, slow) {
  const key = text;
  if (!jaCache[key]) {
    if (fake) jaCache[key] = silence(Math.max(0.8, text.length / 5));
    else {
      const L = P.target.lang;
      try { jaCache[key] = await cachedTts(text, L, { [L]: { ...P.target.voice, split: false } }); }
      catch (e) { console.log(`  target voice fallback: ${e.message.slice(0, 120)}`); jaCache[key] = await cachedTts(text, L, { [L]: { ...P.target.fallbackVoice, split: false } }); }
    }
  }
  if (!slow) return jaCache[key];
  const o = tmp('wav'); sh(`ffmpeg -y -loglevel error -i "${jaCache[key]}" -filter:a atempo=0.78 -ar 24000 -ac 1 -c:a pcm_s16le "${o}"`); return o;
}

// ---------- cards (HTML → PNG) ----------
const FONT = "'Noto Sans CJK KR','Noto Sans CJK JP','Pretendard','Noto Sans KR',system-ui,sans-serif";

// the taught language: html lang (line breaking, glyph shapes) and font. "ja" is the phrase field's name in every language.
const TS = { ja: ['ja', "'Noto Sans CJK JP'"], th: ['th', "'Noto Sans Thai','Thonburi'"], zh: ['zh-CN', "'Noto Sans CJK SC','PingFang SC'"], ms: ['ms', "'Noto Sans CJK KR'"] }[P.target?.lang] || [P.target?.lang || 'ja', "'Noto Sans CJK JP'"];
const TLANG = TS[0], TFONT = `${TS[1]},${FONT}`, SIZED = ['th', 'zh', 'ms'].includes(P.target?.lang);   // SIZED: size by drawn width (Thai marks take none, Latin letters about half)
const units = (t) => [...String(t)].reduce((a, c) => a + (/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(c) ? 0 : /[\u0E00-\u0E7F]/.test(c) ? 0.64 : /\s/.test(c) ? 0.3 : c.charCodeAt(0) > 0x2000 ? 1 : /[A-Z]/.test(c) ? 0.7 : 0.57), 0);
const fitSize = (t, width, max, min) => { const one = width / units(t); return Math.round(one >= max ? max : one >= min ? one : Math.max(min * 0.8, Math.min(min * 1.25, 1.8 * one))); };   // one line if it stays readable, else two lines
const descLine = (p) => `${p.ja}${p.roman ? ` (${p.roman})` : ''}  ${p.pron} — ${p.ko}${p.alt ? ` / ${p.alt}` : ''}`;

// quiz Short wording: no "?." / "!." (lead already ends in punctuation), no lead that just repeats the meaning,
// and no sentence-final "." inside the quoted English meaning ("Sightseeing." in Japanese? → "Sightseeing" in Japanese?)
const qMeaning = (p) => String(p.ko).trim().replace(/\.$/, '');
const qLead = (p) => { const l = String(p.short || p.label || '').trim(); const n = (x) => x.replace(/[\s.?!,]/g, '').toLowerCase();
  if (!l || n(String(p.ko)).startsWith(n(l))) return ''; /* no lead the meaning already starts with */ return /[.?!]$/.test(l) ? `${l} ` : `${l}. `; };
// KO card Short hook (review 2026-11-30): no "…가요?는 이렇게 말해요" and no lead the meaning already starts with
// ("예약했어요. 예약했어요. 김이에요…") → "일본 호텔에 짐 맡길 때 이 한마디. 짐 좀 맡아 주실 수 있어요? 일본어로는 이렇게 말해요."
const hookCardKo = (p) => { const k = String(p.ko).trim(), l = String(p.short || p.label || '').trim(), n = (x) => x.replace(/[\s.?!,]/g, '');
  const lead = l && !n(k).startsWith(n(l)) ? `${l}${/[.?!]$/.test(l) ? '' : '.'} ` : '';
  return `${lead}${k}${/[.?!]$/.test(k) ? '' : '.'} ${TL}로는 이렇게 말해요.`; };
// on-screen and description wording per narration language (P.lang: "ko" default, "en" for the Copy My Screen edition)
const LANG = P.lang || 'ko';
// narrator voice for the episode's channel: tts.voicesByChannel[<channel>] over tts.voices (same for the fallback)
const VOICES = { ...(cfg.tts?.voices || {}), ...(cfg.tts?.voicesByChannel?.[P.channel] || {}) };
const FALLBACK = { ...(cfg.tts?.fallback || {}), ...(cfg.tts?.fallbackByChannel?.[P.channel] || {}) };
const UI = {
  ko: { bonus: '보너스', topic: '식당 회화', listen: '들어 보세요', repeat: '따라 말해 보세요', tip: '알아 두면 좋아요', staffFirst: '직원이 먼저:', staffReply: '이런 답이 들려요:',
    fullN: (n) => `▶ 전체 ${n}문장은 설명란 링크`, fullComic: '▶ 전체 만화 회화는 설명란 링크', subscribe: '🔔 구독하면 다음 회화도 받아 보세요',
    ask: (h) => `🤔 ${h}는 뭐라고 말할까요?`, askShort: '🤔 뭐라고 말할까요?', quiz: '⏱ 3초 안에 먼저 말해 보세요', inTarget: `${TL}로?`,
    hookComic: (p) => `${qLead(p)}${p.ko}, ${TL}로 뭐라고 할까요?`, hookCard: (p) => hookCardKo(p), shortEnd: (n) => `전체 ${n}문장은 아래 링크에서 보고, 다음 문장은 구독하고 받아 보세요.`,
    recallSay: '이제 기억 테스트예요. 그림을 보고 먼저 말해 보세요. 정답은 3초 뒤에 나와요.', recallTitle: '기억 테스트: **먼저 말해 보세요**',
    start: '시작', recall: '기억 테스트', recap: '정리', brand: '따라하면 끝', heroDefault: '나',
    phrasesHead: '🗣 오늘의 문장 (한글 발음)', affNote: '※ 아래 링크로 구매하시면 채널에 수수료가 지급될 수 있습니다. 가격은 동일합니다.', esim: '📱 eSIM', tour: '🎟 투어·입장권',
    cta: '🎓 연습 시험 시작(무료)', ctaNote: '※ 이 채널은 Mockday를 만드는 사람들이 운영합니다.',
    chapters: '⏱ 구간', ask4comments: '💬 이런 상황엔 뭐라고 해요? 궁금한 표현을 댓글로 남겨 주시면 답해 드려요.',
    aiNote: '🎙 내레이션과 현지어 발음은 AI 음성입니다. 문장은 일반적인 여행 회화 표현으로 확인했습니다.', fullVideo: (n) => `▶ 전체 ${n}문장 영상`, quizTitle: (p) => `${TL}로 "${p.ko}"는? | ${p.pron}`, category: '19' },
  en: { bonus: 'Bonus', topic: 'Restaurant phrases', listen: 'Listen', repeat: 'Say it with me', tip: 'Good to know', staffFirst: 'Staff says first:', staffReply: 'You may hear:',
    fullN: (n) => `▶ All ${n} phrases: link in description`, fullComic: '▶ Full comic lesson: link in description', subscribe: '🔔 Subscribe for the next lesson',
    ask: (h) => `🤔 What would ${h} say?`, askShort: '🤔 What would you say?', quiz: '⏱ Say it before the answer (3 s)', inTarget: `in ${TL}?`,
    hookComic: (p) => `${qLead(p)}How do you say "${qMeaning(p)}" in ${TL}?`, hookCard: (p) => `${p.short || p.label}. Here is how to say it.`, shortEnd: (n) => `All ${n} phrases are in the full video below. Subscribe for the next one.`,
    recallSay: "Memory test time. Look at each picture and say the line first. The answer comes after three seconds.", recallTitle: 'Memory test: **say it first**',
    start: 'Start', recall: 'Memory test', recap: 'Recap', brand: 'Copy My Screen', heroDefault: 'you',
    phrasesHead: "🗣 Today's phrases (with romaji)", affNote: '※ Affiliate links: the channel may earn a commission at no extra cost to you.', esim: '📱 eSIM', tour: '🎟 Tours & tickets',
    cta: '🎓 Try a free practice test', ctaNote: '※ This channel is run by the people who make Wren.',
    chapters: '⏱ Chapters', ask4comments: '💬 What would you like to say in Japan? Ask in the comments and we will answer.',
    aiNote: `🎙 Narration and ${TL} audio are AI voices. Phrases are standard travel ${TL}.`, fullVideo: (n) => `▶ Full video (${n} phrases)`, quizTitle: (p) => `"${qMeaning(p)}" in ${TL}? | ${p.pron}`, category: '19' },
}[LANG];
// channel's own "run by the makers" line (cfg.channelText[<channel>].ctaNote, e.g. testhub → Mockday); P.ui below can still override it
if (cfg.channelText?.[P.channel]?.ctaNote) UI.ctaNote = cfg.channelText[P.channel].ctaNote;
// per-episode wording (strings only), e.g. Wren explainer cards: listen → "Key point", phrasesHead → "In this video",
// ask4comments / aiNote without the travel wording.
// A wording that is a function by default (fullN, shortEnd, hookCard …) takes a template: {n} = count, {short} / {label} = the phrase's.
for (const [k, v] of Object.entries(P.ui || {})) if (typeof v === 'string') UI[k] = typeof UI[k] === 'function'
  ? (x) => v.replace(/\{n\}/g, typeof x === 'number' ? x : '').replace(/\{short\}/g, x?.short || x?.label || '').replace(/\{label\}/g, x?.label || '') : v;
// brand on cards/thumbnail: cfg.brands[<channel>] (wren, testhub …), else the language default
const BRAND = cfg.brands?.[P.channel] || (LANG === 'ko' ? (cfg.brandsKo || '따라하면 끝 · 도착 후 가이드') : UI.brand);
const CATEGORY = P.categoryId || UI.category;   // YouTube category: 19 Travel (default), 27 Education for the exam channels
const STATE = { listen: ['🔊', UI.listen, '#2f6bff'], repeat: ['🗣', UI.repeat, '#ff2d2d'], tip: ['💡', UI.tip, '#11a36a'] };
// Japanese has no spaces: lines may break only between phrases (改札を | 通れません。), and the text shrinks a little when one phrase is wider than the card
let jaParser; try { jaParser = require('budoux').loadDefaultJapaneseParser(); } catch { console.log('budoux missing — Japanese lines break anywhere'); }
const isJa = (t) => TLANG === 'ja' && !!jaParser && /[\u3040-\u30ff]/.test(t || '');   // the exam channels put English in p.ja: left as it was
const jaPhrases = (t) => jaParser.parse(t);
const jaFit = (t, inner, size) => !isJa(t) ? size : Math.max(44, Math.min(size, Math.floor(inner / Math.max(...jaPhrases(t).map((x) => x.length)))));
function phraseCard(p, i, state, vertical) {
  const [ic, word, col] = STATE[state];
  const n = p.bonus ? UI.bonus : `${i + 1} / ${N}`;
  const W = vertical ? 1080 : 1280, H = vertical ? 1920 : 720, s = vertical ? 1.45 : 1;
  const inner = W / s - 112;
  const jaSize = Math.round((SIZED ? fitSize(p.ja, inner, 92, 60) : jaFit(p.ja, inner, p.ja.length > 12 ? (p.ja.length > 16 ? 58 : 68) : 92)) * s), pronSize = SIZED ? fitSize(p.pron, inner, 64, 48) : 64;
  const longTip = state === 'tip' && (P.compactCards || String(p.tip || '').length > 120);   // explainer cards (wren, P.compactCards): smaller text on the tip card, no brand line under it
  const k = longTip ? 0.84 : 1;
  return `<body style="margin:0;width:${W}px;height:${H}px;background:#0a0f1f;color:#fff;font-family:${FONT};position:relative;overflow:hidden">
  <div style="position:absolute;left:0;right:0;top:0;height:${Math.round(84 * s)}px;background:#111a33;display:flex;align-items:center;justify-content:space-between;padding:0 ${Math.round(40 * s)}px;font-size:${Math.round(30 * s)}px;font-weight:800">
    <span>${P.flag} ${esc(P.country)} ${esc(P.topic || UI.topic)}</span><span style="opacity:.8">${n}</span></div>
  <div style="position:absolute;left:${Math.round(56 * s)}px;right:${Math.round(56 * s)}px;top:${vertical ? 440 : 120}px;${SIZED ? 'word-break:keep-all' : ''}" data-fit="${vertical ? 1540 : 604}">
    <div style="display:inline-block;background:#ffe100;color:#111;font-weight:900;font-size:${Math.round(34 * s)}px;padding:${Math.round(6 * s)}px ${Math.round(20 * s)}px;border-radius:12px">${esc(p.label)}</div>
    <div lang="${TLANG}" style="font-family:${TFONT};font-weight:900;font-size:${Math.round(jaSize * k)}px;line-height:${TLANG === 'th' ? 1.4 : 1.15};margin-top:${Math.round(28 * s * k)}px;letter-spacing:-.01em;text-wrap:balance${TLANG === 'zh-CN' ? ';word-break:normal' : isJa(p.ja) ? ';word-break:keep-all;overflow-wrap:anywhere' : ''}">${isJa(p.ja) ? jaPhrases(p.ja).map(esc).join('<wbr>') : esc(p.ja)}</div>
    ${p.roman ? `<div style="font-weight:600;font-size:${Math.round(36 * s * k)}px;color:#9fc2ff;margin-top:${Math.round(10 * s * k)}px">${esc(p.roman)}</div>` : ''}
    <div style="font-weight:900;font-size:${Math.round(pronSize * s * k)}px;color:#ffe100;margin-top:${Math.round(18 * s * k)}px;line-height:1.15;word-break:keep-all">${esc(p.pron)}</div>
    <div style="font-weight:700;font-size:${Math.round(44 * s * k)}px;margin-top:${Math.round(14 * s * k)}px;opacity:.95;word-break:keep-all;text-wrap:balance">= ${esc(p.ko)}</div>
    ${p.alt ? `<div style="font-weight:700;font-size:${Math.round(28 * s * k)}px;margin-top:${Math.round(12 * s * k)}px;color:#ffc9de">👨 <span lang="${TLANG}" style="font-family:${FONT},${TS[1]}">${esc(p.alt)}</span></div>` : ''}
    ${p.hear && state !== 'repeat' ? `<div style="margin-top:${Math.round(22 * s)}px;font-size:${Math.round(28 * s)}px;background:#1c2748;border-radius:14px;padding:${Math.round(12 * s)}px ${Math.round(18 * s)}px;display:inline-block">👂 ${p.hearReply ? UI.staffReply : UI.staffFirst} <span lang="${TLANG}" style="font-family:${TFONT}">${esc(p.hear)}</span></div>` : ''}
    ${state === 'tip' && p.tip ? `<div style="margin-top:${Math.round(22 * s)}px;font-size:${Math.round((longTip ? 26 : 30) * s)}px;line-height:1.4;background:#0f3b2a;border-left:8px solid #11a36a;border-radius:10px;padding:${Math.round(12 * s)}px ${Math.round(20 * s)}px">${esc(p.tip)}</div>` : ''}
  </div>
  <div style="position:absolute;left:0;right:0;bottom:0;height:${Math.round(96 * s)}px;background:${col};display:flex;align-items:center;justify-content:center;gap:16px;font-size:${Math.round(42 * s)}px;font-weight:900">${ic} ${word}</div>
  ${vertical ? `<div style="position:absolute;left:0;right:0;top:230px;text-align:center;font-size:60px;font-weight:900;padding:0 50px;line-height:1.25;word-break:keep-all;text-wrap:balance">${esc(p.short || p.label)}</div>
  <div style="position:absolute;left:0;right:0;bottom:180px;text-align:center;font-size:40px;font-weight:800;opacity:.85">${UI.fullN(N)}</div>` : state === 'tip' ? '' : `<div style="position:absolute;right:40px;bottom:112px;font-size:24px;font-weight:800;opacity:.6">▶ ${esc(BRAND)}</div>`}
  </body>`;
}
const titleCard = (c) => `<body style="margin:0;width:1280px;height:720px;background:#0a0f1f;color:#fff;font-family:${FONT};display:flex;flex-direction:column;justify-content:center;padding:0 80px;box-sizing:border-box">
  <div style="font-size:120px;line-height:1">${P.flag}</div>
  <div style="font-size:84px;font-weight:900;line-height:1.1;margin-top:20px;letter-spacing:-.03em">${bold(c.title).replace(/<b>/g, '<b style="color:#ffe100">')}</div>
  ${c.sub ? `<div style="display:inline-block;margin-top:30px;font-size:40px;font-weight:800;background:#ff2d2d;padding:10px 26px;border-radius:14px;align-self:flex-start">${esc(c.sub)}</div>` : ''}
  <div style="position:absolute;left:80px;bottom:40px;font-size:28px;font-weight:800;opacity:.75">▶ ${esc(BRAND)}</div></body>`;
const recapCard = () => `<body style="margin:0;width:1280px;height:720px;background:#0a0f1f;color:#fff;font-family:${FONT};padding:40px 70px;box-sizing:border-box">
  <div style="font-size:52px;font-weight:900">${bold(P.outro.title).replace(/<b>/g, '<b style="color:#ffe100">')}</div>
  <div data-fit="620" style="display:grid;grid-template-columns:1fr 1fr;gap:10px 40px;margin-top:26px;word-break:keep-all">${P.phrases.map((p, i) => `<div style="font-size:28px;line-height:1.3"><b style="color:#ffe100">${i + 1}.</b> ${esc(p.pron)} <span style="opacity:.7">· ${esc(p.ko)}</span></div>`).join('')}</div>
  <div style="position:absolute;left:70px;bottom:40px;font-size:30px;font-weight:900;background:#ff2d2d;padding:8px 22px;border-radius:12px">${UI.subscribe}</div></body>`;

// ---------- comic mode: phrases/art/<id>/p<n>.jpg exist for every phrase (made by upload/comic-art.js) ----------
// Learning design: a picture per situation (dual coding), a "what would you say?" beat before the answer
// (pretesting), the bubble sits right on the picture (contiguity), and a recall round at the end (retrieval practice).
const ART = path.join(ROOT, 'phrases', 'art', P.comic?.artFrom || P.id);   // artFrom: reuse another edition's pictures
const artOf = (i) => path.join(ART, `p${i + 1}.jpg`);
const COMIC = !!P.comic && !flag('no-comic') && all.every((_, i) => fs.existsSync(artOf(i)));
const HERO = P.comic?.hero || P.comic?.heroKo || UI.heroDefault;
const img64 = (f) => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
const COMIC_CSS = `<style>
 .bub{position:absolute;background:#fff;color:#111;border:5px solid #111;border-radius:34px;padding:18px 30px;box-shadow:0 8px 0 rgba(0,0,0,.25);max-width:76%}
 .bub:after{content:'';position:absolute;bottom:-34px;width:0;height:0;border:18px solid transparent;border-top:22px solid #111}
 .bub.tl:after{left:70px}.bub.tr:after{right:70px}.bub.tc:after{left:46%}
 .bub.staff{background:#e8f1ff;border-color:#2f6bff;font-size:26px;padding:10px 20px}
 .bub.staff:after{border-top-color:#2f6bff}
 .ja{font-family:'Noto Sans CJK JP',${FONT};font-weight:900;line-height:1.12}
</style>`;
function bubblePos(p, vertical) { const b = p.bubble || 'tl'; const y = vertical ? 30 : 34; return b === 'tr' ? `right:40px;top:${y}px` : b === 'tc' ? `left:20%;top:${y}px` : `left:40px;top:${y}px`; }
function staffPos(p) { return (p.bubble || 'tl') === 'tr' ? 'left:40px;top:40px' : 'right:40px;top:40px'; }
// state: ask (bubble "?") | listen | repeat | tip | quiz (recall round, "?") | answer (recall round)
function comicPanel(p, i, state) {
  const W = 1280, H = 720; const n = p.bonus ? UI.bonus : `${i + 1} / ${N}`;
  const hidden = state === 'ask' || state === 'quiz';
  const jaSize = Math.min(70, Math.floor(860 / p.ja.length));   // one line in the bubble
  const bubble = hidden
    ? `<div class="bub ${p.bubble || 'tl'}" style="${bubblePos(p)};font-size:84px;font-weight:900;padding:6px 46px">?</div>`
    : `<div class="bub ${p.bubble || 'tl'}" style="${bubblePos(p)}"><div class="ja" lang="ja" style="font-size:${jaSize}px">${esc(p.ja)}</div><div style="font-size:40px;font-weight:900;color:#e0457b;margin-top:6px">${esc(p.pron)}</div></div>`;
  const staff = p.hear && state !== 'quiz' && state !== 'answer' ? `<div class="bub staff ${(p.bubble || 'tl') === 'tr' ? 'tl' : 'tr'}" style="${staffPos(p)};max-width:42%">${P.comic?.staffIcon || '👩‍🍳'} <span lang="ja" class="ja" style="font-weight:700">${esc(p.hear)}</span></div>` : '';
  const bar = {
    ask: ['#7a3cff', UI.ask(HERO)],
    listen: ['#2f6bff', `🔊 = ${esc(p.ko)}`],
    repeat: ['#ff2d2d', `🗣 ${UI.repeat} · ${esc(p.ko)}`],
    tip: ['#11a36a', `💡 ${esc(p.tip || '')}`],
    quiz: ['#7a3cff', `${UI.quiz} · ${esc(p.label)}`],
    answer: ['#2f6bff', `✅ ${esc(p.pron)} = ${esc(p.ko)}`],
  }[state];
  const long = state === 'tip' && (p.tip || '').length > 34;
  return `${COMIC_CSS}<body style="margin:0;width:${W}px;height:${H}px;font-family:${FONT};position:relative;overflow:hidden;background:#000">
  <img src="${img64(artOf(i))}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
  ${bubble}${staff}
  <div style="position:absolute;left:24px;bottom:${long ? 150 : 118}px;background:#ffe100;color:#111;font-weight:900;font-size:26px;padding:4px 16px;border-radius:10px">${n} · ${esc(p.label)}</div>
  <div style="position:absolute;left:0;right:0;bottom:0;min-height:100px;background:${bar[0]};color:#fff;display:flex;align-items:center;padding:10px 34px;box-sizing:border-box;font-weight:900;font-size:${long ? 30 : 40}px;line-height:1.3">${bar[1]}</div>
  </body>`;
}
// all panels on one page: the "hook" at the start (bubbles empty) and the recap at the end (filled)
function comicPage(filled, title) {
  const n = all.length, cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols);
  const ch = Math.floor((720 - 96 - 16 - (rows - 1) * 12) / rows), cw = Math.min(Math.floor(ch * 16 / 9), Math.floor((1240 - (cols - 1) * 12) / cols));
  const cells = all.map((p, i) => `<div style="position:relative;width:${cw}px;height:${Math.round(cw * 9 / 16)}px;border:4px solid #fff;border-radius:10px;overflow:hidden;box-sizing:border-box">
    <img src="${img64(artOf(i))}" style="width:100%;height:100%;object-fit:cover">
    <div style="position:absolute;left:6px;top:6px;background:#ffe100;color:#111;font-weight:900;font-size:20px;padding:0 9px;border-radius:7px">${p.bonus ? '+' : i + 1}</div>
    <div style="position:absolute;left:8px;right:8px;bottom:6px;background:rgba(255,255,255,.94);color:#111;border:3px solid #111;border-radius:14px;padding:2px 10px;font-weight:900;font-size:${filled ? 20 : 26}px;text-align:center">${filled ? esc(p.pron) : '?'}</div></div>`).join('');
  return `<body style="margin:0;width:1280px;height:720px;background:#0a0f1f;color:#fff;font-family:${FONT};position:relative">
  <div style="height:96px;display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:900"><span>${bold(title).replace(/<b>/g, '<b style="color:#ffe100">')}</span></div>
  <div style="display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:12px;justify-content:center">${cells}</div></body>`;
}
// vertical Short: the panel on top, a quiz beat, then the answer below it
function comicShort(p, i, state) {
  const hidden = state === 'ask';
  const bar = { ask: ['#7a3cff', UI.askShort], listen: ['#2f6bff', `🔊 ${UI.listen}`], repeat: ['#ff2d2d', `🗣 ${UI.repeat}`] }[state];
  return `${COMIC_CSS}<body style="margin:0;width:1080px;height:1920px;background:#0a0f1f;color:#fff;font-family:${FONT};position:relative;overflow:hidden">
  <div style="position:absolute;left:0;right:0;top:150px;text-align:center;font-size:58px;font-weight:900;padding:0 50px;line-height:1.25">${esc(p.short || p.label)}</div>
  <div style="position:absolute;left:0;top:420px;width:1080px;height:608px"><img src="${img64(artOf(i))}" style="width:100%;height:100%;object-fit:cover">
    ${hidden ? `<div class="bub ${p.bubble || 'tl'}" style="${bubblePos(p, true)};font-size:90px;font-weight:900;padding:4px 48px">?</div>` : ''}
    ${p.hear && state !== 'repeat' ? `<div class="bub staff tr" style="right:30px;top:30px;max-width:52%;font-size:30px">${P.comic?.staffIcon || '👩‍🍳'} <span lang="ja" class="ja" style="font-weight:700">${esc(p.hear)}</span></div>` : ''}</div>
  <div style="position:absolute;left:60px;right:60px;top:1090px;text-align:center">
    ${hidden ? `<div style="font-size:64px;font-weight:900;color:#ffe100">${esc(p.ko)}</div><div style="font-size:46px;font-weight:800;opacity:.85;margin-top:20px">${UI.inTarget}</div>`
      : `<div class="ja" lang="ja" style="font-size:${p.ja.length > 12 ? 70 : 92}px">${esc(p.ja)}</div><div style="font-size:74px;font-weight:900;color:#ffe100;margin-top:18px">${esc(p.pron)}</div><div style="font-size:50px;font-weight:700;margin-top:14px">= ${esc(p.ko)}</div>`}
  </div>
  <div style="position:absolute;left:0;right:0;bottom:300px;height:120px;background:${bar[0]};display:flex;align-items:center;justify-content:center;font-size:54px;font-weight:900">${bar[1]}</div>
  <div style="position:absolute;left:0;right:0;bottom:180px;text-align:center;font-size:40px;font-weight:800;opacity:.85">${UI.fullComic}</div></body>`;
}

(async () => {
  // checks before building
  const problems = [];
  for (const [i, p] of all.entries()) for (const k of ['label', 'ja', 'pron', 'ko', 'when']) if (!p[k]) problems.push(`phrase ${i + 1}: "${k}" is empty`);
  if (!P.checkedOn) problems.push('checkedOn is missing');
  if (problems.length) { console.log('QA FAIL (before build)\n' + problems.map((x) => '  ✖ ' + x).join('\n')); process.exit(1); }

  const CM = P.comic || {};
  const shortHook = (p) => (COMIC ? UI.hookComic(p) : UI.hookCard(p)), shortEnd = UI.shortEnd(COMIC ? all.length : N);   // comic episodes count the bonus scene too (title says 9 scenes)
  const introSay = COMIC && CM.introSay ? CM.introSay : P.intro.say, outroSay = COMIC && CM.outroSay ? CM.outroSay : P.outro.say;
  const recallSay = CM.recallSay || UI.recallSay;
  console.log(`  layout: ${COMIC ? 'comic (' + all.length + ' panels)' : 'cards'}`);
  const MAXQ = Math.min(Number(opt('max') || 2), BUDGET);
  const shortPhrases = ONLY != null ? [[P.phrases[ONLY], ONLY]] : QUIZ ? P.phrases.map((p, i) => [p, i]).filter(([, i]) => !doneIdx(P.id, P).has(i)).sort(([a], [b]) => (COMIC ? 0 : !!b.short - !!a.short)).slice(0, MAXQ) : P.phrases.map((p, i) => [p, i]).filter(([p]) => p.short);
  if (QUIZ) console.log(`QUIZ ${P.id}: phrases ${shortPhrases.map(([, i]) => i + 1).join(',')} (main ${mainOf(P.id)})`);
  await prepareKo([introSay, outroSay, ...(COMIC ? [recallSay] : []), P.intro.say, ...all.flatMap((p) => [p.when, p.tip]), P.outro.say, ...(flag('no-shorts') ? [] : shortPhrases.flatMap(([p]) => [shortHook(p), shortEnd]))].filter((t) => !QUIZ || t === shortEnd || shortPhrases.some(([p]) => shortHook(p) === t)));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const render = async (html, w, h) => { const o = tmp('png'); await page.setViewportSize({ width: w, height: h }); await page.setContent(`<!doctype html><meta charset="utf-8">${html}`); await page.evaluate(async () => { await document.fonts.ready;
    const el = document.querySelector('[data-fit]'); if (!el) return;   // text that would run under the bottom bar is made smaller
    const lim = Number(el.dataset.fit); for (let z = 1; z > 0.6 && el.getBoundingClientRect().bottom > lim; z -= 0.03) { for (const c of el.children) c.style.zoom = z; } }); await page.screenshot({ path: o }); return o; };

  // ---------- main video timeline: [{img, wav}] ----------
  const tl = []; const chapters = []; const at = () => tl.reduce((a, x) => a + dur(x.wav), 0);
  let firstCard = null;
  if (!QUIZ) {
  const push = (img, w) => tl.push({ img, wav: w });
  const intro = await render(COMIC ? comicPage(false, CM.pageTitle || P.intro.title.replace(/\n/g, ' ')) : titleCard(P.intro), 1280, 720);
  chapters.push({ t: 0, label: UI.start }); push(intro, await ko(introSay)); push(intro, silence(0.4));
  for (const [i, p] of all.entries()) {
    const lab = p.bonus ? `${UI.bonus} · ${p.label}` : `${i + 1}. ${p.label}`;
    if (i === 0) chapters[0].label = lab; else chapters.push({ t: at(), label: lab });   // the short intro belongs to the first chapter
    if (COMIC) {
      const Q = await render(comicPanel(p, i, 'ask'), 1280, 720), L = await render(comicPanel(p, i, 'listen'), 1280, 720), R = await render(comicPanel(p, i, 'repeat'), 1280, 720);
      firstCard = firstCard || L;
      push(Q, await ko(p.when)); push(Q, silence(1.6));   // a moment to guess before the answer
      push(L, await target(p.ja)); push(L, silence(0.7)); push(L, await target(p.ja, true));
      push(R, silence(2.6));
      if (p.tip) { const T = await render(comicPanel(p, i, 'tip'), 1280, 720); push(T, await ko(p.tip)); push(T, silence(0.5)); } else push(R, silence(0.4));
      continue;
    }
    const L = await render(phraseCard(p, i, 'listen'), 1280, 720), R = await render(phraseCard(p, i, 'repeat'), 1280, 720);
    firstCard = firstCard || L;
    push(L, await ko(p.when)); push(L, silence(0.35)); push(L, await target(p.ja)); push(L, silence(0.7)); push(L, await target(p.ja, true));
    push(R, silence(2.6));
    if (p.tip) { const T = await render(phraseCard(p, i, 'tip'), 1280, 720); push(T, await ko(p.tip)); push(T, silence(0.5)); } else push(R, silence(0.4));
  }
  if (COMIC) {   // recall round: picture first, 3 seconds to say it, then the answer once
    chapters.push({ t: at(), label: UI.recall });
    const start = await render(comicPage(false, CM.recallTitle || UI.recallTitle), 1280, 720);
    push(start, await ko(recallSay)); push(start, silence(0.5));
    for (const [i, p] of all.entries()) {
      push(await render(comicPanel(p, i, 'quiz'), 1280, 720), silence(3.0));
      const A = await render(comicPanel(p, i, 'answer'), 1280, 720); push(A, await target(p.ja)); push(A, silence(0.9));
    }
  }
  const recap = await render(COMIC ? comicPage(true, P.outro.title) : recapCard(), 1280, 720);
  chapters.push({ t: at(), label: UI.recap }); push(recap, await ko(outroSay)); push(recap, silence(1.5));
  }

  async function build(items, outFile, musicKey) {
    const aList = tmp('txt'), vList = tmp('txt');
    fs.writeFileSync(aList, items.map((x) => `file '${x.wav}'`).join('\n'));
    const ds = items.map((x) => dur(x.wav));
    fs.writeFileSync(vList, items.map((x, i) => `file '${x.img}'\nduration ${ds[i].toFixed(3)}`).join('\n') + `\nfile '${items[items.length - 1].img}'`);
    const voice = tmp('wav'); sh(`ffmpeg -y -loglevel error -f concat -safe 0 -i "${aList}" -c:a pcm_s16le "${voice}"`);
    const total = dur(voice); const raw = tmp('mp4');
    sh(`ffmpeg -y -loglevel error -f concat -safe 0 -i "${vList}" -i "${voice}" -vf "fps=30,format=yuv420p" -c:v libx264 -preset veryfast -tune stillimage -crf 20 -c:a aac -b:a 160k -ar 44100 -ac 2 -t ${total.toFixed(3)} "${raw}"`);
    const bgm = pickBgm(cfg.bgm, musicKey, ROOT);
    if (bgm) sh(`ffmpeg -y -loglevel error -i "${raw}" -stream_loop -1 -i "${bgm}" -filter_complex "[0:a]asplit=2[v1][sc];[1:a]volume=${((cfg.bgmVolume || 0.14) * 0.7).toFixed(3)},afade=t=in:d=2,afade=t=out:st=${Math.max(0, total - 3).toFixed(2)}:d=3[bg];[bg][sc]sidechaincompress=threshold=0.015:ratio=6:attack=30:release=600[bgd];[v1][bgd]amix=inputs=2:duration=first:normalize=0[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -t ${total.toFixed(3)} "${outFile}"`);
    else fs.copyFileSync(raw, outFile);
    return { sum: ds.reduce((a, b) => a + b, 0), voice: total, video: dur(outFile) };
  }

  const main = path.join(OUT, `${P.id}.mp4`);
  let qa = { ok: true }, thumb = null;
  if (!QUIZ) {
  const m = await build(tl, main, P.id);
  // QA: picture and voice line up, every phrase was actually spoken, sensible length
  const qaP = [];
  if (Math.abs(m.sum - m.voice) > 0.15) qaP.push(`audio parts add up to ${m.sum.toFixed(2)} s but the joined voice is ${m.voice.toFixed(2)} s`);
  if (Math.abs(m.video - m.voice) > 0.3) qaP.push(`video ${m.video.toFixed(2)} s vs voice ${m.voice.toFixed(2)} s`);
  for (const p of all) if (dur(jaCache[p.ja]) < 0.4) qaP.push(`"${p.ja}" audio is too short (${dur(jaCache[p.ja]).toFixed(2)} s)`);
  if (m.video < 90) qaP.push(`video is only ${Math.round(m.video)} s`);
  for (let i = 1; i < chapters.length; i++) if (chapters[i].t - chapters[i - 1].t < 10) qaP.push(`chapter "${chapters[i - 1].label}" is shorter than 10 s (YouTube ignores chapters then)`);
  qa = { ok: !qaP.length, problems: qaP, seconds: Math.round(m.video), phrases: all.length, voiceFallback: fellBack };
  fs.writeFileSync(path.join(OUT, `${P.id}.qa.json`), JSON.stringify(qa, null, 1));
  console.log(`QA ${qa.ok ? 'PASS' : 'FAIL'} — ${all.length} phrases, ${Math.round(m.video)} s`); qaP.forEach((x) => console.log('  ✖ ' + x));

  // thumbnail
  try { const { thumbnail } = require('./thumbnail'); thumb = await thumbnail({ flag: P.flag, lang: LANG, year: P.thumbYear || P.checkedOn.slice(0, 4), shot: firstCard, lines: P.thumb, brand: cfg.brands?.[P.channel] || UI.brand }, path.join(OUT, `${P.id}.png`)); } catch (e) { console.log('  thumbnail skipped:', e.message.split('\n')[0]); }
  }

  // Shorts: one phrase each, vertical
  const shorts = [];
  const maxShorts = flag('next') && flag('upload') ? Math.max(0, BUDGET - 1) : 99;   // no point rendering Shorts that cannot be uploaded today
  if (!flag('no-shorts')) for (const [p, i] of shortPhrases) {
    if (shorts.length >= maxShorts) { console.log(`  ⏭ short ${i + 1}: no upload budget today`); continue; }
    const L = await render(COMIC ? comicShort(p, i, 'listen') : phraseCard(p, i, 'listen', true), 1080, 1920), R = await render(COMIC ? comicShort(p, i, 'repeat') : phraseCard(p, i, 'repeat', true), 1080, 1920);
    const items = [];
    if (COMIC) {   // quiz Short: question with the picture → 1.8 s to guess → answer, slow, repeat, answer again
      const Q = await render(comicShort(p, i, 'ask'), 1080, 1920);
      items.push({ img: Q, wav: await ko(shortHook(p)) }, { img: Q, wav: silence(1.8) }, { img: L, wav: await target(p.ja) }, { img: L, wav: silence(0.6) }, { img: L, wav: await target(p.ja, true) },
        { img: R, wav: silence(2.4) }, { img: R, wav: await target(p.ja) }, { img: R, wav: silence(0.6) }, { img: L, wav: await ko(shortEnd) }, { img: L, wav: silence(0.8) });
    }
    else items.push(...[{ img: L, wav: await ko(shortHook(p)) }, { img: L, wav: silence(0.3) }, { img: L, wav: await target(p.ja) }, { img: L, wav: silence(0.6) }, { img: L, wav: await target(p.ja, true) },
      { img: R, wav: silence(2.4) }, { img: R, wav: await target(p.ja) }, { img: R, wav: silence(0.6) }, { img: L, wav: await ko(shortEnd) }, { img: L, wav: silence(0.8) }]);
    const f = path.join(OUT, `${P.id}.short${i + 1}.mp4`); const r = await build(items, f, `${P.id}-s${i}`);
    if (r.video > 59) { console.log(`  ✖ short ${i + 1} is ${Math.round(r.video)} s — skipped`); continue; }
    shorts.push({ file: f, p, i, seconds: Math.round(r.video) }); console.log(`  short ${i + 1}: ${Math.round(r.video)} s`);
  }
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  if (!QUIZ) console.log(`✔ ${main}`);

  // ---------- metadata + upload (PRIVATE; publishing needs the owner's OK) ----------
  const { subLine } = require('./metadata');
  // links: by country (travel series) → by channel (own-product channels: { cta }) → fallback
  const aff = cfg.affiliate?.default?.[P.affCountry || P.country] || cfg.affiliate?.default?.[P.channel] || cfg.affiliate?.fallback || {};
  const description = [
    P.lead, '',
    ...(() => { const fn = require('./funnel')(cfg, produced, P.id, P.channel, LANG); return fn ? [fn.line, ''] : []; })(),
    UI.phrasesHead,
    ...P.phrases.map((p, i) => `${i + 1}. ${descLine(p)}`),
    ...(P.bonus ? [`+ ${descLine(P.bonus)}`] : []), '',
    ...(P.cta || aff.cta ? [`${UI.cta}: ${P.cta || aff.cta}`, ...(P.links || []), UI.ctaNote, ''] : []),   // own product: link (P.cta = per-video ?src tag) + guide links + "run by the makers" note, no commission line
    ...(aff.esim || aff.tour ? [UI.affNote, ...(aff.esim ? [`${UI.esim}: ${aff.esim}`] : []), ...(aff.tour ? [`${UI.tour}: ${aff.tour}`] : []), ''] : []),
    UI.chapters, ...chapters.map((c) => `${mmss(c.t)} ${c.label}`), '',
    UI.ask4comments,
    subLine(cfg, P.channel, LANG),
    cfg.channelText?.[P.channel]?.disclaimer || null,   // e.g. testhub: trademark / "not affiliated" / "practice scores are estimates"
    UI.aiNote, '',
    P.hashtags.map((h) => `#${h}`).join(' '),
  ].filter((x) => x !== null).join('\n').slice(0, 4900);
  fs.writeFileSync(path.join(OUT, `${P.id}.description.txt`), description);
  if (!flag('upload')) return;
  if (!qa.ok) { console.log('not uploading: QA failed'); process.exit(1); }
  const { upload } = require('./upload');
  if (!cfg.channelIds?.[P.channel]) { console.log(`PHRASES not uploading ${P.id}: channelIds.${P.channel} is empty (fill it from check-tokens first)`); process.exit(0); }   // belt and braces: the early gate above already skips
  const guard = { expectChannel: cfg.channelIds[P.channel] };
  // scheduled (daily production) or private (one-off, owner reviews first)
  const sched = (flag('next') || QUIZ || flag('sched')) && DATE;
  let pubAt = null;
  if (sched) {
    // publish window / timezone: channel key first (testhub 19–21 Singapore, wren 19–21 Sydney), then language, then default
    const { localToIso } = require('./metadata'); const win = cfg.publishWindow?.[P.channel] || cfg.publishWindow?.[LANG] || cfg.publishWindow?.default || { from: 6, to: 10 };
    const seed = [...`${DATE}|phrases|${P.id}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7); const mod = win.from * 60 + (seed % ((win.to - win.from) * 60));
    pubAt = Date.parse(localToIso(DATE, Math.floor(mod / 60), cfg.timezone?.[P.channel] || cfg.timezone?.[LANG] || 'Asia/Seoul', mod % 60)); if (opt('at')) pubAt = Date.parse(opt('at')); pubAt = Math.max(pubAt, Date.now() + 30 * 60000);
  }
  const opts = (k) => ({ review: !sched, ...guard, ...(flag('new-copy') ? { allowDuplicate: true } : {}) });   // --new-copy: upload even if a video with this title exists (e.g. a redrawn edition)
  const when = (k) => (sched ? { publishAt: new Date(pubAt + (ONLY != null ? 0 : k) * 90 * 60000).toISOString() } : {});
  const up = QUIZ ? { url: mainOf(P.id) } : await upload(P.channel, { title: (COMIC && CM.title ? CM.title : P.title).slice(0, 100), description, tags: P.tags, categoryId: CATEGORY, defaultLanguage: LANG, ...when(0) }, main, thumb, opts(0));
  if (!QUIZ) BUDGET--; if (!QUIZ) console.log(`✔ main (${sched ? 'scheduled ' + new Date(pubAt).toISOString() : 'private'}) ${up.url}`);
  const res = { main: up.url, shorts: [] };
  if (!QUIZ && sched && /youtu\.be\//.test(up.url)) { produced[`phrases:${P.id}`] = { date: DATE, url: up.url }; fs.writeFileSync(PRODUCED, JSON.stringify(produced, null, 1)); }
  for (const [k, s] of shorts.entries()) {
    if (BUDGET < 1) { console.log(`  ⏭ short ${s.p.label}: no upload budget left today`); continue; }
    const t = `${(QUIZ && COMIC) || !s.p.short ? UI.quizTitle(s.p) : `${s.p.short} | ${s.p.pron}`} #Shorts`.slice(0, 100);
    const fn = require('./funnel')(cfg, produced, P.id, P.channel, LANG);   // Short → the long tutorial that earns (config.shortFunnel)
    const d = [fn ? fn.line : null, `${UI.fullVideo(N)}: ${up.url}`, '', descLine(s.p), '', subLine(cfg, P.channel, LANG), '', P.hashtags.map((h) => `#${h}`).join(' ')].filter(Boolean).join('\n');
    const u = await upload(P.channel, { title: t, description: d, tags: P.tags, categoryId: CATEGORY, defaultLanguage: LANG, ...when(k + 1) }, s.file, null, opts(k + 1));
    BUDGET--; console.log(`✔ short (${sched ? 'scheduled' : 'private'}) ${u.url}  ${t}`); res.shorts.push(u.url);
    if (sched && /youtu\.be\//.test(u.url)) {   // remember Short → main so the Mac helper can set the related-video link
      const SH = path.join(ROOT, 'plan', 'shorts.json'); const map = fs.existsSync(SH) ? JSON.parse(fs.readFileSync(SH, 'utf8')) : {};
      map[u.url.split('youtu.be/')[1]] = { main: fn ? fn.id : up.url.split('youtu.be/')[1], ...(fn ? { phraseMain: up.url.split('youtu.be/')[1], funnel: fn.form } : {}), channel: P.channel, lang: LANG, form: `phrases:${P.id}`, idx: s.i, date: DATE }; fs.writeFileSync(SH, JSON.stringify(map, null, 1));
    }
  }
  fs.writeFileSync(path.join(OUT, `${P.id}.upload.json`), JSON.stringify(res, null, 1));
})().catch((e) => { console.error(e.stderr?.toString?.() || e); process.exit(1); });
