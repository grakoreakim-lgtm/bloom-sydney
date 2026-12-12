#!/usr/bin/env node
// One command = one day of the calendar: record → narrate → mux → thumbnail → metadata → scheduled upload.
//
//   node upload/run-day.js                      # today's rows (calendar date = today)
//   node upload/run-day.js --date 2027-01-12    # a specific day
//   node upload/run-day.js --date 2027-01-12 --dry        # build everything, upload nothing
//   node upload/run-day.js --date 2027-01-12 --dry --fake-tts   # also skip the TTS API (silent clips) — pipeline test
//   node upload/run-day.js --row 3              # only slot 3 of that day
//   node upload/run-day.js --date 2027-01-12 --plan   # just print what that day would produce
//   node upload/run-day.js --config upload/config.ci.json --target live   # CI: committed config, real sites
//
// Rows whose 서식 has no definition in forms/ are listed and skipped (add forms/<id>.js first).

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { Recorder } = require('../lib/recorder');
const { narrate, setBudget, checkLog } = require('./narration');
const { addAvatar } = require('./avatar');
let voiceFellBack = false;   // once the main voice fails tonight, the rest of the night uses the fallback voice
const { mux, pickBgm } = require('./mux');
const { thumbnail } = require('./thumbnail');
const { buildMetadata } = require('./metadata');
const { upload } = require('./upload');
const { makeShort } = require('./shorts');
const { qa } = require('./qa');

const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const flag = (k) => argv.includes(`--${k}`);
const cfgPath = opt('config') || (fs.existsSync(path.join(__dirname, 'config.json')) ? path.join(__dirname, 'config.json') : path.join(__dirname, 'config.example.json'));
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
if (opt('target')) cfg.target = opt('target');
const date = opt('date') || new Date().toISOString().slice(0, 10);
const onlyRow = opt('row') ? Number(opt('row')) : null;
const dry = flag('dry'), fakeTts = flag('fake-tts'), review = flag('review'), publishNow = flag('now'), noShorts = flag('no-shorts');
const minSlots = Number(opt('slots') || 0);   // --slots 4: top the day up to 4 videos from the backlog   // --review: upload private, no auto-publish

// calendar CSV → rows for the day
function readCsv(file) {
  const [head, ...lines] = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
  const cols = parse(head);
  return lines.map((l) => Object.fromEntries(parse(l).map((v, i) => [cols[i], v])));
}
function parse(line) {  // minimal CSV parser (quotes + commas)
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}

// 서식/주제 → forms/<id>.js   (extend as you add form definitions)
const FORM_MAP = cfg.formMap || { 'MDAC 디지털 입국카드': 'mdac' };
// channel guard options for upload(): expected channel id per token, and "must not be another token's channel"
function guardFor(chKey) {
  const ids = cfg.channelIds || {};
  return { expectChannel: ids[chKey] || null, forbidChannel: ids[chKey] ? null : Object.entries(ids).filter(([k]) => k !== chKey).map(([, v]) => v) };
}

// produced.json: which form+language videos are already on YouTube (committed back by the workflow).
// Calendar rows whose form has no definition yet are filled with the next not-yet-produced video instead,
// so every slot of the day is used; a row whose video was already produced (pulled forward) is skipped.
const PRODUCED = path.join(ROOT, 'plan', 'produced.json');
const produced = fs.existsSync(PRODUCED) ? JSON.parse(fs.readFileSync(PRODUCED, 'utf8')) : {};
// liveFrom { form: 'YYYY-MM-DD' }: a live form counts as live (for liveOnly) only from that calendar date — to order first runs
const isLive = (f) => (cfg.liveForms || []).includes(f) && !(cfg.liveFrom?.[f] > date);
const comboOf = (r) => `${FORM_MAP[r['서식/주제']]}:${r['언어'].toLowerCase()}`;

