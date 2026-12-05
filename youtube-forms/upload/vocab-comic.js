#!/usr/bin/env node
// Vocabulary comic episode (MASTER_PROMPT_v2 §5, HANDOFF final): one unit folder → one 16:9 video.
//   node upload/vocab-comic.js vocab/units/JR/U01 [--channel ko] [--upload] [--public] [--config upload/config.ci.json]
// Input (made elsewhere, never here): <unit>/<CODE>_U<nn>.json, panels/<image>.png|jpg (+ _OPEN/_END/_THUMB), audio/*.mp3.
// This script only assembles: no TTS, no image generation. Counts always come from the JSON.
// Uploads are PRIVATE unless --public is given (the owner asked for that video to go out).

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { chromium } = require('playwright');
const { pickBgm } = require('./mux');

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const cfg = JSON.parse(fs.readFileSync(opt('config') || path.join(__dirname, 'config.ci.json'), 'utf8'));
const ROOT = path.join(__dirname, '..');
const UNIT = path.resolve(argv.find((a) => !a.startsWith('--') && ![opt('config'), opt('channel')].includes(a)));
const jsonFile = fs.readdirSync(UNIT).find((f) => /^[A-Z]{2}_U\d+\.json$/.test(f));
if (!jsonFile) { console.error(`no <CODE>_U<nn>.json in ${UNIT}`); process.exit(1); }
const U = JSON.parse(fs.readFileSync(path.join(UNIT, jsonFile), 'utf8'));
const ID = jsonFile.replace('.json', '');
const LINKS = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'vocab', 'links.json'), 'utf8')); } catch { return { links: [] }; } })();
const CHANNEL = opt('channel') || LINKS.channel?.[U.series] || 'ko';
const OUT = path.join(ROOT, 'out', 'vocab', ID); fs.mkdirSync(OUT, { recursive: true });
const TMP = path.join(OUT, '_tmp'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], shell: '/bin/bash', maxBuffer: 1 << 26 }).toString();
const dur = (f) => Number(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${f}"`).trim());
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let seq = 0; const tmp = (ext) => path.join(TMP, `${String(++seq).padStart(5, '0')}.${ext}`);
const W = 1920, H = 1080, FPS = 30, YEL = '#FFD400', INK = '#1d2433';
const FONT = "'Noto Sans CJK KR','Pretendard','Noto Sans KR',system-ui,sans-serif";
const arr = (x) => (Array.isArray(x) ? x : [x]);

// ---------- inputs ----------
const pic = (name) => { for (const e of ['png', 'jpg']) { const f = path.join(UNIT, 'panels', name.replace(/\.(png|jpg)$/, '') + '.' + e); if (fs.existsSync(f)) return f; } return null; };
const extra = (k) => pic(`${ID}_${k}`);
const aud = (rel) => (rel ? path.join(UNIT, rel) : null);
const wordOf = Object.fromEntries(U.words.map((w) => [w.word, w]));
const problems = [];
U.panels.forEach((p) => {
  if (!pic(p.image)) problems.push(`panel ${p.panel}: picture ${p.image} is missing`);
  if (!p.audio || !fs.existsSync(aud(p.audio))) problems.push(`panel ${p.panel}: audio ${p.audio || '(none)'} is missing`);
  p.target_words.forEach((w) => { if (!wordOf[w]) problems.push(`panel ${p.panel}: "${w}" is not in words[]`); else if (!arr(p.step1).join(' ').includes(w)) problems.push(`panel ${p.panel}: step1 does not contain "${w}"`); });
});
U.words.forEach((w) => { if (!w.audio || !fs.existsSync(aud(w.audio))) problems.push(`word ${w.word}: audio is missing`); if (!U.panels.find((p) => p.panel === w.panel)) problems.push(`word ${w.word}: panel ${w.panel} does not exist`); });
if (problems.length) { console.log('QA FAIL (before build)\n' + problems.map((x) => '  ✖ ' + x).join('\n')); process.exit(1); }
const OPEN = extra('OPEN') || pic(U.panels[0].image), END = extra('END') || pic(U.panels.at(-1).image), THUMB = extra('THUMB') || OPEN;
const panelOf = (n) => U.panels.find((p) => p.panel === n);

// ---------- overlays (transparent PNGs laid over the moving picture) ----------
const hi = (text, words) => { let h = esc(text); [...words].sort((a, b) => b.length - a.length).forEach((w) => { h = h.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), (m) => `<b style="background:${YEL};border-radius:12px;padding:0 12px">${m}</b>`); }); return h; };
const blank = (text) => esc(text).replace(/\(\s*([^)]*_[^)]*)\)/g, (m, a) => `<b style="background:${YEL};border-radius:12px;padding:0 14px;letter-spacing:5px">${a.trim()}</b>`);
const POS = { left: 30, center: 50, right: 70 };
const page0 = (inner) => `<body style="margin:0;width:${W}px;height:${H}px;background:transparent;color:${INK};font-family:${FONT};font-weight:900;position:relative;overflow:hidden;word-break:keep-all">${inner}</body>`;
const chip = (label, n, total) => `<div style="position:absolute;left:40px;bottom:36px;background:${INK};color:#fff;font-size:32px;padding:10px 26px;border-radius:999px;box-shadow:0 4px 0 rgba(0,0,0,.25)">${esc(label)}${n ? ` <span style="color:${YEL}">${n}/${total}</span>` : ''}</div>`;
function bubble(html, pos, { en = false, note = '', count = '' } = {}) {
  const x = POS[pos] ?? 50, len = html.replace(/<[^>]+>/g, '').length, fs_ = en ? (len > 44 ? 58 : 66) : (len > 26 ? 60 : 70);
  return `<div style="position:absolute;left:0;right:0;top:34px;display:flex;justify-content:center;padding:0 90px">
    <div style="position:relative;background:#fff;border:7px solid ${INK};border-radius:46px;padding:26px 52px 30px;font-size:${fs_}px;line-height:1.32;text-align:center;box-shadow:0 10px 0 rgba(29,36,51,.22);max-width:1640px">
      ${html}${note ? `<div style="font-size:34px;color:#5b6477;margin-top:8px">${note}</div>` : ''}
      <div style="position:absolute;left:calc(${x}% - 34px);bottom:-52px;width:0;height:0;border-left:34px solid transparent;border-right:34px solid transparent;border-top:52px solid ${INK}"></div>
      <div style="position:absolute;left:calc(${x}% - 24px);bottom:-36px;width:0;height:0;border-left:24px solid transparent;border-right:24px solid transparent;border-top:38px solid #fff"></div>
    </div></div>${count ? `<div style="position:absolute;right:60px;bottom:50px;width:170px;height:170px;border-radius:50%;background:${YEL};border:8px solid ${INK};display:flex;align-items:center;justify-content:center;font-size:110px">${count}</div>` : ''}`;
}
const shade = (a) => `<div style="position:absolute;inset:0;background:rgba(16,22,38,${a})"></div>`;
const titleCard = () => page0(`${shade(0.38)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;text-shadow:0 5px 0 rgba(0,0,0,.35)">
  <div style="font-size:46px;background:${YEL};color:${INK};padding:8px 34px;border-radius:999px;text-shadow:none">만화로 외우는 영단어 · ${esc(U.level)}</div>
  <div style="font-size:120px;line-height:1.15;margin-top:26px">${esc(U.title_ko)}</div>
  <div style="font-size:54px;margin-top:22px">오늘의 단어 <span style="color:${YEL}">${U.words.length}개</span> — 뜻은 아직 비밀!</div></div>`);
