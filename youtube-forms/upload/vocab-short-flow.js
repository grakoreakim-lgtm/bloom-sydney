// The "short" flow of vocab-comic.js (--flow short, 2026-12-25): one tight ~4 min pass over a unit.
//   1 hook      the unit's "which word?" question (<ID>.hook.json), answered within 8 s
//   2 story     every panel once: bubble + mixed-voice line → 1.2 s guess beat → word + meaning box with the word clip
//   3 exam      four practice sentences (own sentences, not past papers): read once, then again with the translation on screen
//   4 recall    picture + word → short pause → meaning + word clip
//   5 end card  word count + next unit
// Nothing here belongs to one unit. Exam texts: <ID>.exam.json { unit, lines: [{ word, panel, skill, en, ko }] }, optional "topic" (short
// topic for title and thumbnail, else the unit title), "title" and "thumb_panel". Clips: audio/exam/E1-E4.mp3 (vocab/exam_audio.py).
const fs = require('fs');
const path = require('path');

const GUESS = 1.2;                 // seconds of "what could it mean?" before the meaning box
const HOOK_MAX = 8, END_SEC = 5.5;
const TITLE_MAX = 45;
const LEN = [225, 300];            // wanted length of the whole video, seconds
const clipOf = (i) => `audio/exam/E${i + 1}.mp3`;

function readExam(unitDir, id) {
  const f = path.join(unitDir, `${id}.exam.json`);
  if (!fs.existsSync(f)) return { missing: `${id}.exam.json is missing (--flow short)` };
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return { missing: `${id}.exam.json: ${e.message}` }; }
}
const examName = (S, U) => S.sfExamName?.[U.series] || '';
const STD = require('./vocab-standard'), isKo = (U) => !U.title_ko || U.title_local === U.title_ko;   // Korean viewers' version
const topicOf = (EXAM, U) => EXAM?.topic || (isKo(U) ? STD.topic(U.series, U.unit, U.title_local) : U.title_local);
function titleOf({ EXAM, U, T, S }) {
  if (EXAM.title) return EXAM.title;
  if (isKo(U)) return STD.titleOf(U.series, U.unit, topicOf(EXAM, U));
  const v = { exam: examName(S, U), topic: topicOf(EXAM, U), n: U.words.length }, long = T('sfTitle', v);
  return long.length <= TITLE_MAX ? long : T('sfTitleShort', v);
}

const NU = require('./vocab-nuance');
function check({ EXAM, U, ID, UNIT, LANG, wordOf, reOf }) {
  if (EXAM.missing) return [EXAM.missing];
  const bad = [], L = EXAM.lines || [], has = (f) => fs.existsSync(path.join(UNIT, f)), panels = new Set(U.panels.map((p) => p.panel));
  if (EXAM.unit !== ID) bad.push(`exam: "unit" is ${EXAM.unit}, expected ${ID}`);
  if (L.length !== 4) bad.push(`exam: ${L.length} lines, expected 4`);
  let said = {}; try { said = JSON.parse(fs.readFileSync(path.join(UNIT, 'audio/exam/lines.json'), 'utf8')); } catch { bad.push('exam: audio/exam/lines.json is missing (run vocab/exam_audio.py)'); }
  L.forEach((l, i) => { const k = `exam E${i + 1} (${l.word})`, n = (l.en || '').split(/\s+/).filter(Boolean).length;
    if (!wordOf[l.word]) bad.push(`${k}: not a word of the unit`);
    else if (!reOf(l.word).test(l.en || '')) bad.push(`${k}: the sentence does not contain the word`);
    if (!panels.has(l.panel)) bad.push(`${k}: panel ${l.panel} does not exist`);
    if (n < 8 || n > 16) bad.push(`${k}: ${n} words (8-16)`);
    if (!l.ko || l.ko.length > 40) bad.push(`${k}: translation missing or longer than 40 characters`);
    if (!/^(Writing Task [12]|Speaking Part [123])$/.test(l.skill || '')) bad.push(`${k}: skill "${l.skill}"`);
    if (!has(clipOf(i))) bad.push(`${k}: ${clipOf(i)} is missing (run vocab/exam_audio.py)`);
    else if (said[`E${i + 1}`]?.text !== l.en) bad.push(`${k}: ${clipOf(i)} was made for another sentence (run vocab/exam_audio.py again)`); });
  if (EXAM.thumb_panel && !panels.has(EXAM.thumb_panel)) bad.push(`exam: thumb_panel ${EXAM.thumb_panel} does not exist`);
  let H = null; try { H = JSON.parse(fs.readFileSync(path.join(UNIT, `${ID}.hook.json`), 'utf8'))[LANG]; } catch { /* reported below */ }
  if (!H) bad.push(`${ID}.hook.json has no "${LANG}" question (--flow short opens with it)`);
  else { if (!panels.has(H.panel)) bad.push(`hook: panel ${H.panel} does not exist`);
    if (H.cards?.length !== 2) bad.push('hook: two cards expected');
    (H.cards || []).forEach((c) => { if (!wordOf[c.word] && !H.audio?.[c.word]) bad.push(`hook: no audio for "${c.word}"`); }); }
  return bad;
}
const warn = (length) => (length < LEN[0] || length > LEN[1] ? [`video is ${length.toFixed(0)} s, wanted ${LEN[0]}-${LEN[1]} s`] : []);

