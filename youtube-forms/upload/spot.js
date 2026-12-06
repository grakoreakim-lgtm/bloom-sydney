#!/usr/bin/env node
// Spot-the-difference + Japanese vocabulary ("찾으면서 외우는 일본어 단어"): a spot/<id>.json → one 16:9 video + vertical Shorts.
// Every puzzle shows the original picture next to a changed copy. Each changed thing is an object worth learning,
// so finding it and learning its word happen in the same moment. The changed copy is made by code only (HTML/CSS in
// Playwright, no image model), so the answers are exact. Like phrases.js, every image is shown exactly as long as its
// own audio clip (the countdown is one image per second), so screen and voice cannot drift apart.
//
//   node upload/spot.js spot/jp-spot-01.json [--fake-tts] [--upload] [--no-shorts] [--preview] [--config upload/config.ci.json]
//
// Output: out/spot/<id>/<id>.mp4, .png, .qa.json, .description.txt, <id>.short<n>.mp4; --upload sends everything PRIVATE
// (or scheduled with --date YYYY-MM-DD). --preview only renders the changed pictures + zoom sheets (out/spot/<id>/preview)
// and runs the picture checks: use it while choosing boxes. Format notes: spot/README.md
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
const file = argv.find((a) => !a.startsWith('--') && ![opt('config'), opt('date'), opt('main-url'), opt('short-skip'), opt('short-limit')].includes(a));
const P = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
const DATE = opt('date');   // with --upload: schedule for that date's publish window instead of private
const LANG = P.lang || 'ko';
const OUT = path.join(ROOT, 'out', 'spot', P.id); fs.mkdirSync(OUT, { recursive: true });
const TMP = path.join(OUT, '_tmp'); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], shell: '/bin/bash' }).toString();
const durs = {}; const dur = (f) => (durs[f] ??= Number(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${f}"`).trim()));
const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const bold = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b style="color:#ffe100">$1</b>').replace(/\n/g, '<br>');
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fake = flag('fake-tts');
let seq = 0; const tmp = (ext) => path.join(TMP, `${String(++seq).padStart(5, '0')}.${ext}`);

// ---------- audio (same scheme as phrases.js: 24 kHz mono WAV parts, out/tts-cache, one Korean voice per video) ----------
const wav = (src) => { const o = tmp('wav'); sh(`ffmpeg -y -loglevel error -i "${src}" -ar 24000 -ac 1 -c:a pcm_s16le "${o}"`); return o; };
const sil = {}; const silence = (sec) => (sil[sec.toFixed(3)] ??= (() => { const o = tmp('wav'); sh(`ffmpeg -y -loglevel error -f lavfi -i anullsrc=r=24000:cl=mono -t ${sec.toFixed(3)} -c:a pcm_s16le "${o}"`); return o; })());
const beep = (hz, len, vol, total) => { const o = tmp('wav'); sh(`ffmpeg -y -loglevel error -f lavfi -i "sine=f=${hz}:d=${len}" -af "volume=${vol},afade=t=out:st=${(len * 0.4).toFixed(3)}:d=${(len * 0.6).toFixed(3)},apad=whole_dur=${total}" -ar 24000 -ac 1 -c:a pcm_s16le "${o}"`); return o; };
let TICK, DING;   // soft tick for the last 5 seconds, a lower "time is up" tone
let fellBack = false; const koDone = {};
const CACHE = path.join(ROOT, 'out', 'tts-cache'); fs.mkdirSync(CACHE, { recursive: true });
async function cachedTts(text, lang, voices, rate) {   // → wav; the same line in the same voice is made only once, ever (same keys as phrases.js)
  const h = require('crypto').createHash('sha1').update(`ph|${lang}|${JSON.stringify(voices[lang] || voices)}|${rate || 1}|${text}`).digest('hex').slice(0, 14);
  const f = path.join(CACHE, `ph-${lang}-${h}.mp3`);
  if (!fs.existsSync(f)) { const t = tmp('mp3'); await synthesize(text, lang, t, voices, rate); fs.copyFileSync(t, f); }
  return wav(f);
}
async function prepareKo(texts) {   // all Korean lines up front with ONE voice; any failure → every line again with the fallback voice
  const uniq = [...new Set(texts.filter(Boolean))];
  if (fake) { for (const t of uniq) koDone[t] = silence(Math.max(1.2, t.length / 7)); return; }
  setBudget(cfg.tts?.maxMinutesPerVideo || 15);
  try { for (const t of uniq) koDone[t] = await cachedTts(t, LANG, cfg.tts.voices, cfg.tts?.speakingRate); }
  catch (e) {
    if (!cfg.tts?.fallback?.[LANG]) throw e;
    console.log(`VOICE_FALLBACK spot:${P.id} — ${e.message.replace(/\s+/g, ' ').slice(0, 160)}`); fellBack = true;
    for (const t of uniq) koDone[t] = await cachedTts(t, LANG, { [LANG]: { ...cfg.tts.fallback[LANG], filler: undefined } }, cfg.tts?.speakingRate);
  } finally { setBudget(0); }
  console.log(`  narration voice (${LANG}): ${fellBack ? 'fallback' : 'main'} (${uniq.length} lines)`);
}
const ko = (text) => { if (!koDone[text]) throw new Error(`Korean line not prepared: ${text}`); return koDone[text]; };
const jaCache = {};
async function target(text, slow) {
  if (!jaCache[text]) {
    if (fake) jaCache[text] = silence(Math.max(0.8, text.length / 5));
    else {
      const L = P.target.lang;
      try { jaCache[text] = await cachedTts(text, L, { [L]: { ...P.target.voice, split: false } }); }
      catch (e) { console.log(`  target voice fallback: ${e.message.slice(0, 120)}`); jaCache[text] = await cachedTts(text, L, { [L]: { ...P.target.fallbackVoice, split: false } }); }
    }
  }
  if (!slow) return jaCache[text];
  const o = tmp('wav'); sh(`ffmpeg -y -loglevel error -i "${jaCache[text]}" -filter:a atempo=0.78 -ar 24000 -ac 1 -c:a pcm_s16le "${o}"`); return o;
}

// ---------- data: puzzles, differences, words ----------
const W = 1280, H = 720;
const QS = P.puzzles, NQ = QS.length;
const artOf = (pz) => path.join(ROOT, P.artRoot || 'phrases/art', `${pz.art}.jpg`);
const word = (d) => ({ ja: d.ja, ...(P.words[d.ja] || {}) });
const shown = (pz) => pz.diffs.filter((d) => !d.bonus);   // the bonus difference is never revealed
const WHAT = { recolor: '색이 달라요', remove: '사라졌어요', flip: '좌우가 뒤집혔어요', grow: '더 커졌어요', shrink: '더 작아졌어요', copy: '하나 더 생겼어요', move: '자리를 옮겼어요' };
const ANCHOR = { center: [0.5, 0.5], bottom: [0.5, 1], top: [0.5, 0], left: [0, 0.5], right: [1, 0.5] };
const scaleOf = (d) => d.scale || (d.change === 'grow' ? 1.35 : 0.7);
// the rectangles (source px) where the changed picture may, and must, differ from the original
function rects(d) {
  const [x, y, w, h] = d.box;
  if (d.change === 'grow') { const k = scaleOf(d), [ax, ay] = ANCHOR[d.anchor || 'center']; return [[x - (k - 1) * w * ax, y - (k - 1) * h * ay, w * k, h * k]]; }
  if (d.change === 'copy') return [[d.to[0], d.to[1], w, h]];
  if (d.change === 'move') return [[x, y, w, h], [d.to[0], d.to[1], w, h]];
  return [[x, y, w, h]];
}
const union = (rs) => { const x = Math.min(...rs.map((r) => r[0])), y = Math.min(...rs.map((r) => r[1])); return [x, y, Math.max(...rs.map((r) => r[0] + r[2])) - x, Math.max(...rs.map((r) => r[1] + r[3])) - y]; };
const area = (d) => rects(d).reduce((a, r) => a + r[2] * r[3], 0);
// Difficulty rule (README): more differences, a smaller smallest change and more "shape" changes (not colour / missing) = harder
function suggestStar(pz) {
  const ds = pz.diffs, n = shown(pz).length, aMin = Math.min(...ds.map(area));
  const size = aMin >= 12000 ? 0 : aMin >= 5000 ? 0.5 : aMin >= 2000 ? 1 : 1.5;
  const subtle = ds.filter((d) => !['recolor', 'remove'].includes(d.change)).length / ds.length;
  return Math.max(1, Math.min(5, Math.round(1 + (n - 3) + size + 1.5 * subtle)));
}
const secondsOf = (pz) => pz.seconds || (pz.stars <= 2 ? 30 : pz.stars === 3 ? 25 : 20);
const shortSeconds = (pz) => (pz.stars >= 4 ? 12 : 10);
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
// every word once, in order of first appearance, with all the places it is used (bonus differences stay secret)
const WORDS = []; QS.forEach((pz, qi) => shown(pz).forEach((d) => { let w = WORDS.find((x) => x.ja === d.ja); if (!w) WORDS.push(w = { ...word(d), uses: [] }); w.uses.push({ qi, d, pz }); }));
const SINO = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const sino = (n) => (n >= 20 ? SINO[Math.floor(n / 10)] + '십' : n >= 10 ? '십' : '') + SINO[n % 10];
const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟'];
const UI = {
  orig: '원본', changed: '다른 그림', find: (n) => `다른 곳 <b style="color:#ffe100">${n}개</b>를 찾아보세요`, hidden: '+ 숨은 1개', timeUp: '⏰ 시간 끝! 정답을 확인해요',
  quarter: ['왼쪽 위', '오른쪽 위', '왼쪽 아래', '오른쪽 아래'], hintAt: (q) => `하나는 그림 ${q}에 있어요`,
  say: (qi, pz) => `문제 ${sino(qi + 1)}. 다른 곳은 ${COUNT[shown(pz).length]} 개, ${sino(secondsOf(pz))} 초예요.`,
  bonusSay: '이 그림에는 숨은 하나가 더 있어요. 찾으셨다면 댓글로 알려 주세요.', bonusTitle: '숨은 1개는 **댓글로!**',
  recallSay: '복습 퀴즈예요. 그림을 보고 일본어로 먼저 말해 보세요.', finalSay: '마지막 단어 테스트예요. 불이 켜진 그림을 일본어로 말해 보세요.',
  inTarget: '일본어로?', recall: (k) => `복습 퀴즈 ${k}`, final: '단어 테스트', recap: '오늘의 단어', start: '시작', brand: cfg.brandsKo || '따라하면 끝',
  full: `▶ 전체 ${NQ}문제는 설명란 링크`, shortEnd: `찾은 물건이 오늘의 일본어 단어예요. 전체 ${COUNT[NQ] || NQ} 문제는 설명란 링크에서 풀어 보세요.`, learn: (n) => `📚 찾은 ${n}개 = 오늘의 일본어 단어 ${n}개`,
  wordsHead: '🗣 오늘의 단어 (한글 발음)', chapters: '⏱ 구간', ask: '💬 몇 개나 찾으셨나요? 마지막 문제의 숨은 1개를 찾으면 댓글로 알려 주세요.',
  aiNote: '🎙 내레이션과 일본어 발음은 AI 음성입니다. 단어는 일반적인 여행 일본어로 확인했습니다. 다른 그림은 원본 그림을 코드로 바꿔 만들었습니다.',
};

// ---------- the changed picture: clipped copies of the same image laid over the original (HTML/CSS only) ----------
// Soft edges come from an SVG mask (blurred rounded rectangle, ellipse, or the object's own outline "poly").
function mask(d, w, h) {
  const f = d.feather ?? (d.poly ? 1 : Math.max(1.5, Math.min(3, w / 12, h / 12))), [x, y] = d.box, i = 1.5 * f;   // a plain box fades out over ~3f: keep ~10 px of air around the object
  const shape = d.poly ? `<polygon points='${d.poly.map(([a, b]) => `${a - x},${b - y}`).join(' ')}' fill='#fff'/>`
    : d.shape === 'ellipse' ? `<ellipse cx='${w / 2}' cy='${h / 2}' rx='${w / 2 - i}' ry='${h / 2 - i}' fill='#fff'/>`
      : `<rect x='${i}' y='${i}' width='${w - 2 * i}' height='${h - 2 * i}' rx='${Math.min(w, h) / 6}' fill='#fff'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'><filter id='b' x='-30%' y='-30%' width='160%' height='160%'><feGaussianBlur stdDeviation='${f}'/></filter><g filter='url(#b)'>${shape}</g></svg>`;
  const u = `url('data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}')`;   // single quotes: it sits inside style="…"
  return `-webkit-mask:${u} 0 0/100% 100% no-repeat;mask:${u} 0 0/100% 100% no-repeat`;
}
function layers(d) {
  const [x, y, w, h] = d.box, m = mask(d, w, h);
  const piece = ([sx, sy], [dx, dy], css) => `<div class="s" style="left:${dx}px;top:${dy}px;width:${w}px;height:${h}px;background-position:${-sx}px ${-sy}px;${css}"></div>`;
  const patch = () => piece(d.from, [x, y], m);   // background copied from a plain neighbouring area
  const sc = () => `transform:scale(${scaleOf(d)});transform-origin:${ANCHOR[d.anchor || 'center'].map((v) => v * 100 + '%').join(' ')};`;
  switch (d.change) {
    case 'recolor': return d.tint ? `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${d.tint};mix-blend-mode:multiply;${m}"></div>`
      : piece([x, y], [x, y], `filter:hue-rotate(${d.hue ?? 150}deg) saturate(${d.sat ?? 1.3}) brightness(${d.bright ?? 1});${m}`);
    case 'remove': return patch();
    case 'flip': return piece([x, y], [x, y], `transform:scaleX(-1);${m}`);
    case 'grow': return piece([x, y], [x, y], sc() + m);
    case 'shrink': return patch() + piece([x, y], [x, y], sc() + m);
    case 'copy': return piece([x, y], d.to, m);
    case 'move': return patch() + piece([x, y], d.to, m);
    default: throw new Error(`unknown change "${d.change}"`);
  }
}
const changedHtml = (pz) => `<style>.s{position:absolute;background-image:url("file://${artOf(pz)}");background-size:${W}px ${H}px;background-repeat:no-repeat}</style>
  <body style="margin:0;width:${W}px;height:${H}px;position:relative;overflow:hidden;isolation:isolate"><img src="file://${artOf(pz)}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px">${pz.diffs.map(layers).join('')}</body>`;

// ---------- cards (HTML → PNG) ----------
const FONT = "'Noto Sans CJK KR','Noto Sans CJK JP','Pretendard','Noto Sans KR',system-ui,sans-serif";
const JA = `font-family:'Noto Sans CJK JP',${FONT};font-weight:900`;
const body = (w, h, inner) => `<body style="margin:0;width:${w}px;height:${h}px;background:#0a0f1f;color:#fff;font-family:${FONT};position:relative;overflow:hidden;word-break:keep-all">${inner}</body>`;
const chip = (t, bg, fg, size) => `<span style="display:inline-block;background:${bg};color:${fg};font-weight:900;font-size:${size}px;padding:${Math.round(size / 7)}px ${Math.round(size / 2)}px;border-radius:${Math.round(size / 3)}px;white-space:nowrap">${t}</span>`;
// the object cut out of the ORIGINAL picture (for the recall rounds and the final test)
function crop(u, cw, ch, pad = 1.7) {
  const [x, y, w, h] = u.d.box; const sw = Math.min(W, H * cw / ch, Math.max(w * pad, h * pad * cw / ch, 170)), shh = sw * ch / cw;
  const sx = Math.max(0, Math.min(W - sw, x + w / 2 - sw / 2)), sy = Math.max(0, Math.min(H - shh, y + h / 2 - shh / 2)), k = cw / sw;
  return `<div style="width:${cw}px;height:${ch}px;overflow:hidden;position:relative;border-radius:${Math.round(cw / 28)}px;background:#fff"><img src="file://${artOf(u.pz)}" style="position:absolute;left:${-sx * k}px;top:${-sy * k}px;width:${W * k}px;height:${H * k}px"></div>`;
}
// both pictures with their overlays. G = {w, a:[x,y], b:[x,y]}; st.rings = how many answers are circled, st.cur = the one being taught
function pictures(pz, st, G) {
  const k = G.w / W, h = G.w * 9 / 16; let over = '';
  shown(pz).slice(0, st.rings || 0).forEach((d, j) => {
    const [x, y, w, hh] = union(rects(d)), rx = Math.max(w / 2 * 1.15 + 12, 34), ry = Math.max(hh / 2 * 1.15 + 12, 34), cx = x + w / 2, cy = y + hh / 2, on = j === st.cur, c = on ? '#ffe100' : '#ff2d2d';
    over += `<div style="position:absolute;left:${(cx - rx) * k}px;top:${(cy - ry) * k}px;width:${2 * rx * k}px;height:${2 * ry * k}px;box-sizing:border-box;border:${on ? 7 : 5}px solid ${c};border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,.55),inset 0 0 0 2px rgba(0,0,0,.55)"></div>
      <div style="position:absolute;left:${Math.max(2, Math.min(G.w - 36, (cx - rx) * k - 8))}px;top:${Math.max(2, (cy - ry) * k - 8)}px;width:34px;height:34px;border-radius:50%;background:${c};color:#111;font-weight:900;font-size:24px;line-height:34px;text-align:center">${j + 1}</div>`;
  });
  if (st.hint != null && !pz.hint) over += `<div style="position:absolute;left:${(st.hint % 2) * 50}%;top:${Math.floor(st.hint / 2) * 50}%;width:50%;height:50%;box-sizing:border-box;border:6px dashed #ffe100;background:rgba(255,225,0,.10)"></div>`;
  const one = (src, [x, y], label, col) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${G.w}px;height:${h}px;border-radius:12px;overflow:hidden;box-shadow:0 0 0 3px ${col}">
    <img src="file://${src}" style="width:100%;height:100%;display:block">${over}
    <div style="position:absolute;right:8px;bottom:8px">${chip(label, col, '#111', Math.round(G.w / 26))}</div></div>`;
  return one(artOf(pz), G.a, UI.orig, '#fff') + one(pz.changed, G.b, UI.changed, '#ffe100');
}
const hintQuarter = (pz) => { const d = shown(pz).find((x) => x.hint) || shown(pz).slice().sort((a, b) => area(a) - area(b))[0]; const [x, y, w, h] = union(rects(d)); return (x + w / 2 > W / 2 ? 1 : 0) + (y + h / 2 > H / 2 ? 2 : 0); };
const hintText = (pz) => `💡 힌트: ${esc(pz.hint || UI.hintAt(UI.quarter[hintQuarter(pz)]))}`;
const barCol = (left, total) => (left <= 5 ? '#ff2d2d' : left <= total / 2 ? '#ffb020' : '#11c36a');
// the word being taught: Japanese, Hangul reading, meaning, what changed, and the tie to a phrase lesson
function wordStrip(pz, st, s) {
  const list = shown(pz), d = list[st.cur];
  if (!d) return `<div style="font-size:${46 * s}px;font-weight:900">✅ ${list.length}개 다 찾았나요?</div>
    <div style="margin-top:${14 * s}px;font-size:${34 * s}px;line-height:1.5;font-weight:700">${list.map((x, j) => `<span style="white-space:nowrap;margin-right:${22 * s}px"><b style="color:#ff6b6b">${j + 1}</b> <span lang="ja" style="${JA}">${esc(x.ja)}</span> <span style="color:#ffe100">${esc(word(x).pron)}</span></span>`).join(' ')}</div>`;
  const w = word(d), jl = [...d.ja].length;
  return `<div style="display:flex;align-items:baseline;gap:${24 * s}px;white-space:nowrap">
      <span style="align-self:center">${chip(`${st.cur + 1} / ${list.length}`, '#ff2d2d', '#fff', 30 * s)}</span>
      <span lang="ja" style="${JA};font-size:${(jl > 5 ? 66 : 88) * s}px;line-height:1.1">${esc(d.ja)}</span>
      <span style="font-weight:900;font-size:${(jl > 5 ? 50 : 62) * s}px;color:#ffe100">${esc(w.pron)}</span>${s === 1 ? `<span style="font-weight:800;font-size:46px">= ${esc(w.ko)}</span>` : ''}</div>
    ${s === 1 ? '' : `<div style="font-weight:800;font-size:${46 * s}px;margin-top:${4 * s}px">= ${esc(w.ko)}</div>`}
    <div style="margin-top:${8 * s}px;font-size:${32 * s}px;font-weight:700;opacity:.9">🔎 ${esc(d.what || WHAT[d.change])}</div>
    ${w.tie && s === 1 ? `<div style="margin-top:10px;font-size:31px;font-weight:700;background:#0f3b2a;border-left:8px solid #11a36a;border-radius:10px;padding:6px 16px;display:inline-block;white-space:nowrap">💬 <span lang="ja" style="${JA};font-weight:700">${esc(w.tie.split(' = ')[0])}</span> = ${esc(w.tie.split(' = ')[1] || '')}</div>` : ''}`;
}
// one puzzle screen. st: {left, total, hint} while counting · {rings, cur} while revealing · vertical for Shorts
function puzzleFrame(pz, qi, st) {
  const n = shown(pz).length, extra = pz.diffs.some((d) => d.bonus), V = st.vertical, counting = st.left != null;
  const find = `🔎 ${UI.find(n)}${extra ? ` <span style="opacity:.75;font-size:.8em">${UI.hidden}</span>` : ''}`;
  if (!V) return body(W, H, `
    <div style="position:absolute;left:0;right:0;top:0;height:62px;background:#111a33;display:flex;align-items:center;justify-content:space-between;padding:0 26px;font-size:32px;font-weight:900">
      <span>${P.flag} 문제 ${qi + 1} <span style="opacity:.6">/ ${NQ}</span></span><span>난이도 <span style="color:#ffe100">${stars(pz.stars)}</span></span><span>다른 곳 ${n}개</span></div>
    ${pictures(pz, st, { w: 630, a: [7, 74], b: [643, 74] })}
    ${counting ? `<div style="position:absolute;left:14px;top:432px;width:250px;text-align:center;font-size:176px;font-weight:900;line-height:1.05;letter-spacing:-.04em;color:${st.left <= 5 ? '#ff4d4d' : '#fff'}">${st.left}</div>
      <div style="position:absolute;left:14px;top:630px;width:250px;text-align:center;font-size:34px;font-weight:800;opacity:.8">초 남았어요</div>
      <div style="position:absolute;left:290px;top:456px;font-size:42px;font-weight:900">${st.left ? find : UI.timeUp}</div>
      <div style="position:absolute;left:290px;right:30px;top:534px;height:48px;border-radius:24px;background:#1c2748;overflow:hidden"><div style="width:${(st.left / st.total * 100).toFixed(2)}%;height:100%;background:${barCol(st.left, st.total)};border-radius:24px"></div></div>
      ${st.hint != null ? `<div style="position:absolute;left:290px;top:606px;font-size:40px;font-weight:900;color:#ffe100">${hintText(pz)}</div>` : `<div style="position:absolute;right:30px;top:616px;font-size:26px;font-weight:800;opacity:.55">▶ ${esc(UI.brand)}</div>`}`
    : `<div style="position:absolute;left:20px;right:20px;top:442px;height:266px;background:#111a33;border-radius:20px;padding:12px 28px;box-sizing:border-box;overflow:hidden">${wordStrip(pz, st, 1)}</div>`}`);
  return body(1080, 1920, `
    <div style="position:absolute;left:50px;right:50px;top:60px;height:200px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:58px;font-weight:900;line-height:1.25">${esc(pz.short)}</div>
    ${pictures(pz, st, { w: 960, a: [60, 270], b: [60, 824] })}
    ${counting ? `<div style="position:absolute;left:40px;top:1390px;width:260px;text-align:center;font-size:200px;font-weight:900;line-height:1.05;color:${st.left <= 3 ? '#ff4d4d' : '#fff'}">${st.left}</div>
      <div style="position:absolute;left:320px;top:1416px;font-size:50px;font-weight:900">${st.left ? find : UI.timeUp}</div>
      <div style="position:absolute;left:320px;right:40px;top:1510px;height:60px;border-radius:30px;background:#1c2748;overflow:hidden"><div style="width:${(st.left / st.total * 100).toFixed(2)}%;height:100%;background:${barCol(st.left, st.total)};border-radius:30px"></div></div>
      <div style="position:absolute;left:40px;right:40px;top:1608px;text-align:center;font-size:46px;font-weight:900;color:#ffe100">${UI.learn(n)}</div>`
    : `<div style="position:absolute;left:40px;right:40px;top:1380px;height:336px;background:#111a33;border-radius:24px;padding:12px 30px;box-sizing:border-box;overflow:hidden">${wordStrip(pz, st, 1.35)}</div>`}
    <div style="position:absolute;left:0;right:0;top:1730px;text-align:center;font-size:40px;font-weight:800;opacity:.85">${UI.full}</div>`);
}
const bigCard = (top, title, sub) => body(W, H, `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
  ${top ? `<div style="font-size:44px;font-weight:800;opacity:.8">${top}</div>` : ''}<div style="font-size:120px;font-weight:900;line-height:1.15;letter-spacing:-.03em">${title}</div>
  ${sub ? `<div style="margin-top:26px;display:flex;gap:18px">${sub.map(([t, bg, fg]) => chip(t, bg, fg || '#fff', 44)).join('')}</div>` : ''}</div>
  <div style="position:absolute;left:40px;bottom:30px;font-size:26px;font-weight:800;opacity:.6">▶ ${esc(UI.brand)}</div>`);
const puzzleTitle = (pz, qi) => bigCard(`${P.flag} ${esc(P.series || '틀린그림찾기')}`, `문제 ${qi + 1}`, [[`난이도 ${stars(pz.stars)}`, '#1c2748', '#ffe100'], [`다른 곳 ${shown(pz).length}개${pz.diffs.some((d) => d.bonus) ? ' + 숨은 1개' : ''}`, '#ff2d2d'], [`⏱ ${secondsOf(pz)}초`, '#2f6bff']]);
const introCard = () => body(W, H, `<div style="position:absolute;left:0;right:0;top:26px;text-align:center;font-size:66px;font-weight:900;line-height:1.2;letter-spacing:-.03em">${P.flag} ${bold(P.intro.title)}</div>
  ${pictures(QS[0], {}, { w: 600, a: [30, 226], b: [650, 226] })}
  <div style="position:absolute;left:0;right:0;top:596px;display:flex;justify-content:center;gap:18px">${(P.intro.chips || []).map((t, i) => chip(esc(t), ['#ff2d2d', '#2f6bff', '#11a36a'][i % 3], '#fff', 38)).join('')}</div>`);
// recall round: only the cropped object, "일본어로?" for 3 s (one image per second), then the answer with audio
const recallCard = (title, u, i, n, left) => { const w = u.w; return body(W, H, `
  <div style="position:absolute;left:0;right:0;top:0;height:62px;background:#111a33;display:flex;align-items:center;justify-content:space-between;padding:0 26px;font-size:32px;font-weight:900"><span>🧠 ${esc(title)}</span><span style="opacity:.8">${i + 1} / ${n}</span></div>
  <div style="position:absolute;left:50px;top:110px;box-shadow:0 0 0 5px #fff;border-radius:22px">${crop(u, 620, 520)}</div>
  <div style="position:absolute;left:720px;right:40px;top:110px;height:520px;display:flex;flex-direction:column;justify-content:center">
  ${left ? `<div style="font-size:84px;font-weight:900;color:#ffe100">${UI.inTarget}</div><div style="font-size:54px;font-weight:800;margin-top:14px">${esc(w.ko)}</div><div style="font-size:120px;font-weight:900;margin-top:20px">${left}</div>`
    : `<div lang="ja" style="${JA};font-size:${[...w.ja].length > 5 ? 74 : 110}px;line-height:1.15">${esc(w.ja)}</div><div style="font-size:76px;font-weight:900;color:#ffe100;margin-top:10px">${esc(w.pron)}</div><div style="font-size:52px;font-weight:800;margin-top:10px">= ${esc(w.ko)}</div>
      ${w.tie ? `<div style="margin-top:22px;font-size:30px;font-weight:700;line-height:1.4;background:#0f3b2a;border-left:8px solid #11a36a;border-radius:10px;padding:8px 16px">💬 <span lang="ja" style="${JA};font-weight:700">${esc(w.tie.split(' = ')[0])}</span><br>= ${esc(w.tie.split(' = ')[1] || '')}</div>` : ''}`}</div>`); };
// final test: every word as a grid of object crops; the lit one is asked (2 s), then answered on the right
function finalCard(cur, answered) {
  const n = WORDS.length, cols = n <= 12 ? 4 : n <= 20 ? 5 : 6, cw = Math.floor((800 - (cols - 1) * 8) / cols), rows = Math.ceil(n / cols), ch = Math.min(Math.round(cw * 0.72), Math.floor((630 - rows * 36) / rows));
  const cells = WORDS.map((w, i) => { const on = i === cur, done = i < cur || (on && answered);
    return `<div style="width:${cw}px;opacity:${on || cur < 0 ? 1 : done ? 0.75 : 0.4}"><div style="box-shadow:0 0 0 ${on ? 6 : 2}px ${on ? '#ffe100' : '#445'};border-radius:8px">${crop(w.uses[0], cw, ch)}</div>
      <div style="height:28px;line-height:28px;text-align:center;font-size:19px;font-weight:900;color:${on ? '#ffe100' : '#fff'};white-space:nowrap;overflow:hidden">${done || cur < 0 && answered ? esc(w.pron) : '?'}</div></div>`; }).join('');
  const w = WORDS[cur];
  return body(W, H, `<div style="position:absolute;left:0;right:0;top:0;height:62px;background:#111a33;display:flex;align-items:center;justify-content:space-between;padding:0 26px;font-size:32px;font-weight:900"><span>🏁 ${UI.final} · ${UI.inTarget}</span><span style="opacity:.8">${cur < 0 ? n : cur + 1} / ${n}</span></div>
    <div style="position:absolute;left:20px;top:78px;width:800px;display:flex;flex-wrap:wrap;gap:8px">${cells}</div>
    <div style="position:absolute;left:840px;right:20px;top:78px;bottom:20px;background:#111a33;border-radius:20px;padding:16px 20px;box-sizing:border-box;text-align:center">
    ${w ? `<div style="display:inline-block;box-shadow:0 0 0 4px #ffe100;border-radius:14px">${crop(w.uses[0], 380, 270)}</div>
      ${answered ? `<div lang="ja" style="${JA};font-size:${[...w.ja].length > 5 ? 56 : 84}px;line-height:1.2;margin-top:14px">${esc(w.ja)}</div><div style="font-size:58px;font-weight:900;color:#ffe100">${esc(w.pron)}</div><div style="font-size:42px;font-weight:800">= ${esc(w.ko)}</div>`
        : `<div style="font-size:70px;font-weight:900;color:#ffe100;margin-top:26px">${UI.inTarget}</div><div style="font-size:48px;font-weight:800;margin-top:8px">${esc(w.ko)}</div>`}`
      : `<div style="font-size:54px;font-weight:900;line-height:1.3;margin-top:150px">${bold(`단어 **${n}개**\n몇 개나\n기억나요?`)}</div>`}</div>`);
}
const recapCard = () => { const n = WORDS.length, cols = n > 16 ? 3 : 2, fs = n > 21 ? 27 : 30; return body(W, H, `<div style="padding:26px 44px">
  <div style="font-size:50px;font-weight:900">${bold(P.outro.title)}</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px 26px;margin-top:16px">${WORDS.map((w) => `<div style="font-size:${fs}px;line-height:1.32;white-space:nowrap;overflow:hidden"><span lang="ja" style="${JA}">${esc(w.ja)}</span> <b style="color:#ffe100">${esc(w.pron)}</b> <span style="opacity:.75">· ${esc(w.ko)}</span></div>`).join('')}</div></div>
  <div style="position:absolute;left:44px;bottom:26px;font-size:30px;font-weight:900;background:#ff2d2d;padding:8px 22px;border-radius:12px">🔔 구독하면 다음 틀린그림찾기도 받아 보세요</div>`); };

(async () => {
  // ---------- checks before building ----------
  const problems = [], warnings = [];
  QS.forEach((pz, qi) => {
    const q = `puzzle ${qi + 1}`;
    if (!fs.existsSync(artOf(pz))) return problems.push(`${q}: picture ${pz.art}.jpg is missing`);
    if (sh(`ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "${artOf(pz)}"`).trim() !== `${W},${H}`) problems.push(`${q}: picture is not ${W}x${H}`);
    if (!(pz.stars >= 1 && pz.stars <= 5)) problems.push(`${q}: stars must be 1–5`);
    if (qi && pz.stars < QS[qi - 1].stars) problems.push(`${q}: puzzles must go from easy to hard (★${QS[qi - 1].stars} → ★${pz.stars})`);
    if (shown(pz).length < 3 || shown(pz).length > 5) problems.push(`${q}: needs 3–5 differences (has ${shown(pz).length})`);
    const sug = suggestStar(pz); if (Math.abs(sug - pz.stars) > 1) warnings.push(`${q}: ★${pz.stars} by hand but the data suggests ★${sug}`);
    pz.diffs.forEach((d, j) => {
      const id = `${q} #${j + 1} ${d.ja}`, w = P.words[d.ja];
      if (!w || !w.pron || !w.ko) problems.push(`${id}: no entry (pron, ko) in "words"`);
      if (!WHAT[d.change]) return problems.push(`${id}: unknown change "${d.change}"`);
      if (!Array.isArray(d.box) || d.box.length !== 4) return problems.push(`${id}: box [x,y,w,h] is missing`);
      for (const [x, y, ww, hh] of [d.box, ...rects(d)]) if (x < 0 || y < 0 || ww < 8 || hh < 8 || x + ww > W || y + hh > H) problems.push(`${id}: box [${[x, y, ww, hh].map(Math.round)}] is outside the picture`);
      if (['remove', 'shrink', 'move'].includes(d.change) && !d.from) problems.push(`${id}: "${d.change}" needs from:[x,y] (a plain background area to copy)`);
      if (['copy', 'move'].includes(d.change) && !d.to) problems.push(`${id}: "${d.change}" needs to:[x,y]`);
      if (d.from && (d.from[0] < 0 || d.from[1] < 0 || d.from[0] + d.box[2] > W || d.from[1] + d.box[3] > H)) problems.push(`${id}: the "from" patch is outside the picture`);
      if (d.poly && d.poly.some(([a, b]) => a < d.box[0] - 1 || b < d.box[1] - 1 || a > d.box[0] + d.box[2] + 1 || b > d.box[1] + d.box[3] + 1)) problems.push(`${id}: poly leaves its box`);
      pz.diffs.slice(0, j).forEach((e) => { for (const a of rects(d)) for (const b of rects(e)) if (a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]) problems.push(`${id}: overlaps ${e.ja}`); });
    });
  });
  const episode = [];   // whole-episode rules (not checked by --preview, which is used while the episode is still being written)
  const bonus = QS.flatMap((pz, qi) => pz.diffs.filter((d) => d.bonus).map(() => qi));
  if (bonus.length !== 1 || bonus[0] !== NQ - 1) episode.push(`exactly one bonus difference is needed, on the last puzzle (found ${bonus.length}${bonus.length ? ' on puzzle ' + bonus.map((x) => x + 1) : ''})`);
  const repeated = WORDS.filter((w) => new Set(w.uses.map((u) => u.qi)).size >= 2);
  if (repeated.length < 3) episode.push(`only ${repeated.length} word(s) come back in a second puzzle (spaced repetition needs at least 3)`);
  if (!flag('preview')) problems.push(...episode);
  if (!P.checkedOn) problems.push('checkedOn is missing');
  if (QS.filter((pz) => pz.short).length !== 3) warnings.push(`${QS.filter((pz) => pz.short).length} puzzles have a "short" hook (3 expected)`);
  if (problems.length) { console.log('QA FAIL (before build)\n' + problems.map((x) => '  ✖ ' + x).join('\n')); process.exit(1); }

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const render = async (html, w, h, out) => { const o = out || tmp('png'), f = o.replace(/\.png$/, '.html'); fs.writeFileSync(f, `<!doctype html><meta charset="utf-8">${html}`);
    await page.setViewportSize({ width: w, height: h }); await page.goto(`file://${f}`); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: o }); if (out) fs.rmSync(f); return o; };

  // ---------- changed pictures + picture QA (differs inside every box, identical outside) ----------
  const b64 = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  for (const [qi, pz] of QS.entries()) {
    const orig = await render(`<body style="margin:0"><img src="file://${artOf(pz)}" style="display:block;width:${W}px;height:${H}px">`, W, H);
    pz.changed = await render(changedHtml(pz), W, H);
    await page.goto('about:blank');
    const r = await page.evaluate(async ({ a, b, regs, W, H, M }) => {
      const px = async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, W, H).data; };
      const A = await px(a), B = await px(b), own = new Int16Array(W * H).fill(-1), inside = regs.map(() => 0); let outside = 0;
      regs.forEach((rs, k) => rs.forEach(([x, y, w, h]) => { for (let Y = Math.max(0, Math.floor(y - M)); Y < Math.min(H, y + h + M); Y++) for (let X = Math.max(0, Math.floor(x - M)); X < Math.min(W, x + w + M); X++) own[Y * W + X] = k; }));
      for (let i = 0; i < W * H; i++) { const d = Math.abs(A[i * 4] - B[i * 4]) + Math.abs(A[i * 4 + 1] - B[i * 4 + 1]) + Math.abs(A[i * 4 + 2] - B[i * 4 + 2]); if (d > 45) { if (own[i] < 0) outside++; else inside[own[i]]++; } }
      return { inside, outside };
    }, { a: b64(orig), b: b64(pz.changed), regs: pz.diffs.map(rects), W, H, M: 6 });
    pz.diffs.forEach((d, j) => { d.px = r.inside[j]; if (d.px < Math.max(60, 0.03 * area(d))) problems.push(`puzzle ${qi + 1} #${j + 1} ${d.ja}: the change is hardly visible (${d.px} changed pixels in ${Math.round(area(d))})`); });
    if (r.outside > 25) problems.push(`puzzle ${qi + 1}: ${r.outside} pixels differ outside the boxes`);
    if (flag('preview')) {   // author's view: the answer screen and a zoomed before/after pair per difference
      const dir = path.join(OUT, 'preview'); fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(pz.changed, path.join(dir, `q${qi + 1}.changed.png`));
      await render(puzzleFrame({ ...pz, diffs: pz.diffs.map((d) => ({ ...d, bonus: false })) }, qi, { rings: 9, cur: -1 }), W, H, path.join(dir, `q${qi + 1}.answers.png`));
      const zoom = (src, [x, y, w, h]) => { const p = 40, k = Math.min(300 / (h + 2 * p), 400 / (w + 2 * p), 4); return `<div style="display:inline-block;width:${(w + 2 * p) * k}px;height:${(h + 2 * p) * k}px;overflow:hidden;position:relative;margin:4px"><img src="file://${src}" style="position:absolute;left:${-(x - p) * k}px;top:${-(y - p) * k}px;width:${W * k}px"></div>`; };
      await render(`<body style="margin:0;background:#888;font:bold 16px sans-serif;width:1700px">${pz.diffs.map((d, j) => `<div style="display:inline-block;margin:4px;background:#fff;vertical-align:top"><div>${j + 1} ${esc(d.ja)} ${d.change} px=${d.px}</div>${zoom(artOf(pz), union([d.box, ...rects(d)]))}${zoom(pz.changed, union([d.box, ...rects(d)]))}</div>`).join('')}`, 1700, 1080, path.join(dir, `q${qi + 1}.zoom.png`));
      console.log(`  q${qi + 1} ★${pz.stars} (suggest ★${suggestStar(pz)}) ${pz.diffs.map((d) => `${d.ja}:${d.change}:${d.px}`).join(' ')}`);
    }
  }
  if (flag('preview')) { await browser.close(); fs.rmSync(TMP, { recursive: true, force: true }); console.log(`PREVIEW ${problems.length ? 'FAIL' : 'ok'} → ${path.join(OUT, 'preview')}`); [...problems.map((x) => '  ✖ ' + x), ...warnings.map((x) => '  ⚠ ' + x)].forEach((x) => console.log(x)); process.exit(problems.length ? 1 : 0); }

  const shortQs = flag('no-shorts') ? [] : QS.map((pz, qi) => [pz, qi]).filter(([pz]) => pz.short);
  await prepareKo([P.intro.say, P.outro.say, UI.recallSay, UI.finalSay, UI.bonusSay, ...QS.map((pz, qi) => UI.say(qi, pz)), ...shortQs.flatMap(([pz]) => [pz.short, UI.shortEnd])]);
  TICK = beep(880, 0.07, 0.10, 1); DING = beep(520, 0.45, 0.14, 1);
  const frame = (pz, qi, st) => render(puzzleFrame(pz, qi, st), st.vertical ? 1080 : W, st.vertical ? 1920 : H);
  // countdown: one image per second over silence; a soft tick in the last `ticks` seconds; the hint appears at half time
  async function countdown(items, pz, qi, total, vertical) {
    const ticks = vertical ? 3 : 5;
    for (let s = total; s >= 1; s--) items.push({ img: await frame(pz, qi, { left: s, total, hint: !vertical && s <= total / 2 ? hintQuarter(pz) : null, vertical }), wav: s <= ticks ? TICK : silence(1) });
    items.push({ img: await frame(pz, qi, { left: 0, total, vertical }), wav: DING });
  }
  // reveal: circles appear one by one on both pictures; the word is heard twice (normal, then slow)
  async function reveal(items, pz, qi, vertical, twice = true) {
    for (const [j, d] of shown(pz).entries()) {
      const F = await frame(pz, qi, { rings: j + 1, cur: j, vertical });
      items.push({ img: F, wav: await target(d.ja) }, { img: F, wav: silence(0.5) });
      if (twice) items.push({ img: F, wav: await target(d.ja, true) }, { img: F, wav: silence(0.7) });
    }
  }

  // ---------- main video timeline: [{img, wav}] ----------
  const tl = []; const chapters = []; const at = () => tl.reduce((a, x) => a + dur(x.wav), 0);
  const push = (img, w) => tl.push({ img, wav: w });
  const quizWord = async (title, u, i, n) => { for (let s = 3; s >= 1; s--) push(await render(recallCard(title, u, i, n, s), W, H), silence(1)); const A = await render(recallCard(title, u, i, n, 0), W, H); push(A, await target(u.w.ja)); push(A, silence(0.9)); };
  const intro = await render(introCard(), W, H); chapters.push({ t: 0, label: UI.start }); push(intro, ko(P.intro.say)); push(intro, silence(0.4));
  let round = 0;
  for (const [qi, pz] of QS.entries()) {
    const lab = `문제 ${qi + 1} · ${'★'.repeat(pz.stars)}`;
    if (qi === 0) chapters[0].label = lab; else chapters.push({ t: at(), label: lab });   // the short intro belongs to the first chapter
    const T = await render(puzzleTitle(pz, qi), W, H); push(T, ko(UI.say(qi, pz))); push(T, silence(0.6));
    await countdown(tl, pz, qi, secondsOf(pz));
    await reveal(tl, pz, qi);
    push(await frame(pz, qi, { rings: 9, cur: -1 }), silence(1.6));
    if (pz.diffs.some((d) => d.bonus)) { const B = await render(bigCard('🎁 보너스', bold(UI.bonusTitle), [['찾으면 댓글에 적어 주세요', '#2f6bff']]), W, H); push(B, ko(UI.bonusSay)); push(B, silence(0.8)); }
    if ((qi + 1) % 3 === 0) {   // recall round: the words first met in the last three puzzles (at most 6)
      const rank = (w) => (new Set(w.uses.map((u) => u.qi)).size > 1 ? 0 : w.tie ? 1 : 2);   // words that come back and words tied to a phrase first
      const list = WORDS.filter((w) => w.uses[0].qi > qi - 3 && w.uses[0].qi <= qi).sort((a, b) => rank(a) - rank(b)).slice(0, P.recallMax || 6); if (!list.length) continue;
      const title = UI.recall(++round); chapters.push({ t: at(), label: title });
      const S = await render(bigCard('🧠', esc(title), [[`그림만 보고 · ${UI.inTarget} · 3초`, '#7a3cff']]), W, H); push(S, ko(UI.recallSay)); push(S, silence(0.4));
      for (const [i, w] of list.entries()) await quizWord(title, { ...w.uses[0], w }, i, list.length);
    }
  }
  chapters.push({ t: at(), label: `${UI.final} · ${UI.recap}` });   // final test: each crop lit for 2 s, then answered
  const F0 = await render(finalCard(-1, false), W, H); push(F0, ko(UI.finalSay)); push(F0, silence(0.4));
  for (const [i, w] of WORDS.entries()) { push(await render(finalCard(i, false), W, H), silence(2)); const A = await render(finalCard(i, true), W, H); push(A, await target(w.ja)); push(A, silence(0.8)); }
  const recap = await render(recapCard(), W, H); push(recap, ko(P.outro.say)); push(recap, silence(1.5));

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
  const m = await build(tl, main, P.id);
  // QA: picture and voice line up, every word was spoken, chapters and length are sensible
  if (Math.abs(m.sum - m.voice) > 0.15) problems.push(`audio parts add up to ${m.sum.toFixed(2)} s but the joined voice is ${m.voice.toFixed(2)} s`);
  if (Math.abs(m.video - m.voice) > 0.3) problems.push(`video ${m.video.toFixed(2)} s vs voice ${m.voice.toFixed(2)} s`);
  for (const w of WORDS) if (dur(jaCache[w.ja]) < 0.4) problems.push(`"${w.ja}" audio is too short (${dur(jaCache[w.ja]).toFixed(2)} s)`);
  if (m.video < 480 || m.video > 900) problems.push(`video is ${Math.round(m.video)} s (must be 8–15 min)`);
  for (let i = 1; i < chapters.length; i++) if (chapters[i].t - chapters[i - 1].t < 10) problems.push(`chapter "${chapters[i - 1].label}" is shorter than 10 s (YouTube ignores chapters then)`);

  let thumb = null;   // thumbnail picture: original over changed copy of the first puzzle (the viewer can already start looking)
  const thumbShot = await render(`<body style="margin:0;background:#111">${[artOf(QS[0]), QS[0].changed].map((f) => `<img src="file://${f}" style="display:block;width:1280px;height:560px;object-fit:cover">`).join('')}</body>`, 1280, 1120);
  try { const { thumbnail } = require('./thumbnail'); thumb = await thumbnail({ flag: P.flag, lang: LANG, year: P.checkedOn.slice(0, 4), shot: thumbShot, lines: P.thumb, brand: UI.brand }, path.join(OUT, `${P.id}.png`)); } catch (e) { console.log('  thumbnail skipped:', e.message.split('\n')[0]); }

  // Shorts: one puzzle each, pictures stacked: hook → 10–12 s countdown → answers with words → pointer to the full video
  const shorts = [];
  for (const [pz, qi] of shortQs) {
    const items = [], total = shortSeconds(pz), F = await frame(pz, qi, { left: total, total, vertical: true });
    items.push({ img: F, wav: ko(pz.short) }, { img: F, wav: silence(0.3) });
    await countdown(items, pz, qi, total, true); await reveal(items, pz, qi, true, shown(pz).length <= 4);
    const E = await frame(pz, qi, { rings: 9, cur: -1, vertical: true }); items.push({ img: E, wav: ko(UI.shortEnd) }, { img: E, wav: silence(0.8) });
    const f = path.join(OUT, `${P.id}.short${qi + 1}.mp4`); const r = await build(items, f, `${P.id}-s${qi}`);
    if (r.video >= 59) { problems.push(`short ${qi + 1} is ${r.video.toFixed(1)} s (must be under 59 s)`); continue; }
    shorts.push({ file: f, pz, qi, seconds: Math.round(r.video) }); console.log(`  short ${qi + 1}: ${Math.round(r.video)} s`);
  }
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  const qa = { ok: !problems.length, problems, warnings, seconds: Math.round(m.video), puzzles: NQ, differences: QS.reduce((a, pz) => a + shown(pz).length, 0), words: WORDS.length, repeatedWords: repeated.map((w) => w.ja),
    stars: QS.map((pz) => ({ stars: pz.stars, suggested: suggestStar(pz), seconds: secondsOf(pz), changedPixels: pz.diffs.map((d) => d.px) })), shorts: shorts.map((s) => s.seconds), voiceFallback: fellBack };
  fs.writeFileSync(path.join(OUT, `${P.id}.qa.json`), JSON.stringify(qa, null, 1));
  console.log(`QA ${qa.ok ? 'PASS' : 'FAIL'} — ${NQ} puzzles, ${qa.differences} differences + 1 bonus, ${WORDS.length} words, ${Math.round(m.video)} s, ${shorts.length} shorts`);
  problems.forEach((x) => console.log('  ✖ ' + x)); warnings.forEach((x) => console.log('  ⚠ ' + x));
  console.log(`✔ ${main}`);

  // ---------- metadata + upload (PRIVATE unless scheduled with --date; publishing needs the owner's OK) ----------
  const { subLine, localToIso } = require('./metadata');
  const PROD = path.join(ROOT, 'plan', 'produced.json'), produced = fs.existsSync(PROD) ? JSON.parse(fs.readFileSync(PROD, 'utf8')) : {};
  const related = (P.related || []).map((id) => [id, cfg.comicMains?.[id] || produced[`phrases:${id}`]?.url]).filter(([, u]) => u);   // same lookup as phrases.js (mainOf)
  const tags = P.hashtags.map((h) => `#${h}`).join(' ');
  const description = [
    P.lead, '',
    ...(() => { const fn = require('./funnel')(cfg, produced, P.id, P.channel, LANG); return fn ? [fn.line, ''] : []; })(),
    UI.wordsHead, ...WORDS.map((w, i) => `${i + 1}. ${w.ja}  ${w.pron} — ${w.ko}`), '',
    ...(related.length ? ['▶ 이 단어로 말해 보기 (만화 회화)', ...related.map(([, u]) => u), ''] : []),
    UI.chapters, ...chapters.map((c) => `${mmss(c.t)} ${c.label}`), '',
    UI.ask, subLine(cfg, P.channel, LANG), UI.aiNote, '', tags,
  ].filter((x) => x !== null).join('\n').slice(0, 4900);
  fs.writeFileSync(path.join(OUT, `${P.id}.description.txt`), description);
  if (!flag('upload')) { if (!qa.ok) process.exit(1); return; }
  if (!qa.ok) { console.log('not uploading: QA failed'); process.exit(1); }
  const { upload } = require('./upload');
  const guard = { expectChannel: cfg.channelIds?.[P.channel] || null };
  let pubAt = null;
  if (DATE) {
    const win = cfg.publishWindow?.[LANG] || cfg.publishWindow?.default || { from: 6, to: 10 };
    const seed = [...`${DATE}|spot|${P.id}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7); const mod = win.from * 60 + (seed % ((win.to - win.from) * 60));
    pubAt = Math.max(Date.parse(localToIso(DATE, Math.floor(mod / 60), cfg.timezone?.[LANG] || 'Asia/Seoul', mod % 60)), Date.now() + 30 * 60000);
  }
  const opts = { review: !DATE, ...guard }, when = (k) => (DATE ? { publishAt: new Date(pubAt + k * 90 * 60000).toISOString() } : {});
  // --main-url <url>: the main video is already up — upload only the Shorts (optionally --short-limit N / --short-skip N to spread them over days)
  const up = opt('main-url') ? { url: opt('main-url') } : await upload(P.channel, { title: P.title.slice(0, 100), description, tags: P.tags, categoryId: '19', defaultLanguage: LANG, ...when(0) }, main, thumb, opts);
  console.log(`✔ main (${DATE ? 'scheduled ' + new Date(pubAt).toISOString() : 'private'}) ${up.url}`);
  const res = { main: up.url, shorts: [] };
  const skipN = +(opt('short-skip') || 0), limN = +(opt('short-limit') || 99);
  for (const [k, s] of shorts.entries()) {
    if (k < skipN || k >= skipN + limN) continue;
    const t = `${s.pz.short} #Shorts`.slice(0, 100);
    const fn = require('./funnel')(cfg, produced, P.id, P.channel, LANG);   // Short → the long tutorial that earns (config.shortFunnel)
    const d = [fn ? fn.line : null, `▶ 전체 ${NQ}문제: ${up.url}`, '', ...shown(s.pz).map((x) => `${x.ja}  ${word(x).pron} — ${word(x).ko}`), '', subLine(cfg, P.channel, LANG), '', tags].filter(Boolean).join('\n');
    const u = await upload(P.channel, { title: t, description: d, tags: P.tags, categoryId: '19', defaultLanguage: LANG, ...when(k + 1) }, s.file, null, opts);
    console.log(`✔ short (${DATE ? 'scheduled' : 'private'}) ${u.url}  ${t}`); res.shorts.push(u.url);
    if (DATE && /youtu\.be\//.test(u.url) && /youtu\.be\//.test(up.url)) {   // Short → main, so the Mac helper can set the related-video link (same file as phrases.js)
      const SH = path.join(ROOT, 'plan', 'shorts.json'); const map = fs.existsSync(SH) ? JSON.parse(fs.readFileSync(SH, 'utf8')) : {};
      map[u.url.split('youtu.be/')[1]] = { main: fn ? fn.id : up.url.split('youtu.be/')[1], ...(fn ? { phraseMain: up.url.split('youtu.be/')[1], funnel: fn.form } : {}), channel: P.channel, lang: LANG, form: `spot:${P.id}`, idx: s.qi, date: DATE }; fs.writeFileSync(SH, JSON.stringify(map, null, 1));
    }
  }
  fs.writeFileSync(path.join(OUT, `${P.id}.upload.json`), JSON.stringify(res, null, 1));
})().catch((e) => { console.error(e.stderr?.toString?.() || e); process.exit(1); });