const roundCard = (n, head, sub) => page0(`${shade(0.62)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center">
  <div style="font-size:50px;color:${YEL}">${esc(n)}</div><div style="font-size:104px;margin-top:8px">${esc(head)}</div><div style="font-size:48px;margin-top:20px;font-weight:700">${esc(sub)}</div></div>`);
const wordCard = (w, i) => page0(`${shade(0.5)}<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#fff;border:8px solid ${INK};border-radius:48px;padding:50px 90px;text-align:center;min-width:900px;box-shadow:0 14px 0 rgba(29,36,51,.3)">
  <div style="font-size:150px;line-height:1.1">${esc(w.word)}</div>
  <div style="font-size:44px;color:#5b6477;font-weight:700;margin-top:6px">${esc(w.pos)}</div>
  <div style="font-size:84px;margin-top:18px"><span style="background:${YEL};border-radius:16px;padding:0 22px">${esc(w.meaning_ko)}</span></div>
  ${w.collocation ? `<div style="font-size:46px;color:#3b4560;font-weight:700;margin-top:26px">${esc(w.collocation)}</div>` : ''}</div>${chip('뜻 확인', i + 1, U.words.length)}`);
const recallAsk = (i) => page0(`<div style="position:absolute;left:0;right:0;top:40px;text-align:center"><span style="background:${INK};color:#fff;font-size:60px;padding:14px 44px;border-radius:999px">이 장면의 단어는?</span></div>${chip('그림만 보고 떠올리기', i + 1, U.words.length)}`);
const recallShow = (w, i) => page0(`<div style="position:absolute;left:0;right:0;top:30px;text-align:center"><span style="display:inline-block;background:#fff;border:7px solid ${INK};border-radius:40px;padding:10px 60px;box-shadow:0 10px 0 rgba(29,36,51,.22)"><span style="font-size:118px">${esc(w.word)}</span> <span style="font-size:58px;background:${YEL};border-radius:14px;padding:0 18px;vertical-align:middle">${esc(w.meaning_ko)}</span></span></div>${chip('그림만 보고 떠올리기', i + 1, U.words.length)}`);
const endCard = () => { const cols = U.words.length > 8 ? 3 : 2; return page0(`${shade(0.66)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff">
  <div style="font-size:70px">오늘의 단어 <span style="color:${YEL}">${U.words.length}개</span>, 몇 개 기억나나요?</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},auto);gap:14px 70px;margin-top:36px;font-size:46px">${U.words.map((w) => `<div><span style="color:${YEL}">${esc(w.word)}</span> <span style="font-weight:700">${esc(w.meaning_ko)}</span></div>`).join('')}</div>
  <div style="font-size:48px;margin-top:46px;background:#ff2d2d;padding:10px 36px;border-radius:16px">🔔 구독하면 다음 만화 영단어도 받아 볼 수 있어요</div>
  ${LINKS.endLine ? `<div style="font-size:40px;margin-top:20px;font-weight:700">${esc(LINKS.endLine)}</div>` : ''}</div>`); };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const render = async (html, out, opaque) => { const o = out || tmp('png'), f = o.replace(/\.png$/, '.html'); fs.writeFileSync(f, `<!doctype html><meta charset="utf-8">${html}`);
    await page.goto(`file://${f}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: o, omitBackground: !opaque }); return o; };

  // ---------- timeline: scenes = one picture (slow zoom) + overlays shown for part of the scene + sounds ----------
  const scenes = [], chapters = [];
  const scene = (img, parts, sounds = []) => scenes.push({ img, parts, sounds, d: parts.reduce((a, p) => a + p.d, 0) });
  const now = () => scenes.reduce((a, s) => a + s.d, 0);
  const wa = (w) => ({ f: aud(wordOf[w].audio), d: wordOf[w].audio_sec || dur(aud(wordOf[w].audio)) });
  const total = U.panels.length;

  chapters.push({ t: 0, label: '오늘의 이야기' });
  scene(OPEN, [{ ov: await render(titleCard()), d: 3.5 }]);

  chapters.push({ t: now(), label: 'Round 1 · 뜻 맞혀 보기' });
  scene(OPEN, [{ ov: await render(roundCard('ROUND 1', '무슨 뜻일까?', '그림과 앞뒤 말로 영어 단어의 뜻을 짐작해 보세요')), d: 2.6 }]);
  for (const [k, p] of U.panels.entries()) {
    const lines = arr(p.step1), pos = arr(p.speaker_position), sounds = []; let t = 1.3;
    p.target_words.forEach((w) => { sounds.push({ f: wa(w).f, at: t }); t += wa(w).d + 0.7; });
    scene(pic(p.image), [{ ov: await render(page0(bubble(lines.map((l) => hi(l, p.target_words)).join('<br>'), pos[0]) + chip('Round 1 · 뜻 맞혀 보기', k + 1, total))), d: Math.max(5.5, t + 2.2) }], sounds);
  }

  chapters.push({ t: now(), label: '뜻 확인' });
  scene(OPEN, [{ ov: await render(roundCard('CHECK', '뜻 확인', '짐작한 뜻이 맞았나요?')), d: 2.2 }]);
  for (const [i, w] of U.words.entries()) { const a = wa(w.word);
    scene(pic(panelOf(w.panel).image), [{ ov: await render(wordCard(w, i)), d: Math.max(3.2, 0.5 + a.d * 2 + 0.9 + 0.7) }], [{ f: a.f, at: 0.5 }, { f: a.f, at: 0.5 + a.d + 0.9 }]); }

  chapters.push({ t: now(), label: 'Round 2 · 빈칸 채우기' });
  scene(OPEN, [{ ov: await render(roundCard('ROUND 2', '빈칸 채우기', '3초 안에 영어 단어를 소리 내어 말해 보세요')), d: 2.6 }]);
  for (const [k, p] of U.panels.entries()) {
    const pos = arr(p.speaker_position)[0], q = arr(p.step2).map(blank).join('<br>'), a = arr(p.step1).map((l) => hi(l, p.target_words)).join('<br>'), c = chip('Round 2 · 빈칸 채우기', k + 1, total);
    const parts = [{ ov: await render(page0(bubble(q, pos) + c)), d: 1.6 }];
    for (const n of [3, 2, 1]) parts.push({ ov: await render(page0(bubble(q, pos, { count: n }) + c)), d: 1 });
    const sounds = []; let t = 4.6 + 0.25; p.target_words.forEach((w) => { sounds.push({ f: wa(w).f, at: t }); t += wa(w).d + 0.6; });
    parts.push({ ov: await render(page0(bubble(a, pos) + c)), d: Math.max(2.8, t - 4.6 + 1.2) });
    scene(pic(p.image), parts, sounds);
  }

  chapters.push({ t: now(), label: 'Round 3 · 영어로 말하기' });
  scene(OPEN, [{ ov: await render(roundCard('ROUND 3', '영어로 말하기', '원어민 소리를 듣고, 이어서 따라 말해 보세요')), d: 2.6 }]);
  for (const [k, p] of U.panels.entries()) {
    const pos = arr(p.speaker_position)[0], en = arr(p.step3).map((l) => hi(l, p.target_words.flatMap((w) => [w, w.replace(/e$/, '') + 'ed', w + 'd', w + 's', w.replace(/y$/, 'ied')]).filter((v) => new RegExp(`\\b${v}\\b`, 'i').test(l)).slice(0, 9))).join('<br>');
    const c = chip('Round 3 · 영어로 말하기', k + 1, total), d = p.audio_sec || dur(aud(p.audio));
    scene(pic(p.image), [{ ov: await render(page0(bubble(en, pos, { en: true, note: '🔊 듣기' }) + c)), d: 0.5 + d + 0.4 }, { ov: await render(page0(bubble(en, pos, { en: true, note: '🎤 따라 말해 보세요' }) + c)), d: d + 1.1 }], [{ f: aud(p.audio), at: 0.5 }]);
  }

  chapters.push({ t: now(), label: '마무리 · 그림만 보고 떠올리기' });
  scene(OPEN, [{ ov: await render(roundCard('FINAL', '그림만 보고 떠올리기', '자막 없이, 장면을 보고 단어를 말해 보세요')), d: 2.6 }]);
  for (const [i, w] of U.words.entries()) scene(pic(panelOf(w.panel).image), [{ ov: await render(recallAsk(i)), d: 2 }, { ov: await render(recallShow(w, i)), d: Math.max(1.6, wa(w.word).d + 0.9) }], [{ f: wa(w.word).f, at: 2.15 }]);

  scene(END, [{ ov: await render(endCard()), d: 9 }]);

  // ---------- video: per scene, picture with a slow 5% zoom, overlays switched on by time ----------
  const vids = [];
  for (const [i, s] of scenes.entries()) {
    const o = tmp('mp4'), n = Math.round(s.d * FPS); let t = 0;
    const ins = s.parts.map((p) => `-loop 1 -t ${s.d.toFixed(3)} -i "${p.ov}"`).join(' ');
    let chain = `[0:v]scale=${W * 2}:${H * 2},zoompan=z='1+0.05*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${n}:s=${W}x${H}:fps=${FPS}[b0]`;
    s.parts.forEach((p, k) => { chain += `;[b${k}][${k + 1}:v]overlay=0:0:enable='between(t,${t.toFixed(3)},${(t + p.d - 0.001).toFixed(3)})'[b${k + 1}]`; t += p.d; });
    chain += `;[b${s.parts.length}]fade=t=in:st=0:d=0.25,format=yuv420p[v]`;
    sh(`ffmpeg -y -loglevel error -i "${s.img}" ${ins} -filter_complex "${chain}" -map "[v]" -frames:v ${n} -r ${FPS} -c:v libx264 -preset veryfast -crf 20 "${o}"`);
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
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const thumb = path.join(OUT, `${ID}.thumb.png`), th = thumb.replace('.png', '.html');
  fs.writeFileSync(th, `<!doctype html><meta charset="utf-8"><body style="margin:0;width:1280px;height:720px;font-family:${FONT};font-weight:900;position:relative;overflow:hidden">
    <img src="file://${THUMB}" style="position:absolute;inset:0;width:1280px;height:720px;object-fit:cover">
    <div style="position:absolute;left:0;right:0;bottom:0;height:300px;background:linear-gradient(transparent,rgba(16,22,38,.92))"></div>
    <div style="position:absolute;left:34px;top:28px;background:${YEL};color:${INK};font-size:50px;padding:6px 26px;border-radius:16px;border:5px solid ${INK}">만화 영단어 ${esc(U.level)}</div>
    <div style="position:absolute;left:40px;right:40px;bottom:26px;color:#fff;font-size:92px;line-height:1.12;text-shadow:0 5px 0 #000">${esc(U.title_ko)}<br><span style="color:${YEL}">단어 ${U.words.length}개 한 번에</span></div></body>`);
  await pg.goto(`file://${th}`); await pg.evaluate(() => document.fonts.ready); await pg.screenshot({ path: thumb }); await b.close(); fs.rmSync(th);
  fs.rmSync(TMP, { recursive: true, force: true });

  // ---------- QA + metadata ----------
  const warnings = []; if (length > 8 * 60) warnings.push(`video is ${mmss(length)} (longer than 8 minutes)`);
  const real = dur(main); if (Math.abs(real - length) > 0.5) warnings.push(`file is ${real.toFixed(1)} s, timeline is ${length.toFixed(1)} s`);
  const SERIES = { JR: '초등 영단어', AD: '성인 영어회화 단어', TC: '토익 단어', IE: '아이엘츠 단어', TF: '토플 단어' }[U.series] || '영단어';
  const lead = U.words.slice(0, 3).map((w) => w.word).join(', ');
  const title = `만화로 외우는 ${SERIES} ${U.words.length}개 | ${U.title_ko} (${lead}…) ${U.level}`.slice(0, 100);
  const { subLine } = require('./metadata');
  const fill = (u) => u.replace(/\{series\}/g, U.series).replace(/\{unit\}/g, String(U.unit).padStart(2, '0'));
  const links = (LINKS.links || []).filter((l) => l.url && (!l.series || l.series.includes(U.series)) && (l.slots || ['description']).includes('description')).sort((a, b) => (a.priority || 9) - (b.priority || 9));
  const tagsLine = ['만화영단어', U.series === 'JR' ? '초등영어' : '영어단어', '영어공부'].map((h) => `#${h}`).join(' ');
  const description = [
    ...links.map((l) => `${l.label}: ${fill(l.url)}`), ...(links.length ? [''] : []),
    `만화 한 편으로 영어 단어 ${U.words.length}개를 외웁니다. 뜻 맞혀 보기 → 뜻 확인 → 빈칸 채우기 → 영어로 말하기 → 그림만 보고 떠올리기, 한 영상 안에서 다섯 번 반복합니다.`, '',
    '📖 오늘의 단어', ...U.words.map((w, i) => `${i + 1}. ${w.word} (${w.pos}) — ${w.meaning_ko}${w.collocation ? ` · ${w.collocation}` : ''}`), '',
    '⏱ 순서', ...chapters.map((c) => `${mmss(c.t)} ${c.label}`), '',
    subLine(cfg, CHANNEL, 'ko'), '그림과 음성은 AI로 만들었습니다.', '', tagsLine,
  ].filter((x) => x !== null).join('\n').slice(0, 4900);
  fs.writeFileSync(path.join(OUT, `${ID}.description.txt`), `${title}\n\n${description}`);
  console.log(`QA PASS — ${U.panels.length} panels, ${U.words.length} words, ${mmss(length)} (${scenes.length} scenes, ${ev.length} sounds)`); warnings.forEach((x) => console.log('  ⚠ ' + x));
  console.log(`✔ ${main}`);
  if (!flag('upload')) return;
  const { upload } = require('./upload');
  const pub = flag('public');
  const up = await upload(CHANNEL, { title, description, tags: ['만화 영단어', '영어 단어', '영단어 암기', U.title_ko, ...U.words.map((w) => w.word)].slice(0, 25), categoryId: '27', defaultLanguage: 'ko' }, main, thumb, { review: !pub, publishNow: pub, expectChannel: cfg.channelIds?.[CHANNEL] || null });
  console.log(`✔ uploaded to "${CHANNEL}" (${pub ? 'PUBLIC' : 'private'}) ${up.url}${up.duplicate ? ' (already there)' : ''}`);
  fs.writeFileSync(path.join(OUT, `${ID}.upload.json`), JSON.stringify({ unit: ID, channel: CHANNEL, public: pub, ...up }, null, 1));
})().catch((e) => { console.error(e.stderr?.toString() || e); process.exit(1); });