async function build(c) {
  const { EXAM, HOOKX, U, T, INK, YEL, OPEN, END, wordOf, scene, now, chapters, render, renderGloss, page0, bubble, say, hi, chip, shade, esc, arr, pic, aud, dur, wa, panelOf, sentenceVoice, shuffled, progress } = c;
  const N = c.NUANCE, col = c.SERIES_COLOR[U.series] || YEL, n = U.words.length, total = U.panels.length;
  // two speakers: two bubbles of the same height side by side, inside the screen and not touching (say() in vocab-comic.js lets them
  // overlap in the middle and run past the right edge), each tail on its speaker's side of the picture
  const pair = (htmls) => `<div style="position:absolute;left:36px;right:36px;top:34px;display:flex;align-items:stretch;gap:28px">${htmls.map((h, i) => `<div style="position:relative;flex:1 1 0;min-width:0;background:#fff;border:7px solid ${INK};border-radius:46px;padding:18px 30px 22px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:${Math.max(...htmls.map((x) => x.replace(/<[^>]+>/g, '').length)) > 46 ? 40 : 46}px;line-height:1.34;box-shadow:0 10px 0 rgba(29,36,51,.22)"><div style="text-wrap:balance">${h}</div>
    <div style="position:absolute;left:calc(${i ? 74 : 58}% - 30px);bottom:-46px;width:0;height:0;border-left:30px solid transparent;border-right:30px solid transparent;border-top:46px solid ${INK}"></div>
    <div style="position:absolute;left:calc(${i ? 74 : 58}% - 20px);bottom:-30px;width:0;height:0;border-left:20px solid transparent;border-right:20px solid transparent;border-top:32px solid #fff"></div></div>`).join('')}</div>`;
  const speak = (htmls, pos) => (htmls.length === 2 && pos.length === 2 && pos[0] !== pos[1] ? pair(htmls) : say(htmls, pos));
  const card = (head, sub) => page0(`${shade(0.92)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center">
    <div style="font-size:120px">${esc(head)}</div><div style="font-size:56px;margin-top:22px;font-weight:700;color:${YEL}">${esc(sub)}</div></div>`);

  // ---------- 1 hook ----------
  chapters.push({ t: 0, label: T('sfStory') });
  if (N) await NU.hook(N, c);
  else { const hp = panelOf(HOOKX.panel), wf = (w) => (HOOKX.audio?.[w] ? { f: aud(HOOKX.audio[w]), d: dur(aud(HOOKX.audio[w])) } : wa(w));
    const cards = [...HOOKX.cards].sort((a, b) => HOOKX.ask.indexOf(a.word) - HOOKX.ask.indexOf(b.word));   // same order as the question
    const big = Math.max(...cards.map((x) => x.word.length)) > 12 ? 84 : 112;
    const box = (x, done) => { const on = done && x.word === HOOKX.answer;
      return `<div style="background:${on ? YEL : '#fff'};color:${INK};border:8px solid ${INK};border-radius:40px;padding:12px 54px 18px;text-align:center;box-shadow:0 10px 0 rgba(29,36,51,.3)">
        <div style="font-size:${big}px;line-height:1.15">${esc(x.word)}</div><div style="position:relative;font-size:54px;line-height:1.3"><span style="${done ? '' : 'visibility:hidden'}">${on ? '✔ ' : ''}${esc(x.meaning)}</span>${done ? '' : '<span style="position:absolute;inset:0;color:#8a93a8">?</span>'}</div></div>`; };
    const view = (done) => page0(`${bubble(esc(HOOKX.line), arr(hp.speaker_position)[0])}<div style="position:absolute;left:0;right:0;bottom:${done ? 128 : 60}px;display:flex;justify-content:center;align-items:stretch;gap:60px">${cards.map((x) => box(x, done)).join('')}</div>
      ${done ? `<div style="position:absolute;left:0;right:0;bottom:30px;text-align:center"><span style="background:${INK};color:#fff;font-size:46px;padding:8px 40px;border-radius:999px">${esc(HOOKX.more)}</span></div>` : ''}`);
    const sounds = []; let t = 0.5; for (const x of cards) { const a = wf(x.word); sounds.push({ f: a.f, at: t }); t += a.d + 0.3; }
    const ans = wf(HOOKX.answer), dA = Math.min(HOOK_MAX - 2.8, Math.max(4.6, t + 0.9)), dB = Math.min(HOOK_MAX - dA, Math.max(3.2, 0.3 + ans.d + 1.6));
    sounds.push({ f: ans.f, at: dA + 0.3 });
    scene(pic(hp.image), [{ ov: await render(view(false)), d: dA, cc: `${HOOKX.line} ${HOOKX.ask}` }, { ov: await render(view(true)), d: dB, cc: `${cards.map((x) => `${x.word} = ${x.meaning}`).join(' / ')} — ${HOOKX.more}` }], sounds); }

  // ---------- 2 story, once ----------
  // the guess tag sits where the meaning box appears (bottom right): the eye stays there and nobody's face is covered
  const guess = () => `<div style="position:absolute;right:40px;bottom:44px;background:${INK};color:#fff;font-size:56px;padding:12px 40px;border-radius:999px">🤔 ${esc(T('guess'))}</div>`;
  const gloss = (ws) => `<div id="gloss" style="position:absolute;right:40px;bottom:44px;background:rgba(255,255,255,0.86);border:2px solid rgba(255,255,255,0.95);border-radius:26px;padding:14px 34px;box-shadow:0 6px 20px rgba(16,22,38,.16)">${ws.map((w) => `<div style="font-size:60px;line-height:1.36;white-space:nowrap;display:flex;align-items:center;gap:20px"><span style="color:${INK}">${esc(w.word)}</span><span style="font-size:52px;color:#3b4560">${esc(w.meaning)}</span></div>${N ? `<div style="font-size:44px;line-height:1.3;color:#b3261e;margin-bottom:8px;white-space:nowrap">👉 ${esc(N.uses[w.word])}</div>` : ''}`).join('')}</div>`;
  for (const [k, p] of U.panels.entries()) {
    progress(k / total * 0.55);
    const lines = arr(p.step1), sv = await sentenceVoice(p); if (!sv) throw new Error(`panel ${p.panel}: no mixed line voice (audio/<lang>/Pnn.mp3)`);
    const b = speak(lines.map((l) => hi(l, p.target_words)), arr(p.speaker_position)) + chip(T('sfStory'), k + 1, total), ws = p.target_words.map((x) => wordOf[x]);
    const sounds = [{ f: sv.f, at: 0.35 }], dA = 0.35 + sv.d + 0.25; let t = dA + GUESS + 0.2;
    ws.forEach((x) => { const a = wa(x.word); sounds.push({ f: a.f, at: t }); t += a.d + 0.35; });
    const G = await renderGloss(page0(b + gloss(ws)));
    scene(pic(p.image), [{ ov: await render(page0(b)), d: dA, cc: lines.join(' ') }, { ov: await render(page0(b + guess())), d: GUESS, cc: T('guess') },
      { ov: G.ov, blur: G.blur, d: Math.max(N ? 2.2 + 0.7 * ws.length : 2.0, t - dA - GUESS + 0.35), cc: ws.map((x) => `${x.word} = ${x.meaning}${N ? ` (${N.uses[x.word]})` : ''}`).join(' / ') }], sounds);
  }

  // ---------- 3 exam sentences ----------
  const X = EXAM.lines;
  progress(null); chapters.push({ t: now(), label: T('sfExam') });
  scene(OPEN, [{ ov: await render(card(T('sfExam'), T('sfExamSub', { n: X.length }))), d: 1.9, cc: `${T('sfExam')} — ${T('sfExamSub', { n: X.length })}` }]);
  for (const [i, x] of X.entries()) {
    progress(0.55 + i / X.length * 0.22);
    const w = wordOf[x.word], img = pic(panelOf(x.panel).image), a = wa(x.word), s = { f: aud(clipOf(i)), d: dur(aud(clipOf(i))) };
    const view = (tr) => page0(`<div style="position:absolute;inset:0;background:linear-gradient(#1b2540,#0f1526)"></div>
      <div style="position:absolute;left:80px;top:44px;color:#fff;font-size:46px;display:flex;align-items:center;gap:22px">${esc(T('sfExam'))} <span style="color:${YEL}">${i + 1}/${X.length}</span></div>
      <div style="position:absolute;right:80px;top:36px;background:${col};color:${INK};font-size:44px;padding:8px 32px;border-radius:999px">${esc(x.skill)} ${esc(T('sfExamTag'))}</div>
      <div style="position:absolute;left:80px;top:136px;width:752px;height:423px;border-radius:30px;border:6px solid #fff;overflow:hidden"><img src="file://${img}" style="width:100%;height:100%;object-fit:cover"></div>
      <div style="position:absolute;left:890px;right:80px;top:136px;height:435px;display:flex;flex-direction:column;justify-content:center;color:#fff">
        <div style="font-size:${x.word.length > 14 ? 104 : x.word.length > 11 ? 132 : 150}px;line-height:1.15">${esc(x.word)}</div><div style="font-size:72px;line-height:1.3;color:${YEL};margin-top:12px">${esc(w.meaning)}</div></div>
      <div style="position:absolute;left:80px;right:80px;top:606px;height:414px;background:#fff;border-radius:36px;display:flex;flex-direction:column;justify-content:center;padding:0 60px;color:${INK}">
        <div style="font-size:${x.en.length > 95 ? 62 : 70}px;line-height:1.32;word-break:normal">${hi(x.en, [x.word], true)}</div>
        <div style="font-size:52px;line-height:1.35;margin-top:24px;color:#3b4560;${tr ? '' : 'visibility:hidden'}">${esc(x.ko)}</div></div>`);
    const t1 = 0.4 + a.d + 0.35, dA = t1 + s.d + 0.4, dB = 0.9 + s.d + 1.0;
    scene(img, [{ ov: await render(view(false)), d: dA, cc: x.en }, { ov: await render(view(true)), d: dB, cc: x.ko }], [{ f: a.f, at: 0.4 }, { f: s.f, at: t1 }, { f: s.f, at: dA + 0.9 }]);
  }

  // ---------- 4 quick recall ----------
  progress(null); chapters.push({ t: now(), label: T('sfRecall') });
  scene(OPEN, [{ ov: await render(card(T('sfRecall'), T('sfRecallSub'))), d: 1.7, cc: `${T('sfRecall')} — ${T('sfRecallSub')}` }]);
  const pill = (w, i, show) => page0(`<div style="position:absolute;left:0;right:0;top:30px;text-align:center"><span style="display:inline-flex;align-items:center;gap:34px;background:#fff;border:7px solid ${INK};border-radius:40px;padding:10px 54px;box-shadow:0 10px 0 rgba(29,36,51,.22);white-space:nowrap"><span style="font-size:${w.word.length + w.meaning.length > 26 ? 88 : 116}px;line-height:1.2">${esc(w.word)}</span><span style="position:relative;font-size:${w.word.length + w.meaning.length > 26 ? 54 : 66}px;line-height:1.35;background:${show ? YEL : '#e3e7f0'};border-radius:14px;padding:0 20px"><span style="${show ? '' : 'visibility:hidden'}">${esc(w.meaning)}</span>${show ? '' : '<span style="position:absolute;inset:0;text-align:center">?</span>'}</span></span></div>${chip(T('sfRecall'), i + 1, n)}`);
  for (const [i, w] of shuffled(U.words, 'short').entries()) {
    progress(0.77 + (i + 1) / n * 0.23);
    const a = wa(w.word), dQ = 1.15;
    scene(pic(panelOf(w.panel).image), [{ ov: await render(pill(w, i, false)), d: dQ, cc: `${w.word} = ?` }, { ov: await render(pill(w, i, true)), d: Math.max(1.6, 0.1 + a.d + 0.45), cc: `${w.word} = ${w.meaning}` }], [{ f: a.f, at: dQ + 0.1 }]);
  }

  // ---------- 5 end card ----------
  progress(null);
  if (N) await NU.again(N, c);
  scene(END, [{ ov: await render(page0(`${shade(0.92)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;padding:0 80px">
    <div style="font-size:84px;line-height:1.3">${T('endLine', { n: `<span style="color:${YEL}">${n}</span>` })}</div>
    ${U.next_local ? `<div style="font-size:66px;margin-top:56px;color:${YEL};line-height:1.35">➡ ${esc(T('nextLine', { topic: U.next_local }))}</div>` : ''}
    <div style="font-size:54px;margin-top:60px;background:#ff2d2d;padding:12px 44px;border-radius:18px">🔔 ${esc(T('subscribe'))}</div></div>`)), d: END_SEC, cc: `${T('endLine', { n })}${U.next_local ? ` ${T('nextLine', { topic: U.next_local })}` : ''}` }]);
}

