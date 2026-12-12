// Overlay layer injected into the page being recorded (runs INSIDE the browser).
// Style: "Bold Dark" in-video layer (step badge + progress, yellow field window, black caption bar with
// yellow keyword, dark mistake card) + "Travel Ticket" full-screen cards (intro / section / outro).
// Keyword emphasis: wrap words in **double asterisks** in the form texts → rendered as yellow marks.

const OVERLAY_CSS = `
.yt-ov { font-family: "Pretendard", "Noto Sans KR", "Inter", "Segoe UI", system-ui, sans-serif; }
#yt-dim { position: fixed; inset: 0; z-index: 2147481000; background: rgba(0,0,0,.55); pointer-events: none; display: none; }
#yt-dim.on { display: block; }

/* window onto the current field: a copy of nothing — we just cut a hole with box-shadow and add a yellow frame */
#yt-ring { position: absolute; z-index: 2147482000; pointer-events: none; display: none; border-radius: 10px;
  box-shadow: 0 0 0 4px #facc15, 0 0 0 9999px rgba(0,0,0,.55); transition: left .35s ease, top .35s ease, width .35s ease, height .35s ease; }
#yt-ring.pulse { animation: ytpulse 1.2s ease-in-out infinite; }
@keyframes ytpulse { 50% { box-shadow: 0 0 0 7px #facc15, 0 0 0 9999px rgba(0,0,0,.55); } }
#yt-arrow { position: absolute; z-index: 2147482100; pointer-events: none; display: none; font-size: 44px; color: #facc15; transform: rotate(20deg); text-shadow: 0 4px 12px rgba(0,0,0,.5); }
#yt-arrow.on { display: block; animation: ytbob 1s ease-in-out infinite; }
@keyframes ytbob { 50% { transform: rotate(20deg) translate(-6px, 4px); } }

/* step badge, top-left */
#yt-step { position: fixed; left: 28px; top: 22px; z-index: 2147483000; display: flex; align-items: stretch; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,.5); }
#yt-step .n { background: #facc15; color: #111; font-weight: 900; font-size: 28px; padding: 8px 14px; display: flex; align-items: center; }
#yt-step .l { background: #111; color: #fff; font-weight: 800; font-size: 24px; padding: 10px 16px; display: flex; align-items: center; gap: 12px; }
#yt-step .bar { width: 110px; height: 6px; background: #333; border-radius: 3px; overflow: hidden; } #yt-step .bar i { display: block; height: 100%; background: #facc15; width: 0; transition: width .5s; }
#yt-step .c { color: #9ca3af; font-weight: 700; font-size: 18px; }

/* top-right pill (easy promise) / red warn flag */
#yt-easy { position: fixed; right: 28px; top: 22px; z-index: 2147483000; background: #111; color: #fff; padding: 10px 16px; border-radius: 12px; font-size: 19px; font-weight: 800; box-shadow: 0 10px 30px rgba(0,0,0,.4); }
#yt-easy.warn { background: #ef4444; }

/* black caption bar (tip) — bottom centre */
#yt-cap { position: fixed; left: 0; right: 0; bottom: 42px; z-index: 2147483000; text-align: center; display: none; pointer-events: none; }   /* never blocks the click it describes (e.g. a Next button low in a fixed dialog) */
#yt-cap .in { display: inline-block; max-width: 1180px; background: rgba(0,0,0,.9); color: #fff; font-size: 36px; font-weight: 900; padding: 14px 26px; border-radius: 12px; border: 2px solid #222; line-height: 1.35; text-align: left; }
#yt-cap .in small { display: block; font-size: 20px; font-weight: 600; color: #cbd5e1; margin-top: 4px; }
.yt-ov mark { background: #facc15; color: #111; padding: 0 7px; border-radius: 6px; }
#yt-cap.on { display: block; animation: ytup .3s ease; }
@keyframes ytup { from { transform: translateY(14px); opacity: 0; } }

/* dark mistake card — next to the field */
#yt-callout { position: absolute; z-index: 2147483000; width: 500px; background: #111; border: 1px solid #2a2a2a; border-radius: 16px; padding: 18px 20px; color: #fff; box-shadow: 0 30px 60px rgba(0,0,0,.6); display: none; }
#yt-callout.on { display: block; animation: ytup .3s ease; }
#yt-callout .k { display: inline-block; background: #ef4444; color: #fff; font-weight: 900; font-size: 13px; padding: 5px 12px; border-radius: 999px; letter-spacing: .04em; margin-bottom: 8px; font-size: 17px; }
#yt-callout .t { font-size: 29px; font-weight: 900; line-height: 1.25; }
#yt-callout .b { font-size: 19px; color: #cbd5e1; line-height: 1.5; margin-top: 8px; }
#yt-callout .ex { margin-top: 12px; display: grid; gap: 8px; } #yt-callout .ex div { padding: 10px 14px; border-radius: 10px; font-weight: 800; font-size: 23px; }
#yt-callout .bad { background: #2a1215; color: #fca5a5; text-decoration: line-through; } #yt-callout .good { background: #14231a; color: #86efac; }

/* pause card — "type this much, then come back" */
#yt-pause { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 2147483300; background: #facc15; color: #111; border-radius: 18px; padding: 18px 28px; font-weight: 900; font-size: 38px; display: none; box-shadow: 0 30px 70px rgba(0,0,0,.6); }
#yt-pause small { display: block; font-size: 20px; font-weight: 700; color: #444; margin-top: 4px; }
#yt-pause.on { display: block; animation: ytpop .25s ease; }
@keyframes ytpop { from { transform: translate(-50%, -50%) scale(.9); opacity: 0; } }

/* full-screen TICKET cards */
#yt-card { position: fixed; inset: 0; z-index: 2147483600; display: none; background: #f3ede3; }
#yt-card.on { display: block; }
#yt-card .stripe { position: absolute; inset: 0; background: repeating-linear-gradient(135deg, transparent 0 28px, rgba(28,25,23,.035) 28px 30px); }
#yt-card .pass { position: absolute; left: 60px; top: 90px; right: 60px; bottom: 90px; background: #fff; border-radius: 26px; box-shadow: 0 40px 90px -30px rgba(28,25,23,.4); display: grid; grid-template-columns: 1fr 420px; overflow: hidden; }
#yt-card .l { padding: 44px 48px; position: relative; color: #1c1917; }
#yt-card .r { background: #0f766e; color: #fff; padding: 40px 36px; position: relative; border-left: 3px dashed #e7e5e4; }
#yt-card .r::before, #yt-card .r::after { content: ""; position: absolute; left: -18px; width: 36px; height: 36px; border-radius: 50%; background: #f3ede3; } #yt-card .r::before { top: -18px; } #yt-card .r::after { bottom: -18px; }
#yt-card .route { display: flex; align-items: center; gap: 18px; font-weight: 900; font-size: 54px; letter-spacing: -.02em; } #yt-card .route small { font-size: 15px; color: #78716c; font-weight: 700; display: block; letter-spacing: .1em; } #yt-card .route .pl { font-size: 30px; color: #0f766e; }
#yt-card h1 { margin: 26px 0 0; font-size: 52px; line-height: 1.08; letter-spacing: -.03em; font-weight: 900; white-space: pre-line; color: #1c1917; border: 0; padding: 0; } #yt-card h1 em { font-style: normal; background: linear-gradient(transparent 55%, #fde68a 55%); }
#yt-card .sub { margin-top: 16px; font-size: 20px; color: #57534e; line-height: 1.5; white-space: pre-line; }
#yt-card .meta { margin-top: 24px; display: flex; gap: 32px; } #yt-card .meta div small { display: block; font-size: 12px; letter-spacing: .14em; color: #78716c; font-weight: 800; } #yt-card .meta div b { font-size: 22px; }
#yt-card .stamp { position: absolute; right: 40px; bottom: 36px; width: 140px; height: 140px; border: 5px solid #dc2626; border-radius: 50%; color: #dc2626; font-weight: 900; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 21px; line-height: 1.1; transform: rotate(-14deg); opacity: .85; }
#yt-card .r .flag { font-size: 64px; } #yt-card .r h2 { margin: 12px 0 6px; font-size: 26px; line-height: 1.2; color: #fff; border: 0; padding: 0; font-weight: 800; } #yt-card .r p { margin: 0; color: #fff; opacity: .9; font-size: 16px; line-height: 1.5; white-space: pre-line; }
#yt-card .r .next { margin-top: 18px; display: grid; gap: 10px; } #yt-card .r .next div { background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.3); border-radius: 12px; padding: 10px 12px; font-weight: 800; font-size: 16px; }
#yt-card .r .bar { position: absolute; left: 36px; right: 36px; bottom: 36px; height: 46px; background: repeating-linear-gradient(90deg, #fff 0 3px, transparent 3px 6px, #fff 6px 7px, transparent 7px 12px); opacity: .9; }
#yt-card .brand { position: absolute; left: 60px; bottom: 38px; font-weight: 800; color: #78716c; font-size: 17px; }

/* fake cursor */
#yt-cursor { position: fixed; z-index: 2147483500; width: 26px; height: 26px; pointer-events: none; transform: translate(-4px,-2px); transition: left .35s ease, top .35s ease; display: none; }
#yt-cursor.click::after { content: ""; position: absolute; left: -12px; top: -12px; width: 50px; height: 50px; border-radius: 50%; border: 3px solid #facc15; animation: ytclick .45s ease-out forwards; }
@keyframes ytclick { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.3); opacity: 0; } }
`;

