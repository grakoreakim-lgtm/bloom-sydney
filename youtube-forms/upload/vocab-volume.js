#!/usr/bin/env node
// Vocab comics "권" long video (owner 2026-12-12, OWNER-RULES §29 + §45-5): several units of one series joined into one long video.
//   node upload/vocab-volume.js JR 1-8 [--lang ko] [--vol 1] [--commute] [--rebuild] [--upload] [--config upload/config.ci.json]
// Per unit: upload/vocab-comic.js --volume makes three voice-only parts (① story, ② words, ③ english) — built once, reused.
// Long version (default, "잠들기 전"): title card → per unit [①, ②, ③] → before-sleep review of every word (dim picture,
//   English → 2 s → meaning, ~5 s a word) → end card, one quiet music track under all of it, ducked under the voices.
// --commute (20-min version, "출퇴근길/등굣길"): title card → the ② words part of every unit → end card. Not a re-upload of the
//   long one with a new title (§29): it is a different, shorter video.
// Upload: always PRIVATE (the owner sees the first volume before anything goes public, §45-5); JR = made for kids.
// Titles follow §45-5 ("단어 수 + 이야기로 외우는 + 틀어 두는 상황"), with the real length — no "저절로 외워진다"-type claims (§29).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { encodeScenes, sh, dur } = require('./vocab-scenes');
const { pickBgm } = require('./mux');

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const [SERIES, RANGE] = argv.filter((a, i) => !a.startsWith('--') && !['--lang', '--vol', '--config'].includes(argv[i - 1]));
if (!/^[A-Z]{2}$/.test(SERIES || '') || !/^\d+-\d+$/.test(RANGE || '')) { console.error('usage: vocab-volume.js JR 1-8 [--lang ko] [--vol 1] [--commute] [--rebuild] [--upload]'); process.exit(1); }
const LANG = opt('lang', 'ko'), VOL = Number(opt('vol', 1)), COMMUTE = flag('commute');
const CFG_FILE = opt('config', path.join(__dirname, 'config.ci.json'));
const cfg = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
const ROOT = path.join(__dirname, '..');
const [A, B] = RANGE.split('-').map(Number);
const ids = Array.from({ length: B - A + 1 }, (_, i) => `${SERIES}_U${String(A + i).padStart(2, '0')}`);
const W = 1920, H = 1080, FPS = 30, YEL = '#FFD400', INK = '#1d2433';
const SERIES_COLOR = { JR: '#FFD400', AD: '#3DDC84', TC: '#4FA3FF', IE: '#B98CFF', TF: '#FF9F43' };
const TXT = { ko: {
  series: { JR: '초등 영단어', AD: '성인 영단어', TC: '토익 영단어', IE: '아이엘츠 영단어', TF: '토플 영단어' },
  title: (o) => `${o.series} ${o.n}개 | ${o.when} ${o.len} | 이야기로 외우는 만화 영단어 ${o.vol}권`,
  when: COMMUTE ? { JR: '등굣길에 듣는', def: '출퇴근길에 듣는' } : { def: '잠들기 전 듣는' },
  len: (m) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 >= 5 ? ` ${m % 60 - (m % 5)}분` : ''}` : `${m - (m % 5)}분`),
  cardSub: COMMUTE ? '단어만 빠르게 · 화면 안 봐도 괜찮아요' : '눈 감고 들어도 괜찮아요 · 이야기 → 단어 → 영어로',
  units: (a, b) => `${a}~${b}과`,
  review: ['잠들기 전 복습', '오늘 들은 단어를 한 번씩 떠올려 보세요'], reviewCh: '잠들기 전 복습',
  end: (n) => `오늘 단어 ${n}개 끝!`, endSub: '다음 권에서 또 만나요', start: '시작',
  part: { story: '이야기', words: '단어', english: '영어로' },
  lead: (n, units) => `만화 속 이야기로 영어 단어 ${n}개를 익힙니다 (${units}). 과마다 ① 우리말 이야기 속 영어 단어 듣기 → ② 단어와 뜻 → ③ 영어 문장으로 듣기, 마지막에 잠들기 전 복습이 있습니다. 화면을 보지 않고 들어도 따라올 수 있게 만들었습니다.`,
  leadCommute: (n, units) => `만화 영단어 ${units}의 단어 ${n}개를 영어 → 뜻 → 영어 순서로 빠르게 듣습니다. 등굣길·출퇴근길에 틀어 두세요.`,
  wordsHead: '📖 단어', chaptersHead: '⏱ 챕터', ai: '그림과 음성은 AI로 만들었습니다.', playlist: COMMUTE ? { JR: '등굣길 영단어', def: '출퇴근길 영단어' } : { def: '잠들기 전 영단어' },
  tags: ['만화 영단어', '영어 단어', '영단어 암기', '잠들기 전 영어', '영어 듣기'], hashtags: ['만화영단어', '영어단어', '영어공부'],
  thumb: (n, len) => [`${n}개`, len, COMMUTE ? '단어만 빠르게' : '잠들기 전 · 이야기로'],
} }[LANG];
if (!TXT) { console.error(`no volume texts for "${LANG}" (ko only for now)`); process.exit(1); }
const pick = (o) => o[SERIES] ?? o.def;
const OUT = path.join(ROOT, 'out', 'vocab', `${SERIES}-vol${VOL}-${LANG}${COMMUTE ? '-commute' : ''}`); fs.mkdirSync(OUT, { recursive: true });
const TMP = path.join(OUT, '_tmp'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
let seq = 0; const tmp = (ext) => path.join(TMP, `${String(++seq).padStart(5, '0')}.${ext}`);
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const mmss = (s) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(x).padStart(2, '0')}`; };
const FONT = "'Noto Sans CJK KR','Pretendard','Noto Sans KR',system-ui,sans-serif";