function planDay(all, date) {
  const day = all.filter((r) => r['날짜'] === date);
  const taken = new Set(Object.keys(produced));
  const backlog = [];   // defined form+language combos not produced yet, in calendar order
  for (const r of all) {
    if (!FORM_MAP[r['서식/주제']] || !r['유형'].startsWith('본편')) continue;
    const c = comboOf(r); if (taken.has(c) || backlog.some((b) => b.c === c)) continue;
    const form = require(path.join(ROOT, 'forms', `${FORM_MAP[r['서식/주제']]}.js`));
    if (form.strings[r['언어'].toLowerCase()]) backlog.push({ c, row: r });
  }
  // topics that are not in the calendar (e.g. the "after you arrive" series) go to the front of the backlog
  const extras = [];
  for (const x of cfg.extraTopics || []) {
    if (x.channel) continue;   // own channel → own schedule (planChannels)
    if (x.kind && x.kind !== 'form') continue;   // e.g. kind "phrases" (card episodes) are made by phrases.js, not here
    if (!fs.existsSync(path.join(ROOT, 'forms', `${x.form}.js`))) continue;
    FORM_MAP[x.topic] = x.form;
    const form = require(path.join(ROOT, 'forms', `${x.form}.js`));
    for (const lang of x.langs || ['ko', 'en']) {
      const c = `${x.form}:${lang}`;
      if (taken.has(c) || !form.strings[lang]) continue;
      extras.push({ c, row: { '유형': '본편(5-8분)', '등급': 'S', '국가': x.country, '서식/주제': x.topic, '언어': lang.toUpperCase(), '제목(초안)': (form.videoTitle?.[lang] || form.title?.[lang] || x.topic).replace('{year}', date.slice(0, 4)), '공식 URL(설명란 1줄)': '', '비용': lang === 'ko' ? (form.fee || '-') : '-', '제출 시점·유효': lang === 'ko' ? (form.when || '-') : '-' } });
    }
  }
  backlog.unshift(...extras);
  const out = [];
  for (const r of day) {
    if (FORM_MAP[r['서식/주제']] && r['유형'].startsWith('본편')) {
      const c = comboOf(r);
      if (taken.has(c)) { console.log(`  ⏭ [${r['슬롯']}] ${c} already produced`); continue; }
      taken.add(c); out.push(r); continue;
    }
    if (!cfg.fillEmptySlots) { out.push(r); continue; }
    const next = backlog.find((b) => !taken.has(b.c));
    if (!next) { out.push(r); continue; }
    taken.add(next.c);
    console.log(`  ↪ [${r['슬롯']}] ${r['서식/주제']} (${r['언어']}) not defined yet → ${next.c}`);
    out.push({ ...next.row, '날짜': r['날짜'], '슬롯': r['슬롯'], '_filled': true });
  }
  // top up to --slots with the next not-yet-produced videos
  for (const b of backlog) {
    if (out.length >= minSlots) break;
    if (taken.has(b.c)) continue;
    taken.add(b.c);
    console.log(`  ＋ extra slot → ${b.c}`);
    out.push({ ...b.row, '날짜': date, '슬롯': String(out.length + 1), '_filled': true });
  }
  // tutorialRules: make sure each language still gets its daily main (perLang) when the day's own rows are filtered out
  const TRq = cfg.tutorialRules;
  if (TRq?.perLang) {
    const ok = (l, f) => !(TRq.skipLangs || []).includes(l) && !(l === 'en' && TRq.enForms && !TRq.enForms.includes(f)) && !(TRq.liveOnly && f && !isLive(f));
    for (const [l, quota] of Object.entries(TRq.perLang)) {
      let have = out.filter((r) => r['언어'].toLowerCase() === l && ok(l, FORM_MAP[r['서식/주제']]) && FORM_MAP[r['서식/주제']]).length;
      for (const b of backlog) {
        if (have >= quota) break;
        const [bf, bl] = b.c.split(':'); if (bl !== l || taken.has(b.c) || !ok(bl, bf)) continue;
        taken.add(b.c); have++; console.log(`  ＋ ${l} main for today → ${b.c}`);
        out.unshift({ ...b.row, '날짜': date, '슬롯': String(out.length + 1), '_filled': true });   // in front: the day is cut to maxVideosPerDay
      }
    }
  }
  return out;
}

