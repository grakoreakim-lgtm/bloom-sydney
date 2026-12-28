// "Same meaning, different use" (owner 2026-12-25): the viewer feels why the meaning alone is not enough.
//   <ID>.nuance.json (Korean edition) { unit,
//     quiz: [3 × { panel, answer, other, shared, ask, answer_use, other_use }],   // [0] opens the main video; each one is a Short
//     again: { en (one "____"), answer (one word of quiz[0], as it stands in the gap), base (its quiz[0] word), ko },   // the first pair once more, near the end
//     uses: { <every word of the unit>: "when it is used" } }
// Clips: audio/W_<word>.mp3, also for "other" words outside the unit (vocab/nuance_audio.sh). No file = the old look.
const fs = require('fs'), path = require('path');
const slug = (w) => w.replace(/\W+/g, '_').replace(/^_|_$/g, '');
const clip = (w, wordOf) => wordOf?.[w]?.audio || `audio/W_${slug(w)}.mp3`;   // the unit's own words keep the file their unit names
const USE_MAX = 20;

function read(unitDir, id, lang) {
  if (lang !== 'ko') return null;
  const f = path.join(unitDir, `${id}.nuance.json`); if (!fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

function check(N, { U, ID, UNIT, wordOf }) {
  const bad = [], hangul = /[가-힣]/, len = (k, v, max) => { if (!v || !hangul.test(v)) bad.push(`nuance ${k}: missing or not Korean`); else if (v.length > max) bad.push(`nuance ${k}: ${v.length} characters (max ${max}): ${v}`); };
  if (N.unit !== ID) bad.push(`nuance: "unit" is ${N.unit}, expected ${ID}`);
  if (N.quiz?.length !== 3) bad.push('nuance: 3 quiz items expected');
  const seen = new Set();
  (N.quiz || []).forEach((q, i) => { const k = `quiz ${i + 1}`, p = U.panels.find((x) => x.panel === q.panel);
    if (!p) bad.push(`nuance ${k}: panel ${q.panel} does not exist`);
    else if (!p.target_words.includes(q.answer)) bad.push(`nuance ${k}: "${q.answer}" is not a word of panel ${q.panel}`);
    if (!q.other || q.other === q.answer) bad.push(`nuance ${k}: "other" missing`);
    if (seen.has(q.answer)) bad.push(`nuance ${k}: "${q.answer}" asked twice`); seen.add(q.answer);
    len(`${k} shared`, q.shared, 12); len(`${k} ask`, q.ask, 40); len(`${k} answer_use`, q.answer_use, USE_MAX); len(`${k} other_use`, q.other_use, USE_MAX);
    for (const w of [q.answer, q.other]) { if (w && String(q.ask).toLowerCase().includes(w.toLowerCase())) bad.push(`nuance ${k}: "ask" gives "${w}" away`); if (w && !fs.existsSync(path.join(UNIT, clip(w, wordOf)))) bad.push(`nuance ${k}: ${clip(w, wordOf)} is missing`); } });
  const a = N.again || {}, q0 = N.quiz?.[0] || {};
  if ((a.en || '').split('____').length !== 2) bad.push('nuance again: "en" needs exactly one ____');
  if (![q0.answer, q0.other].includes(a.base)) bad.push('nuance again: "base" is not one of the first two words');
  if (!a.answer) bad.push('nuance again: "answer" missing');
  if ((a.en || '').length > 90) bad.push(`nuance again: sentence too long (${a.en.length})`); len('again ko', a.ko, 40);
  U.words.forEach((w) => len(`uses ${w.word}`, N.uses?.[w.word], USE_MAX));
  Object.keys(N.uses || {}).forEach((w) => { if (!wordOf[w]) bad.push(`nuance uses: "${w}" is not a word of the unit`); });
  return bad;
}

const sides = (q, wordOf) => { const c = [{ w: q.answer, use: q.answer_use, ok: true }, { w: q.other, use: q.other_use, ok: false }];
  return (q.answer.length + q.panel) % 2 ? c : c.reverse(); };   // the right word is not always on the same side
// the question belongs to the person who says the answer (panels with two speakers)
const posOf = (p, q, arr) => { const P = arr(p.speaker_position), i = arr(p.step1).findIndex((l) => l.toLowerCase().includes(q.answer.toLowerCase())); return P[i] || P[0]; };
const tick = (INK, z) => `<span style="position:absolute;left:${-z * 0.3}px;top:${-z * 0.35}px;width:${z}px;height:${z}px;line-height:${z}px;border-radius:50%;background:${INK};color:#FFD400;font-size:${z * 0.66}px;text-align:center">✔</span>`;   // on the corner: never pushes the word
// widest size (px) at which the longest unbroken part of both words fits one card
const fit = (cs, width, max) => Math.min(max, Math.floor(width / (0.6 * Math.max(...cs.flatMap((x) => x.w.split(/[\s-]+/)).map((t) => t.length)))));
const mark = (esc, YEL, t) => `<span style="color:${YEL}">${esc(t)}</span>`;

// main video, the first ~12 s: both words "mean the same" → which one fits this scene? → when each one is used
async function hook(N, c) {
  const { U, T, INK, YEL, wordOf, scene, render, page0, bubble, shade, esc, arr, pic, aud, dur, panelOf } = c, q = N.quiz[0], p = panelOf(q.panel), cs = sides(q, wordOf), wa = (w) => ({ f: aud(clip(w, wordOf)), d: dur(aud(clip(w, wordOf))) });
  const big = Math.max(...cs.map((x) => x.w.length)) > 11 ? 82 : 112;
  const cards = (done, bottom) => `<div style="position:absolute;left:70px;right:70px;bottom:${bottom}px;display:flex;justify-content:center;align-items:stretch;gap:50px">${cs.map((x) => `<div style="position:relative;flex:1 1 0;background:${done && x.ok ? YEL : '#fff'};color:${INK};border:8px solid ${INK};border-radius:40px;padding:12px 26px 20px;text-align:center;box-shadow:0 10px 0 rgba(29,36,51,.3)">
      ${done && x.ok ? tick(INK, 92) : ''}<div style="font-size:${big}px;line-height:1.15">${esc(x.w)}</div><div style="font-size:${done ? 50 : 54}px;line-height:1.3;text-wrap:balance;margin-top:6px;color:${done ? INK : '#5b657c'}">${done ? esc(x.use) : esc(q.shared)}</div></div>`).join('')}</div>`;
  const foot = `<div style="position:absolute;left:0;right:0;bottom:30px;text-align:center"><span style="background:${INK};color:#fff;font-size:46px;padding:8px 40px;border-radius:999px">${esc(T('nqMore', { n: U.words.length }))}</span></div>`;
  const vA = page0(`${shade(0.62)}<div style="position:absolute;left:60px;right:60px;top:150px;text-align:center;color:#fff;font-size:104px;line-height:1.3">${T('nqBoth', { shared: mark(esc, YEL, q.shared) })}<br>${esc(T('nqDiffer'))}</div>${cards(false, 170)}`);
  const vB = page0(`${bubble(esc(q.ask), posOf(p, q, arr))}${cards(false, 60)}`), vC = page0(`${bubble(esc(q.ask), posOf(p, q, arr))}${cards(true, 128)}${foot}`);
  const a = cs.map((x) => wa(x.w)), ans = wa(q.answer), t2 = 0.5 + a[0].d + 0.35, dA = Math.max(3.4, t2 + a[1].d + 0.5), dB = 3.6, dC = Math.max(4.2, 0.3 + ans.d + 2.6);
  scene(pic(p.image), [{ ov: await render(vA), d: dA, cc: `${T('nqBoth', { shared: q.shared })} ${T('nqDiffer')}` }, { ov: await render(vB), d: dB, cc: `${q.ask} ${cs.map((x) => `${x.w}?`).join(' ')}` },
    { ov: await render(vC), d: dC, cc: cs.map((x) => `${x.w} = ${x.use}`).join(' / ') }], [{ f: a[0].f, at: 0.5 }, { f: a[1].f, at: t2 }, { f: ans.f, at: dA + dB + 0.3 }]);
}

// main video, before the end card: the first two words again, in a new sentence
async function again(N, c) {
  const { T, INK, YEL, wordOf, scene, render, page0, shade, esc, pic, aud, dur, panelOf } = c, q = N.quiz[0], a = N.again, cs = sides(q, wordOf), s = dur(aud(clip(a.base, wordOf)));
  const view = (done) => page0(`${shade(0.8)}<div style="position:absolute;left:0;right:0;top:70px;text-align:center;color:${YEL};font-size:76px">${esc(T(done ? 'nqAgainDone' : 'nqAgain'))}</div>
    <div style="position:absolute;left:90px;right:90px;top:230px;height:400px;background:#fff;color:${INK};border-radius:36px;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:0 60px">
      <div style="font-size:${a.en.length > 62 ? 68 : 80}px;line-height:1.35;word-break:normal">${esc(a.en).replace('____', done ? `<b style="background:${YEL};border-radius:12px;padding:0 14px">${esc(a.answer)}</b>` : '<span style="display:inline-block;width:260px;border-bottom:9px solid #1d2433">&nbsp;</span>')}</div>
      <div style="font-size:52px;line-height:1.35;margin-top:22px;color:#3b4560;${done ? '' : 'visibility:hidden'}">${esc(a.ko)}</div></div>
    <div style="position:absolute;left:90px;right:90px;top:690px;display:flex;gap:50px">${cs.map((x) => `<div style="position:relative;flex:1 1 0;background:${done && x.w === a.base ? YEL : '#fff'};color:${INK};border:8px solid ${INK};border-radius:40px;padding:12px 20px 20px;text-align:center">${done && x.w === a.base ? tick(INK, 88) : ''}<div style="font-size:${Math.max(...cs.map((y) => y.w.length)) > 11 ? 78 : 100}px;line-height:1.15">${esc(x.w)}</div><div style="font-size:48px;line-height:1.3;text-wrap:balance;margin-top:6px;${done ? '' : 'visibility:hidden'}">${esc(x.use)}</div></div>`).join('')}</div>`);
  scene(pic(panelOf(q.panel).image), [{ ov: await render(view(false)), d: 5.0, cc: `${T('nqAgain')} ${a.en}` }, { ov: await render(view(true)), d: Math.max(4.4, s + 3), cc: `${a.en.replace('____', a.answer)} ${a.ko}` }], [{ f: aud(clip(a.base, wordOf)), at: 5.3 }]);
}

// one vertical Short per quiz item: { parts: [{ html, d }], sounds: [{ f, at }] }
async function short(q, { U, T, S, INK, YEL, col, wordOf, esc, arr, hi, pic, aud, dur, panelOf, sentenceVoice }) {
  const p = panelOf(q.panel), cs = sides(q, wordOf), wa = (w) => ({ f: aud(clip(w, wordOf)), d: dur(aud(clip(w, wordOf))) }), big = Math.min(fit(cs, 440, 88), cs.some((x) => x.w.length > 9 && /[\s-]/.test(x.w)) ? 58 : 88);   // a two-part word (root cause, cutting-edge) must fit the 270 px card even on two lines
  const x = { left: 30, center: 50, right: 70 }[posOf(p, q, arr)] ?? 50;
  const frame = (o) => `<div style="position:absolute;left:60px;top:70px;background:${col};color:${INK};font-size:44px;padding:8px 30px;border-radius:16px;border:5px solid ${INK}">${esc(S.series[U.series] || T('badge'))} · ${esc(U.level)}</div>
    <div style="position:absolute;left:30px;right:30px;top:172px;height:180px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:${o.done ? 68 : 72}px;line-height:1.25"><div>${o.done ? esc(T('nqUse')) : `${T('nqBoth', { shared: mark(esc, YEL, q.shared) })}<br>${esc(T('nqDiffer'))}`}</div></div>
    <div style="position:absolute;left:36px;right:36px;top:370px;height:270px;display:flex;gap:24px">${cs.map((k) => `<div style="position:relative;flex:1 1 0;min-width:0;background:${o.done && k.ok ? YEL : '#fff'};color:${INK};border:7px solid ${INK};border-radius:34px;padding:0 16px;display:flex;flex-direction:column;justify-content:center;text-align:center">${o.done && k.ok ? tick(INK, 64) : ''}<div style="font-size:${big}px;line-height:1.15">${esc(k.w)}</div><div style="font-size:42px;line-height:1.28;text-wrap:balance;margin-top:12px;color:${o.done ? INK : '#5b657c'}">${esc(o.done ? k.use : q.shared)}</div></div>`).join('')}</div>
    <div style="position:absolute;left:0;top:664px;width:1080px;height:640px;overflow:hidden"><img src="file://${pic(p.image)}" style="width:100%;height:100%;object-fit:cover;object-position:${x}% 40%;${o.dim ? 'filter:brightness(.45)' : ''}"></div>
    <div style="position:absolute;left:40px;right:130px;top:1250px;background:#fff;color:${INK};border:7px solid ${INK};border-radius:36px;padding:24px 30px;font-size:${o.done && arr(p.step1).length > 1 ? 44 : 52}px;line-height:1.35;text-align:center;text-wrap:balance">${o.done ? arr(p.step1).map((l) => hi(l, [q.answer])).join('<br>') : esc(q.ask)}</div>${o.mid || ''}`;
  const count = (n) => `<div style="position:absolute;left:50%;top:900px;transform:translateX(-50%);width:170px;height:170px;border-radius:50%;background:${YEL};border:9px solid ${INK};color:${INK};display:flex;align-items:center;justify-content:center;font-size:110px">${n}</div>`;
  const more = `<div style="position:absolute;left:0;right:0;top:940px;text-align:center"><span style="background:#ff2d2d;color:#fff;font-size:52px;padding:16px 40px;border-radius:20px">${esc(T('shortMore', { n: U.words.length }))}</span></div>`;
  const a = cs.map((k) => wa(k.w)), ans = wa(q.answer), sv = await sentenceVoice(p), t2 = 0.4 + a[0].d + 0.3, dA = Math.max(4.2, t2 + a[1].d + 1.2), tR = dA + 2.4, tS = tR + 0.3 + ans.d + 0.5, dR = Math.max(4.0, 0.3 + ans.d + 0.5 + (sv ? sv.d : 0) + 0.7);
  return { parts: [{ html: frame({}), d: dA }, ...[3, 2, 1].map((n) => ({ html: frame({ mid: count(n) }), d: 0.8 })), { html: frame({ done: true }), d: dR }, { html: frame({ done: true, dim: true, mid: more }), d: 2.8 }],
    sounds: [{ f: a[0].f, at: 0.4 }, { f: a[1].f, at: t2 }, { f: ans.f, at: tR + 0.3 }, ...(sv ? [{ f: sv.f, at: tS }] : [])] };
}
const shortTitle = (q, wordOf, T) => { const [a, b] = sides(q, wordOf); return T('nqTitle', { a: a.w, b: b.w }); };
const shortText = (q, wordOf) => sides(q, wordOf).map((x) => `${x.w} — ${x.use}`).join('\n');

module.exports = { read, check, hook, again, short, shortTitle, shortText, clip, slug };