(async () => {
  // ---------- unit parts ----------
  const units = [];
  for (const id of ids) {
    const dir = path.join(ROOT, 'vocab', 'units', SERIES, id.slice(3)), info = path.join(ROOT, 'out', 'vocab', `${id}-${LANG}`, `${id}.vol.json`);
    const fresh = fs.existsSync(info) && JSON.parse(fs.readFileSync(info, 'utf8')).parts.every((p) => fs.existsSync(p.file));
    if (!fresh || flag('rebuild')) {
      console.log(`… ${id}: building the unit's volume parts`);
      execFileSync(process.execPath, [...process.execArgv, path.join(__dirname, 'vocab-comic.js'), dir, '--lang', LANG, '--volume', '--config', CFG_FILE], { stdio: 'inherit' });
    }
    units.push(JSON.parse(fs.readFileSync(info, 'utf8')));
  }
  const words = units.flatMap((u) => u.words.map((w) => ({ ...w, unit: u.n })));
  const n = words.length, color = SERIES_COLOR[SERIES] || YEL;

  // ---------- cards and the before-sleep review (rendered here) ----------
  const { chromium } = require('playwright');
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: W, height: H } });
  const render = async (inner) => { const o = tmp('png'), f = o.replace(/\.png$/, '.html');
    fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><body style="margin:0;width:${W}px;height:${H}px;background:transparent;color:#fff;font-family:${FONT};font-weight:900;position:relative;overflow:hidden;word-break:keep-all">${inner}</body>`);
    await page.goto(`file://${f}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: o, omitBackground: true }); return o; };
  const center = (html) => `<div style="position:absolute;inset:0;background:rgba(16,22,38,.68)"></div><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">${html}</div>`;
  const openPic = (u) => { const d = path.join(ROOT, 'vocab', 'units', SERIES, u.unit.slice(3), 'panels'); return ['png', 'jpg'].map((e) => path.join(d, `${u.unit}_OPEN.${e}`)).find((f) => fs.existsSync(f)) || u.words[0].img; };
  const segs = [];   // { file, d, chapter? }
  const unitsLabel = TXT.units(A, B);
  // title card: volume name, word count, how to listen (no voice — the music starts here)
  { const f = path.join(TMP, 'title.mp4'), cols = units.map((u) => `<div style="font-size:40px;font-weight:700;color:#e8ecf4">${u.n}과 · ${esc(u.title)}</div>`).join('');
    const d = encodeScenes([{ img: openPic(units[0]), parts: [{ ov: await render(center(`<div style="background:${color};color:${INK};font-size:52px;padding:8px 34px;border-radius:18px;border:6px solid ${INK}">${esc(TXT.series[SERIES])} · ${VOL}권 · ${unitsLabel}</div>
      <div style="font-size:120px;margin-top:26px">단어 <span style="color:${YEL}">${n}</span>개</div><div style="font-size:50px;margin-top:14px;color:${YEL}">${esc(TXT.cardSub)}</div>
      <div style="display:grid;grid-template-columns:repeat(2,auto);gap:8px 60px;margin-top:40px;text-align:left">${cols}</div>`)), d: 7 }], sounds: [] }], f, { tmpDir: path.join(TMP, 'title') });
    segs.push({ file: f, d, chapter: TXT.start }); }
  for (const u of units) for (const p of u.parts) if (!COMMUTE || p.name === 'words') segs.push({ file: p.file, d: p.d, chapter: COMMUTE ? `${u.n}과 ${u.title}` : `${u.n}과 ${u.title} · ${TXT.part[p.name]}` });
  if (!COMMUTE) {   // before-sleep review: every word once, calm and dim
    const f = path.join(TMP, 'review.mp4'), sc = [{ img: openPic(units.at(-1)), dim: 0.35, parts: [{ ov: await render(center(`<div style="font-size:50px;color:${YEL}">REVIEW</div><div style="font-size:104px;margin-top:8px">${esc(TXT.review[0])}</div><div style="font-size:48px;margin-top:20px;font-weight:700">${esc(TXT.review[1])}</div>`)), d: 4 }], sounds: [] }];
    const card = (w, show) => `<div style="position:absolute;inset:0;background:rgba(8,12,24,.55)"></div><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
      <div style="font-size:${w.word.length > 10 ? 130 : 160}px;line-height:1.1;color:#f4f1e8">${esc(w.word)}</div>
      <div style="font-size:${w.meaning.length > 22 ? 56 : 72}px;margin-top:30px;color:${YEL};font-weight:700;${show ? '' : 'visibility:hidden'}">${esc(w.meaning)}</div></div>
      <div style="position:absolute;right:50px;bottom:40px;font-size:32px;color:rgba(255,255,255,.55);font-weight:700">${w.unit}과</div>`;
    for (const w of words) {
      const de = dur(w.en), dm = dur(w.m), tA = 0.5 + de + 2.0;
      sc.push({ img: w.img, still: true, dim: 0.45, parts: [{ ov: await render(card(w, false)), d: tA }, { ov: await render(card(w, true)), d: 0.3 + dm + 1.4 }], sounds: [{ f: w.en, at: 0.5 }, { f: w.m, at: tA + 0.3 }] });
    }
    const d = encodeScenes(sc, f, { tmpDir: path.join(TMP, 'rv'), log: console.log }); segs.push({ file: f, d, chapter: TXT.reviewCh });
  }
  { const f = path.join(TMP, 'end.mp4'), cols = units.map((u) => `<div style="font-size:40px;font-weight:700;color:#e8ecf4">${u.n}과 · ${esc(u.title)}</div>`).join('');
    const d = encodeScenes([{ img: openPic(units.at(-1)), parts: [{ ov: await render(center(`<div style="font-size:96px">${esc(TXT.end(n))}</div><div style="display:grid;grid-template-columns:repeat(2,auto);gap:8px 60px;margin-top:36px;text-align:left">${cols}</div><div style="font-size:50px;margin-top:40px;color:${YEL}">${esc(TXT.endSub)}</div>`)), d: 8 }], sounds: [] }], f, { tmpDir: path.join(TMP, 'end') });
    segs.push({ file: f, d }); }

  // ---------- join, then one quiet music track under everything ----------
  const list = tmp('txt'); fs.writeFileSync(list, segs.map((s) => `file '${s.file}'`).join('\n'));
  const joined = tmp('mp4'); sh(`ffmpeg -y -loglevel error -f concat -safe 0 -i "${list}" -c copy "${joined}"`);
  const length = dur(joined), main = path.join(OUT, `${SERIES}_vol${VOL}${COMMUTE ? '_commute' : ''}.mp4`);
  const bgm = pickBgm(cfg.bgm, `${SERIES}-vol${VOL}`, ROOT), vol = ((cfg.bgmVolume || 0.14) * (COMMUTE ? 0.6 : 0.45)).toFixed(3);
  if (bgm) sh(`ffmpeg -y -loglevel error -i "${joined}" -stream_loop -1 -i "${bgm}" -filter_complex "[0:a]asplit=2[v1][sc];[1:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=${vol},afade=t=in:d=3,afade=t=out:st=${Math.max(0, length - 6).toFixed(2)}:d=6[bg];[bg][sc]sidechaincompress=threshold=0.015:ratio=6:attack=30:release=600[bgd];[v1][bgd]amix=inputs=2:duration=first:normalize=0[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -ar 44100 -ac 2 -t ${length.toFixed(3)} -movflags +faststart "${main}"`);
  else fs.copyFileSync(joined, main);

  // ---------- thumbnail ----------
  const minutes = Math.round(length / 60), lenTxt = TXT.len(minutes), thumb = path.join(OUT, `${SERIES}_vol${VOL}${COMMUTE ? '_commute' : ''}.thumb.png`);
  { const pg = await browser.newPage({ viewport: { width: 1280, height: 720 } }), th = thumb.replace('.png', '.html'), [t1, t2, t3] = TXT.thumb(n, lenTxt);
    const pics = units.slice(0, 4).map((u) => openPic(u));
    fs.writeFileSync(th, `<!doctype html><meta charset="utf-8"><body style="margin:0;width:1280px;height:720px;font-family:${FONT};font-weight:900;position:relative;overflow:hidden;background:#101626">
      <div style="position:absolute;inset:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr">${pics.map((p) => `<img src="file://${p}" style="width:100%;height:100%;object-fit:cover">`).join('')}</div>
      <div style="position:absolute;inset:0;background:${COMMUTE ? 'rgba(16,22,38,.45)' : 'linear-gradient(rgba(10,16,34,.35),rgba(10,16,34,.78))'}"></div>
      <div style="position:absolute;left:36px;top:30px;background:${color};color:${INK};font-size:46px;padding:6px 26px;border-radius:16px;border:5px solid ${INK}">${esc(TXT.series[SERIES])} ${VOL}권</div>
      <div style="position:absolute;left:0;right:0;top:200px;text-align:center;color:#fff;text-shadow:0 6px 0 #000">
        <div style="font-size:150px;line-height:1.05"><span style="color:${YEL}">${esc(t1)}</span> · ${esc(t2)}</div>
        <div style="font-size:84px;margin-top:22px">${esc(t3)}</div></div></body>`);
    await pg.goto(`file://${th}`); await pg.evaluate(() => document.fonts.ready); await pg.screenshot({ path: thumb }); fs.rmSync(th); }
  await browser.close();

  // ---------- metadata ----------
  const title = TXT.title({ series: TXT.series[SERIES], n, when: pick(TXT.when), len: lenTxt, vol: VOL }).slice(0, 100);
  let t = 0; const chapters = []; for (const s of segs) { if (s.chapter) chapters.push(`${mmss(t)} ${s.chapter}`); t += s.d; }
  const description = [COMMUTE ? TXT.leadCommute(n, unitsLabel) : TXT.lead(n, unitsLabel), '', TXT.chaptersHead, ...chapters, '', TXT.wordsHead,
    ...units.map((u) => `${u.n}과 ${u.title}: ${u.words.map((w) => `${w.word} ${w.meaning}`).join(' · ')}`), '',
    `📂 ${pick(TXT.playlist)}`, TXT.ai, '', TXT.hashtags.map((h) => `#${h}`).join(' ')].join('\n').slice(0, 4900);
  fs.writeFileSync(path.join(OUT, 'description.txt'), `${title}\n\n${description}`);
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`✔ ${main} (${mmss(length)}, ${n} words, ${segs.length} parts)\n✔ ${thumb}\n  ${title}`);

  if (!flag('upload')) return;
  const channel = { ko: 'mdko', ja: 'mdja', zh: 'mdzh' }[LANG];
  if (!cfg.channelIds?.[channel]) throw new Error(`channel "${channel}" has no channelIds entry`);
  const { upload } = require('./upload');
  const up = await upload(channel, { title, description, tags: [...TXT.tags, ...words.slice(0, 12).map((w) => w.word)].slice(0, 25), categoryId: '27', defaultLanguage: LANG }, main, thumb,
    { review: true, publishNow: false, expectChannel: cfg.channelIds[channel], madeForKids: SERIES === 'JR' });
  console.log(`✔ uploaded to "${channel}" (private) ${up.url}${up.duplicate ? ' (already there)' : ''}`);
  fs.writeFileSync(path.join(OUT, 'upload.json'), JSON.stringify({ series: SERIES, vol: VOL, lang: LANG, commute: COMMUTE, title, ...up }, null, 1));
})().catch((e) => { console.error(e.stderr?.toString() || e); process.exit(1); });