// thumbnail: the topic in plain words on a band over the empty top of the panel, exam name and word count below
// Korean channel cover: pastel ground, a short two-line question, two answer cards, one scene on the right. Texts, scene and side crop:
// vocab/covers.ko.json ("x" = middle of the visible part of the scene, % of its width). Which card is on top is mixed by unit number.
const CSER = { IE: ['아이엘츠', '#6A55E0', '#E8E3FF'], TC: ['토익', '#1E7BE0', '#D9ECFF'], JR: ['초등 영단어', '#F2A100', '#FFF0B5'], AD: ['영어회화', '#1E8A5A', '#D8F5E6'], TF: ['토플', '#D2691E', '#FFE4CC'] };
const CFONT = path.join(__dirname, '../assets/fonts/do-hyeon/DoHyeon-Regular.ttf');
function coverOf(U) {
  const n = parseInt(String(U.unit).replace(/\D/g, ''), 10), c = require('../vocab/covers.ko.json')[`${U.series}${n}`], id = `${U.series}${n}`;
  if (!c || !CSER[U.series]) throw new Error(`cover: no entry for ${id} in vocab/covers.ko.json`);
  if (c.x == null) throw new Error(`cover: ${id} has no side crop "x" yet (look at the scene first)`);
  if (!U.words.some((w) => w.word === c.answer)) throw new Error(`cover: ${id} answer "${c.answer}" is not a word of the unit`);
  const ones = n.toString(2).replace(/0/g, '').length + (U.series === 'TC' ? 1 : 0);
  return { ...c, n, cards: ones % 2 ? [c.answer, c.other] : [c.other, c.answer] };
}
async function coverKo({ U, esc, pic, panelOf, chromium, out }) {
  const c = coverOf(U), [name, col, soft] = CSER[U.series], vis = 600 / (652 * 16 / 9) * 100, at = Math.max(0, Math.min(100, (c.x - vis / 2) / (100 - vis) * 100)), f = out.replace('.png', '.html');
  const card = (w, bg) => `<div style="background:${bg};color:#fff;border-radius:34px;width:540px;height:124px;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 0 rgba(20,30,60,.18)"><span class="fit" data-w="480" style="font-size:96px;line-height:1;white-space:nowrap">${esc(w)}</span></div>`;
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  try {
    fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Cover;src:url("file://${CFONT}")}*{box-sizing:border-box}html,body{margin:0;width:1280px;height:720px;overflow:hidden}body{font-family:Cover;position:relative;background:${soft}}</style><body>
    <div style="position:absolute;right:34px;top:34px;width:600px;height:652px;border-radius:48px;overflow:hidden"><img src="file://${pic(panelOf(c.panel).image)}" style="width:100%;height:100%;object-fit:cover;object-position:${at.toFixed(1)}% 50%"></div>
    <div style="position:absolute;left:48px;top:44px;background:${col};color:#fff;border-radius:99px;padding:10px 30px 8px;font-size:44px;line-height:1.15;white-space:nowrap">${name} Unit ${c.n}</div>
    <div class="fit" data-w="540" style="position:absolute;left:50px;top:140px;font-size:108px;line-height:1.12;color:#1E2A4A;white-space:nowrap">${c.q.map(esc).join('<br>')}</div>
    <div style="position:absolute;left:48px;top:410px;display:grid;gap:22px">${card(c.cards[0], '#FF6B57')}${card(c.cards[1], '#2F6BFF')}</div></body>`);
    await pg.goto(`file://${f}`);
    const bad = await pg.evaluate(async () => {
      await document.fonts.load('96px Cover', '가a'); await document.fonts.ready;
      if (![...document.fonts].some((x) => x.family.replace(/"/g, '') === 'Cover' && x.status === 'loaded')) return 'font not loaded';
      const im = document.querySelector('img'); if (!im.complete || !im.naturalWidth) return 'scene not loaded';
      for (const e of document.querySelectorAll('.fit')) { let z = parseInt(e.style.fontSize, 10); while (z > 46 && e.getBoundingClientRect().width > +e.dataset.w) { z -= 2; e.style.fontSize = `${z}px`; } if (e.getBoundingClientRect().width > +e.dataset.w) return `too long: ${e.textContent}`; }
      return '';
    });
    if (bad) throw new Error(`cover ${U.series}${c.n}: ${bad}`);
    await pg.screenshot({ path: out });
  } finally { await b.close(); fs.rmSync(f, { force: true }); }
  return out;
}

async function thumb(o) {
  if (isKo(o.U)) return coverKo(o);
  const { EXAM, U, T, S, INK, SERIES_COLOR, FONT, esc, pic, panelOf, chromium, out } = o;
  const col = SERIES_COLOR[U.series] || '#FFD400', b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 720 } }), f = out.replace('.png', '.html');
  fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:1280px;height:720px;overflow:hidden}</style><body style="font-family:${FONT};font-weight:900;position:relative;word-break:keep-all">
    <img src="file://${pic(panelOf(EXAM?.thumb_panel || EXAM?.lines?.[0].panel || 1).image)}" style="position:absolute;inset:0;width:1280px;height:720px;object-fit:cover">
    <div style="position:absolute;left:0;right:0;top:0;height:204px;background:${INK};display:flex;align-items:center;justify-content:center"><span id="t" style="font-size:150px;line-height:1.1;color:#fff;white-space:nowrap">${esc(topicOf(EXAM, U))}</span></div>
    <div style="position:absolute;left:30px;bottom:26px;background:${col};color:${INK};font-size:64px;line-height:1.25;padding:6px 32px;border-radius:20px;border:6px solid ${INK}">${esc(isKo(U) ? STD.badgeOf(U.series, U.unit, U.words.length) : T('sfThumb', { exam: examName(S, U), n: U.words.length }))}</div></body>`);
  await pg.goto(`file://${f}`); await pg.evaluate(() => document.fonts.ready);
  await pg.evaluate(() => { const t = document.getElementById('t'); for (let z = 150; z > 50 && t.getBoundingClientRect().width > 1200; z -= 4) t.style.fontSize = `${z}px`; });   // long topics shrink to one line
  await pg.screenshot({ path: out }); await b.close(); fs.rmSync(f);
  return out;
}