const CURSOR_SVG = `<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l16 9-7 1.5L16.5 20l-3 1.3L10 14.5 5 19z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

function install() {
  if (document.getElementById('yt-ov-style')) return;
  const style = document.createElement('style'); style.id = 'yt-ov-style'; style.textContent = OVERLAY_CSS; document.documentElement.appendChild(style);
  const mk = (id, html) => { const el = document.createElement('div'); el.id = id; el.className = 'yt-ov'; el.innerHTML = html || ''; document.documentElement.appendChild(el); return el; };   // outside <body>, so body zoom never scales the overlay
  mk('yt-ring'); mk('yt-arrow', '➜');
  mk('yt-step', '<span class="n">1</span><span class="l"><span class="lbl"></span><span class="bar"><i></i></span><span class="c"></span></span>');
  mk('yt-easy'); mk('yt-cap', '<div class="in"></div>'); mk('yt-callout', '<div class="k"></div><div class="t"></div><div class="b"></div><div class="ex"></div>');
  mk('yt-pause'); mk('yt-card'); mk('yt-cursor', CURSOR_SVG);
}
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const mark = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>');

function setStep(current, total, label) {
  install();
  document.querySelector('#yt-step .n').textContent = current;
  document.querySelector('#yt-step .lbl').textContent = label;
  document.querySelector('#yt-step .c').textContent = `${current}/${total}`;
  document.querySelector('#yt-step .bar i').style.width = Math.round((current / total) * 100) + '%';
}
function setEasyPill(text, warn = false) { install(); const el = document.getElementById('yt-easy'); el.textContent = text || ''; el.className = 'yt-ov' + (warn ? ' warn' : ''); el.style.display = text ? 'block' : 'none'; }

// selector extensions (live sites): "css@@2" = 3rd match, "a || b" = box around all parts, "btn:Next" = button by text
function findEl(selector) {
  const s = selector.trim();
  if (s.startsWith('btn:')) { const want = s.slice(4).trim().toLowerCase(); return [...document.querySelectorAll('button')].find((b) => b.innerText.trim().toLowerCase() === want) || null; }
  const m = s.match(/^(.*)@@(\d+)$/);
  if (m) return document.querySelectorAll(m[1])[Number(m[2])] || null;
  return document.querySelector(s);
}
// The box frames a field as one unit (owner 2026-12-12): a typing field's own title right above it and its small hint
// right below are inside the box, so the ring never cuts through them. Radio/checkbox groups already frame the whole
// row through the step's `hl` (fieldset / row), titles included. Text further away is left out (and stays readable).
function fieldUnit(el) {
  if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || /^(radio|checkbox|hidden)$/.test(el.type)) return [el];
  const out = [el]; let box = el.getBoundingClientRect(); box = { l: box.left, r: box.right, t: box.top, b: box.bottom };
  // text near the field: its own wrapper (two levels up), no inputs inside, short, visible
  const root = (el.parentElement && el.parentElement.parentElement) || document.body;
  const texts = [...root.querySelectorAll('label,legend,span,small,p,div,h3,h4')].filter((t) => {
    if (t.contains(el) || t.querySelector('input,select,textarea,button,label,div,p')) return false;
    const s = (t.textContent || '').trim(); const q = t.getBoundingClientRect();
    return s.length > 0 && s.length < 160 && q.width > 0 && q.height > 0 && q.height < 64;
  });
  const isTitle = (t) => t.tagName === 'LABEL' || t.tagName === 'LEGEND' || /^H/.test(t.tagName) || (el.labels && [...el.labels].includes(t));
  const across = (q) => q.right > box.l && q.left < box.r;
  // upwards: a hint above the field, then the title; stop at the title (anything higher belongs to the field before)
  for (let k = 0; k < 3; k++) {
    const cand = texts.filter((t) => !out.includes(t)).map((t) => [t, t.getBoundingClientRect()]).filter(([, q]) => across(q) && q.bottom <= box.t + 2 && box.t - q.bottom < 30)
      .sort((a, b) => b[1].bottom - a[1].bottom)[0];
    if (!cand) break;
    out.push(cand[0]); box.t = Math.min(box.t, cand[1].top); box.l = Math.min(box.l, cand[1].left); box.r = Math.max(box.r, cand[1].right);
    if (isTitle(cand[0])) break;
  }
  // downwards: one small hint right under the field (a title there is the next field's)
  const own = el.getBoundingClientRect();
  const hint = texts.filter((t) => !out.includes(t) && !isTitle(t)).map((t) => [t, t.getBoundingClientRect()]).filter(([, q]) => q.right > own.left && q.left < own.right && q.top >= own.bottom - 2 && q.top - own.bottom < 22 && q.height < 48)
    .sort((a, b) => a[1].top - b[1].top)[0];
  if (hint) out.push(hint[0]);
  return out;
}
function rectOf(selector, unit = false) {
  let parts = selector.split('||').map((x) => findEl(x)).filter(Boolean);
  if (!parts.length) return null;
  parts[0].scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  if (unit) parts = parts.flatMap(fieldUnit);
  const rs = parts.map((e) => e.getBoundingClientRect());
  const L = Math.min(...rs.map((r) => r.left)), T = Math.min(...rs.map((r) => r.top)), R = Math.max(...rs.map((r) => r.right)), B = Math.max(...rs.map((r) => r.bottom));
  return { x: L + window.scrollX, y: T + window.scrollY, w: R - L, h: B - T, vx: L, vy: T };
}
function highlight(selector, pulse = true) {
  install(); const r = rectOf(selector, true); const ring = document.getElementById('yt-ring'); const ar = document.getElementById('yt-arrow');
  if (!r) { ring.style.display = 'none'; ar.className = 'yt-ov'; return null; }
  // text that is not part of the box (a note under a button, the next section's title) is left out cleanly:
  // the margin on that side shrinks so the ring stops just short of it instead of running through it
  const pad = 10; let pt = pad, pb = pad;
  for (const t of document.querySelectorAll('label,legend,span,small,p,div,h2,h3,h4,a')) {
    if (t.closest('.yt-ov') || ![...t.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const q = t.getBoundingClientRect(); if (!q.height || q.right <= r.vx - pad || q.left >= r.vx + r.w + pad) continue;
    if (q.bottom > r.vy - pad && q.bottom <= r.vy + 1) pt = Math.min(pt, Math.max(2, r.vy - q.bottom - 1));
    if (q.top < r.vy + r.h + pad && q.top >= r.vy + r.h - 1) pb = Math.min(pb, Math.max(2, q.top - (r.vy + r.h) - 1));
  }
  Object.assign(ring.style, { display: 'block', left: (r.x - pad) + 'px', top: (r.y - pt) + 'px', width: (r.w + pad * 2) + 'px', height: (r.h + pt + pb) + 'px' });
  ring.classList.toggle('pulse', pulse);
  Object.assign(ar.style, { left: (r.x + Math.min(r.w, 360) - 10) + 'px', top: (r.y - 62) + 'px' }); ar.className = 'yt-ov on';
  return r;
}
function clearHighlight() { install(); document.getElementById('yt-ring').style.display = 'none'; document.getElementById('yt-arrow').className = 'yt-ov'; document.getElementById('yt-callout').className = 'yt-ov'; document.getElementById('yt-cap').className = 'yt-ov'; setEasyPill(window.__ytEasy || '', false); }

// tip → caption bar at the bottom; warn → dark card beside the field + red flag top-right
function callout(selector, { kind = 'tip', title, body, bad, good }) {
  install();
  if (kind === 'tip') {
    const cap = document.getElementById('yt-cap');
    cap.querySelector('.in').innerHTML = mark(body || title) + (title && body ? `<small>${esc(title)}</small>` : '');
    cap.className = 'yt-ov on'; return;
  }
  const r = rectOf(selector); const box = document.getElementById('yt-callout');
  box.querySelector('.k').textContent = title || ''; box.querySelector('.t').innerHTML = mark(body || '');
  box.querySelector('.b').innerHTML = ''; const ex = box.querySelector('.ex');
  ex.innerHTML = (bad ? `<div class="bad">${esc(bad)}</div>` : '') + (good ? `<div class="good">${esc(good)}</div>` : ''); ex.style.display = bad || good ? 'grid' : 'none';
  box.className = 'yt-ov on'; setEasyPill(window.__ytWarn || '⚠ 많이 틀리는 곳', true);
  if (!r) return;
  const vw = window.innerWidth, boxW = 500; let left = r.x + r.w + 28, top = r.y - 6;
  if (r.vx + r.w + 28 + boxW > vw) { left = Math.max(20, r.x + r.w - boxW); top = r.y + r.h + 22; }
  box.style.left = left + 'px'; box.style.top = top + 'px';
  // keep clear of the caption bar at the bottom: move above the field, or hide the caption if there is no room
  const h = box.offsetHeight, capTop = window.innerHeight - 170;
  if (top - window.scrollY + h > capTop) {
    const above = r.y - h - 22;
    if (above - window.scrollY > 90) box.style.top = above + 'px';
    else document.getElementById('yt-cap').className = 'yt-ov';
  }
}
// browser-style zoom of the page content (not the overlay) so form fields are readable on a phone
// sync marker: six small black/white squares (6 bits) in the bottom-left corner that change at every narration cue.
// After recording, lib/align.js finds the frame where each cue's pattern appears and places the voice there
// (the recorded video's clock can run slower than the real clock on busy machines). The marker is erased afterwards.
// Black/white only: video keeps brightness at full detail, while colours bleed into each other.
const MARK_COLORS = ['#000000', '#ffffff'];
function syncMark(n) {
  let m = document.getElementById('yt-mark');
  if (!m) { m = document.createElement('div'); m.id = 'yt-mark'; m.style.cssText = 'position:fixed;left:0;bottom:0;width:72px;height:12px;z-index:2147483647;display:flex;pointer-events:none'; m.innerHTML = '<b style="flex:1"></b>'.repeat(6); document.documentElement.appendChild(m); }
  [...m.children].forEach((el, i) => { el.style.background = MARK_COLORS[(n >> i) & 1]; });
}
function setZoom(z) { if (document.body) document.body.style.zoom = String(z || 1); }
function pause(text, sub) { install(); const p = document.getElementById('yt-pause'); p.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); p.className = 'yt-ov on'; }
function hidePause() { install(); document.getElementById('yt-pause').className = 'yt-ov'; }

// ticket card: { route:{from,fromCity,to,toCity}, title (may contain **em**), subtitle, meta:[{k,v}], stamp, flag, rightTitle, rightText, next:[...], brand }
function card(c) {
  install(); const el = document.getElementById('yt-card');
  const route = c.route ? `<div class="route"><div>${esc(c.route.from)}<small>${esc(c.route.fromCity || '')}</small></div><span class="pl">✈</span><div>${esc(c.route.to)}<small>${esc(c.route.toCity || '')}</small></div></div>` : '';
  const meta = (c.meta || []).map((m) => `<div><small>${esc(m.k)}</small><b>${esc(m.v)}</b></div>`).join('');
  const next = (c.next || []).map((n) => `<div>${esc(n)}</div>`).join('');
  el.innerHTML = `<div class="stripe"></div><div class="pass"><div class="l">${route}<h1>${mark(c.title || '')}</h1>${c.subtitle ? `<div class="sub">${esc(c.subtitle)}</div>` : ''}${meta ? `<div class="meta">${meta}</div>` : ''}${c.stamp ? `<div class="stamp">${esc(c.stamp).replace(/\n/g, '<br>')}</div>` : ''}</div>
    <div class="r"><div class="flag">${c.flag || ''}</div><h2>${esc(c.rightTitle || '')}</h2><p>${esc(c.rightText || '')}</p>${next ? `<div class="next">${next}</div>` : ''}<div class="bar"></div></div></div><div class="brand">${esc(c.brand || '▶ 따라하면 끝')}</div>`;
  el.className = 'yt-ov on';
}
function hideCard() { install(); document.getElementById('yt-card').className = 'yt-ov'; }
function moveCursor(selector) { install(); const r = rectOf(selector); const cur = document.getElementById('yt-cursor'); if (!r) return; cur.style.display = 'block'; cur.style.left = (r.vx + Math.min(r.w / 2, 40)) + 'px'; cur.style.top = (r.vy + r.h / 2) + 'px'; }
function clickCursor() { const cur = document.getElementById('yt-cursor'); cur.classList.remove('click'); void cur.offsetWidth; cur.classList.add('click'); }
function setStrings(easy, warn) { window.__ytEasy = easy; window.__ytWarn = warn; setEasyPill(easy, false); }

module.exports = {
  bundle: `
    window.__ytOverlay = (function(){
      const OVERLAY_CSS = ${JSON.stringify(OVERLAY_CSS)}; const CURSOR_SVG = ${JSON.stringify(CURSOR_SVG)};
      ${install.toString()} const esc = ${esc.toString()}; const mark = ${mark.toString()};
      ${setStep.toString()} ${setEasyPill.toString()} ${findEl.toString()} ${fieldUnit.toString()} ${rectOf.toString()} ${highlight.toString()} ${clearHighlight.toString()}
      ${callout.toString()} ${pause.toString()} ${hidePause.toString()} ${card.toString()} ${hideCard.toString()} ${moveCursor.toString()} ${clickCursor.toString()} ${setStrings.toString()} ${setZoom.toString()} const MARK_COLORS = ${JSON.stringify(MARK_COLORS)}; ${syncMark.toString()}
      return { install, setStep, setEasyPill, setStrings, highlight, clearHighlight, callout, pause, hidePause, card, hideCard, moveCursor, clickCursor, setZoom, mark: syncMark };
    })();
  `,
};