// channel of a video: a form can belong to its own channel (e.g. 'gov'), otherwise the language's channel
const chOf = (form, lang) => form.channel || cfg.channels?.[lang] || lang;

// extra channels (cfg.channelSchedule): their own topics on their own weekdays, on top of the main plan
function planChannels(date, startSlot) {
  const out = []; const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
  for (const [ch, sch] of Object.entries(cfg.channelSchedule || {})) {
    if (!(sch.days || [1, 3, 5]).includes(wd)) continue;
    if (!dry && !fs.existsSync(path.join(__dirname, 'secrets', `token-${ch}.json`))) { console.log(`  ⏭ channel ${ch}: no token yet (add secret YT_REFRESH_TOKEN_${ch.toUpperCase()})`); continue; }
    let n = 0;
    for (const x of (cfg.extraTopics || []).filter((t) => t.channel === ch)) {
      if (n >= (sch.perDay || 1)) break;
      if (x.kind && x.kind !== 'form') continue;   // phrases-type topics (kind "phrases") are made by phrases.js --channel <ch>
      if (!fs.existsSync(path.join(ROOT, 'forms', `${x.form}.js`))) continue;   // planned topic, definition not written yet → skipped
      // "after": wait until that phrase episode (or form:lang) is produced — keeps the channel's own-product spacing (§11: at most 1 in 5)
      if (x.after && !produced[`phrases:${x.after}`] && !produced[x.after]) continue;
      const form = require(path.join(ROOT, 'forms', `${x.form}.js`));
      for (const lang of x.langs || ['en']) {
        if (n >= (sch.perDay || 1)) break;
        if (produced[`${x.form}:${lang}`] || !form.strings[lang]) continue;
        FORM_MAP[x.topic] = x.form;
        out.push({ '날짜': date, '슬롯': String(startSlot + out.length + 1), '유형': '본편(5-8분)', '등급': 'S', '국가': x.country, '서식/주제': x.topic, '언어': lang.toUpperCase(), '제목(초안)': (form.videoTitle?.[lang] || x.topic).replace('{year}', date.slice(0, 4)), '공식 URL(설명란 1줄)': '', '비용': '-', '제출 시점·유효': '-', '_filled': true });
        n++; console.log(`  ＋ channel ${ch} → ${x.form}:${lang}`);
      }
    }
  }
  return out;
}