// what is on screen and what is heard, second by second (out/vocab/<ID>-<lang>/<ID>.timeline.json)
function writeTimeline(file, { length, chapters, scenes, dur }) {
  let t = 0; const list = scenes.map((s) => { const o = { t: +t.toFixed(3), d: s.d, img: path.basename(s.img), parts: s.parts.map((p) => ({ d: +p.d.toFixed(3), cc: p.cc })), sounds: s.sounds.map((x) => ({ at: +(t + x.at).toFixed(3), d: +dur(x.f).toFixed(3), f: path.basename(x.f) })) }; t += s.d; return o; });
  fs.writeFileSync(file, JSON.stringify({ length, chapters, scenes: list }, null, 1));
}

function stills({ scenes, dir, sh }) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  scenes.forEach((s, i) => s.parts.forEach((p, k) => sh(`ffmpeg -y -loglevel error -i "${s.img}" -i "${p.ov}" -filter_complex "[0:v]scale=1920:1080[a];[a][1:v]overlay=0:0,scale=1280:720" -frames:v 1 -q:v 3 "${path.join(dir, `${String(i + 1).padStart(2, '0')}${'abcdef'[k]}.jpg`)}"`)));
}

module.exports = { stills, readExam, titleOf, check, warn, build, thumb, writeTimeline };