(async () => {
  const all = readCsv(path.join(ROOT, 'plan', cfg.calendar || 'upload-calendar-2027.csv'));
  // --forms sgac,mdac : produce just these forms' pending videos (e.g. a re-recording), ignoring the calendar
  // an entry may name one language: --forms vjw:ko,sgac:ko (2026-12-11, natural-voice remakes of the Korean videos only)
  const formSpecs = opt('forms') ? opt('forms').split(',') : null;
  const onlyForms = formSpecs ? [...new Set(formSpecs.map((s) => s.split(':')[0]))] : null;
  if (onlyForms) {
    const pend = [];
    for (const f of onlyForms) for (const l of ['ko', 'en']) {
      if (!formSpecs.some((s) => s === f || s === `${f}:${l}`)) continue;
      if (produced[`${f}:${l}`] && !flag('redo')) continue;   // --redo: rebuild topics already on YouTube (e.g. to fix them)
      let r = all.find((x) => FORM_MAP[x['서식/주제']] === f && x['언어'].toLowerCase() === l && x['유형'].startsWith('본편'));
      // forms that only exist as config.extraTopics (esim, grab, own-channel topics like wren-tour …) have no calendar row → make one the same way planDay does
      const x = !r && (cfg.extraTopics || []).find((t) => t.form === f && (!t.kind || t.kind === 'form') && (t.langs || (t.channel ? ['en'] : ['ko', 'en'])).includes(l));
      if (x) {
        FORM_MAP[x.topic] = x.form; const fm = require(path.join(ROOT, 'forms', `${f}.js`));
        if (fm.strings?.[l]) r = { '유형': '본편(5-8분)', '등급': 'S', '국가': x.country, '서식/주제': x.topic, '언어': l.toUpperCase(), '제목(초안)': (fm.videoTitle?.[l] || fm.title?.[l] || x.topic).replace('{year}', date.slice(0, 4)), '공식 URL(설명란 1줄)': '', '비용': l === 'ko' ? (fm.fee || '-') : '-', '제출 시점·유효': l === 'ko' ? (fm.when || '-') : '-' };
      }
      if (r) pend.push({ ...r, '날짜': date, '슬롯': String(pend.length + 1), '_filled': true });
      else console.log(`  ⚠ --forms ${f}:${l}: no calendar row or extraTopics entry`);
    }
    all.splice(0, all.length); pend.forEach((r) => all.push(r));
  }
  const cap = Math.max(minSlots, cfg.maxVideosPerDay || 99);
  // the cap is applied AFTER tutorialRules: otherwise filled slots that the rules drop (practice-page forms under liveOnly,
  // EN forms outside enForms) took the first `cap` places and a buildable live form further down was cut (2026-12-07 plan: vn-evisa:ko lost)
  let rows = onlyForms ? all : planDay(all, date);
  // owner's volume rules (tutorialRules): skip some languages, at most N mains per language, EN only for listed forms
  const TR = cfg.tutorialRules;
  if (TR && !onlyForms) {
    const per = {}; const before = rows.length;
    rows = rows.filter((r) => {
      const l = r['언어'].toLowerCase(), f = FORM_MAP[r['서식/주제']];
      if (!f) return false;   // no definition yet → nothing to build, and it must not use up the language's daily slot
      if ((TR.skipLangs || []).includes(l)) return false;
      if (l === 'en' && TR.enForms && !TR.enForms.includes(f)) return false;
      if (TR.liveOnly && !isLive(f)) return false;   // owner 2026-12-04: tutorials only from real-site recordings; practice-page forms wait for a live recording
      per[l] = (per[l] || 0) + 1; return TR.perLang?.[l] == null || per[l] <= TR.perLang[l];   // 0 = no mains for that language (EN tutorials paused until 2027-01-27)
    });
    if (rows.length < before) console.log(`  tutorialRules: ${before - rows.length} row(s) left out`);
  }
  rows = rows.slice(0, cap);
  if (!onlyForms) rows = rows.concat(planChannels(date, rows.length));
  // pauseTutorials: no new tutorials from the calendar (e.g. while existing videos are being re-made); --forms still works
  if (cfg.pauseTutorials && !onlyForms) { console.log(`⏸ tutorials paused (config.pauseTutorials) — ${rows.length} planned row(s) skipped`); rows = []; }
  rows = rows.filter((r) => !onlyRow || Number(r['슬롯']) === onlyRow);
  if (flag('plan')) { rows.forEach((r) => console.log(`  ${r['슬롯']}. ${r['서식/주제']} · ${r['언어']}${r._filled ? '  (filled)' : ''}`)); return; }   // --plan: show the day, do nothing
  if (!rows.length) { console.log(`no calendar rows for ${date}`); return; }
  console.log(`▶ ${date}: ${rows.length} slot(s)${dry ? '  [DRY RUN]' : ''}`);
  const dayDir = path.join(ROOT, 'out', 'days', date); fs.mkdirSync(dayDir, { recursive: true });
  const log = [];
  const shortsQueue = [];   // made after all main videos, within the daily upload budget
  // YouTube API default quota ≈ 6 uploads/day per project; the slots reserved for wren/testhub (uploadsReserved, OWNER-RULES §11) are never spent here
  const budget = Math.max(0, (cfg.uploadsPerDay || 6) - Object.values(cfg.uploadsReserved || {}).reduce((a, b) => a + b, 0));
  let uploads = 0;

  for (const row of rows) {
    const lang = row['언어'].toLowerCase(); const kind = row['유형']; const formId = FORM_MAP[row['서식/주제']];
    const tag = `[${row['슬롯']}] ${row['유형']} · ${row['국가']} · ${row['서식/주제']} · ${row['언어']}`;
    if (!formId) { console.log(`  ⏭ ${tag} — forms/ 에 정의 없음 (FORM_MAP 에 추가 필요)`); log.push({ row, status: 'skipped: no form' }); continue; }
    if (!kind.startsWith('본편')) { console.log(`  ⏭ ${tag} — ${kind} 은 아직 자동화 대상 아님(본편만)`); log.push({ row, status: 'skipped: kind' }); continue; }
    const form = require(path.join(ROOT, 'forms', `${formId}.js`));
    if (!form.strings[lang]) { console.log(`  ⏭ ${tag} — forms/${formId}.js 에 ${lang} 텍스트 없음`); log.push({ row, status: 'skipped: lang' }); continue; }
    console.log(`  ● ${tag}`);
    const base = path.join(dayDir, `${row['슬롯']}-${formId}-${lang}`);
    try {
      // 1) narration first, so the recorder can hold each cue for the clip length
      const target = (cfg.liveForms || []).includes(formId) ? 'live' : (cfg.target || 'mock');   // real site where mapped
      let clips;
      // voices for the channel this video goes to: tts.voicesByChannel[<ch>] (e.g. wren → Australian English) over tts.voices
      const ch = chOf(form, lang);
      const voices = { ...(cfg.tts?.voices || {}), ...(cfg.tts?.voicesByChannel?.[ch] || {}) };
      const fallback = { ...(cfg.tts?.fallback || {}), ...(cfg.tts?.fallbackByChannel?.[ch] || {}) };
      // owner 2026-12-11: the most-watched Korean tutorials are remade (--redo) in the natural voice (tts.natural, ElevenLabs Yoori),
      // within the monthly ElevenLabs quota. No fallback there: a remake in the old voice would be pointless.
      const nat = cfg.tts?.natural;
      const natural = !!(flag('redo') && nat?.voices?.[lang] && (nat.forms || []).includes(formId));
      // owner 2026-12-12 (§40): --voice-set gemini picks tts.sets.gemini (Gemini 3.1 Flash TTS, tempo 1.1, transcription check);
      // tts.setByChannel gives the daily NEW videos of a channel that set (the 따라하기 channels), with the usual fallback
      const setName = opt('voice-set') || cfg.tts?.setByChannel?.[ch];
      const set = setName && cfg.tts?.sets?.[setName]?.[lang];
      const pickedSet = !!(set && opt('voice-set'));   // chosen by hand for a sample: never quietly another voice
      if (set) { voices[lang] = set; console.log(`    voice set ${setName} (${set.provider} ${set.name})`); }
      else if (natural) { voices[lang] = nat.voices[lang]; console.log(`    natural voice (${nat.voices[lang].provider} ${nat.voices[lang].voiceId})`); }
      setBudget(cfg.tts?.maxMinutesPerVideo || 0);
      try { if (voiceFellBack) throw new Error('main voice already failed earlier tonight'); clips = await narrate(form, lang, path.join(ROOT, 'out', 'tts-cache'), { dryRun: fakeTts, voices, speakingRate: cfg.tts?.speakingRate, target }); }
      catch (e) {   // e.g. no GEMINI_API_KEY yet → fall back to the Google voice so the day still ships
        if (!fallback[lang] || natural || pickedSet) throw e;   // a sample in a chosen voice must not quietly use another one
        console.warn(`    voice fallback (${e.message.slice(0, 120)})`);
        console.log(`VOICE_FALLBACK ${formId}:${lang} — ${e.message.replace(/\s+/g, ' ').slice(0, 160)}`);   // picked up by the workflow → notification
        setBudget(0); voiceFellBack = true;
        clips = await narrate(form, lang, path.join(ROOT, 'out', 'tts-cache'), { dryRun: fakeTts, voices: fallback, speakingRate: cfg.tts?.speakingRate, target });
      }
      const narration = Object.fromEntries(Object.entries(clips).map(([k, v]) => [k, v.durationMs]));
      // 2) record
      const rec = new Recorder(form, { target, lang, outDir: path.join(dayDir, `rec-${row['슬롯']}`), narration });
      const r = await rec.run();
      // 3) mux
      const final = mux(r.mp4, r.timeline.cues, clips, `${base}.mp4`, { bgm: pickBgm(cfg.bgm, `${formId}-${lang}`, ROOT), bgmVolume: cfg.bgmVolume || 0.14 });
      // 3a) guide character in the corner (owner 2026-12-12, §40): config avatar.enabled, or --avatar for a sample
      // (config avatar.channels limits it to those channels; a failing overlay keeps the video without the character)
      if (flag('avatar') || (cfg.avatar?.enabled && (!cfg.avatar.channels || cfg.avatar.channels.includes(ch)))) {
        try { addAvatar(final, r.timeline.cues, clips, { character: cfg.avatar?.character || 'guide', root: ROOT }); }
        catch (e) { if (flag('avatar')) throw e; console.warn(`    ⚠ guide character skipped: ${String(e.message).slice(0, 200)}`); }
      }
      const vc = checkLog.splice(0); if (vc.length) { const bad = vc.filter((x) => x.score != null && x.score < 0.85); console.log(`    voice check: ${vc.length - bad.length}/${vc.length} lines passed${bad.length ? ' — ' + bad.map((x) => `"${x.text.slice(0, 30)}" ${x.score.toFixed(2)}`).join('; ') : ''}`); }
      // 3b) QA (검수): narration ↔ screen sync and on-screen values. A failing video is uploaded PRIVATE for review.
      const check = qa(r.timeline, clips, final);
      fs.writeFileSync(`${base}.qa.json`, JSON.stringify(check, null, 1));
      console.log(`    QA ${check.summary}`);
      check.problems.slice(0, 12).forEach((p) => console.log(`      ✖ ${p}`));
      // 4) thumbnail (uses the first field screenshot as the backdrop)
      const shot = r.shots.find((s) => /step1-/.test(s)) || r.shots[1];
      const flagEmoji = (row['국가'].match(/^\S+/) || [''])[0];
      // thumbnail text in the video's language (calendar columns are Korean)
      const thumbCountry = form.country?.[lang] || (lang === 'ko' ? row['국가'].replace(/^\S+\s/, '') : form.country?.en || '');
      const thumbForm = form.title?.[lang] || (lang === 'ko' ? row['서식/주제'] : form.title?.en || row['서식/주제']);
      const thumb = await thumbnail({ flag: flagEmoji, country: thumbCountry, form: thumbForm, lang, year: String(cfg.titleYear || date.slice(0, 4)), shot, brand: cfg.brands?.[chOf(form, lang)], lines: cfg.thumbText?.[`${formId}:${lang}`] }, `${base}.png`);
      // 5) metadata
      const affSet = cfg.affiliate?.[lang] || cfg.affiliate?.default || {};
      const aff = affSet[cfg.affiliateByForm?.[formId]] || affSet[row['국가'].replace(/^\S+\s/, '')] || cfg.affiliate?.fallback || {};
      const meta = buildMetadata(row, form, r.timeline, aff, cfg);
      fs.writeFileSync(`${base}.meta.json`, JSON.stringify(meta, null, 1));
      // 6) upload (private + publishAt)
      // never upload without a verified channel id: guardFor() only forbids *other* listed channels, so a token for a
      // channel whose channelIds entry is empty (wren/testhub before check-tokens) is refused here outright
      if (!dry && !cfg.channelIds?.[ch]) {
        console.log(`    ⏭ skipped ${formId}:${lang} upload: channelIds.${ch} is empty — run check-tokens and fill it (no upload without a verified channel id)`);
        log.push({ row, status: 'skipped: no channel id', qa: check, video: final }); continue;
      }
      const hold = review || !check.ok;   // never auto-publish a video that failed QA
      const up = await upload(chOf(form, lang), meta, final, thumb, { dryRun: dry, review: hold, allowDuplicate: flag('redo'), publishNow: publishNow && !hold, ...guardFor(chOf(form, lang)) });
      if (!up.duplicate && !dry) uploads++;
      console.log(`    ✔ ${up.url}  ${!check.ok ? 'PRIVATE — QA failed, needs a fix' : review ? 'PRIVATE (review — publish in YouTube Studio)' : publishNow ? 'PUBLIC now' : 'publishAt=' + meta.publishAt}`);
      log.push({ row, status: check.ok ? 'ok' : 'qa-failed', qa: check, video: final, url: up.url, publishAt: meta.publishAt });
      if (!dry && !hold && /youtu\.be/.test(up.url)) { produced[`${formId}:${lang}`] = { date, url: up.url }; fs.writeFileSync(PRODUCED, JSON.stringify(produced, null, 1) + '\n'); }
      if (cfg.shorts?.enabled && !noShorts && check.ok) shortsQueue.push({ row, lang, form, formId, base, final, cues: r.timeline.cues, mainUrl: up.url, meta });
    } catch (e) {
      console.error(`    ✖ ${e.message}`); log.push({ row, status: 'error: ' + e.message });
    }
  }
  // Shorts: the "common mistakes" moments of each main video, vertical, linking back to it
  for (const j of shortsQueue) {
    if (!dry && uploads >= budget) { console.log(`  ⏭ Shorts for ${j.formId}-${j.lang}: daily upload budget (${budget}) used`); continue; }
    try {
      const short = makeShort(j.final, j.cues, { lang: j.lang, short: j.form.shortTitle?.[j.lang] || j.form.country?.[j.lang], country: j.form.country?.[j.lang] || '', form: j.form.shortTitle?.[j.lang] || j.form.title?.[j.lang] || j.formId }, `${j.base}.short.mp4`);
      if (!short) { console.log(`  ⏭ Shorts for ${j.formId}-${j.lang}: no mistake moments`); continue; }
      const full = j.lang === 'ko' ? '▶ 전체 따라하기 영상' : '▶ Full step-by-step video';
      const meta = {
        title: short.title,
        description: [`${full}: ${j.mainUrl}`, '', j.meta.description.split('\n')[0], '', j.meta.description.split('\n').filter((l) => l.startsWith('#')).pop() || ''].join('\n'),
        tags: j.meta.tags, categoryId: j.meta.categoryId, defaultLanguage: j.lang,
        publishAt: new Date(Date.parse(j.meta.publishAt) + 90 * 60 * 1000).toISOString(),   // 1.5 h after the main video
      };
      const up = await upload(chOf(j.form, j.lang), meta, short.file, null, { dryRun: dry, review, publishNow, ...guardFor(chOf(j.form, j.lang)) });
      if (!up.duplicate && !dry) uploads++;
      console.log(`  ✔ Shorts ${short.seconds}s ${up.url}`);
      // remember Short → main video, so the PC helper (upload/link-shorts-pc.js) can set the "Related video" link
      if (!dry && /youtu\.be\//.test(up.url) && !up.duplicate) {
        const SH = path.join(ROOT, 'plan', 'shorts.json');
        const map = fs.existsSync(SH) ? JSON.parse(fs.readFileSync(SH, 'utf8')) : {};
        map[up.url.split('youtu.be/')[1]] = { main: j.mainUrl.split('youtu.be/')[1], channel: chOf(j.form, j.lang), lang: j.lang, form: j.formId, date };
        fs.writeFileSync(SH, JSON.stringify(map, null, 1) + '\n');
      }
      log.push({ row: j.row, status: 'ok', kind: 'short', video: short.file, url: up.url, publishAt: meta.publishAt });
    } catch (e) { console.error(`  ✖ Shorts ${j.formId}-${j.lang}: ${e.message}`); log.push({ row: j.row, status: 'error (short): ' + e.message }); }
  }
  fs.writeFileSync(path.join(dayDir, 'log.json'), JSON.stringify(log, null, 1));
  const okMain = log.filter((l) => l.status === 'ok' && l.kind !== 'short').length, okShort = log.filter((l) => l.kind === 'short' && l.status === 'ok').length;
  console.log(`done — ${okMain}/${rows.length} videos + ${okShort} Shorts, log: ${path.join(dayDir, 'log.json')}`);
})().catch((e) => { console.error(e); process.exit(1); });
