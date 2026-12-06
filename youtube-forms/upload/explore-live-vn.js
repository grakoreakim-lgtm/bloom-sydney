#!/usr/bin/env node
// Explore the live Vietnam e-Visa wizard (evisa.gov.vn) with FICTIONAL sample data, to map the real controls.
// Headed, at human pace, in a fresh temporary browser profile (Playwright's default non-persistent context).
// Home → "Apply now" → instructions note (2 ticks) → Next → the one-page application form.
// Maps every field, opens every drop-down and lists its options, fills the form with the sample traveller,
// and NEVER uploads a photo/passport image. "Next" at the bottom is pressed at most twice (empty / filled) only to read
// the validation messages, with every non-GET request blocked so nothing can be sent. Never Submit/Pay, no CAPTCHA.
// Output: out/explore/vn-evisa/{map.txt, *.png, *.html}
//   node upload/explore-live-vn.js            (add --headless on a machine without a display)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.join(__dirname, '..', 'out', 'explore', 'vn-evisa'); fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'map.txt'), s + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let shot = 0;
const { throttleAssets } = require('../lib/live-throttle');
const snap = async (page, name, full = true) => { const f = path.join(OUT, `${String(++shot).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f, fullPage: full }); log(`  [shot] ${path.basename(f)}`); };
const pad = (n) => String(n).padStart(2, '0');
const day = (offset) => { const d = new Date(Date.now() + offset * 864e5); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };


async function describe(page, label) {
  log(`\n=== ${label} — ${page.url()}`);
  const items = await page.$$eval('.ant-form-item', (els) => els.map((it) => {
    const r = it.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return null;
    const lab = it.querySelector('.ant-form-item-label label');
    const ctl = [...it.querySelectorAll('input, textarea, .ant-select, .ant-picker, .ant-radio-group, .ant-checkbox-wrapper')].map((c) => `${c.tagName.toLowerCase()}${c.type ? '[' + c.type + ']' : ''}#${c.id}${c.readOnly ? '(ro)' : ''}${c.maxLength > 0 && c.maxLength < 1000 ? '(max' + c.maxLength + ')' : ''}`);
    const err = it.querySelector('.ant-form-item-explain')?.innerText?.trim().replace(/\s+/g, ' ') || '';
    return `y=${Math.round(r.top + scrollY)} req=${!!lab?.classList.contains('ant-form-item-required')} label="${(lab?.innerText || it.innerText.split('\n')[0] || '').trim().replace(/\s+/g, ' ').slice(0, 100)}" :: ${ctl.join(' , ')}${err ? '  ERR="' + err + '"' : ''}`;
  }).filter(Boolean));
  items.forEach((i) => log('  ' + i));
  const radios = await page.$$eval('.ant-radio-group', (gs) => gs.filter((g) => g.getBoundingClientRect().width > 0).map((g) => {
    let row = g; for (let i = 0; i < 4 && row.parentElement && row.innerText.trim() === g.innerText.trim(); i++) row = row.parentElement;
    const q = row.innerText.replace(g.innerText, '').trim().split('\n')[0];
    return `id="${g.id}" q="${q.slice(0, 110)}" options=[${[...g.querySelectorAll('label')].map((l) => l.innerText.trim() + (l.querySelector('input:checked') ? '*' : '')).join(' | ')}]`;
  }));
  radios.forEach((g) => log('  radio ' + g));
  const checks = await page.$$eval('.ant-checkbox-wrapper', (cs) => cs.filter((c) => c.getBoundingClientRect().width > 0).map((c) => `checkbox id="${c.querySelector('input')?.id || ''}" ${c.querySelector('input:checked') ? '[x]' : '[ ]'} "${c.innerText.trim().replace(/\s+/g, ' ').slice(0, 120)}"`));
  checks.forEach((c) => log('  ' + c));
}

// Ant Design select: open it, optionally type to search, collect every option (virtual list → scroll), pick one
async function antSelect(page, id, typed, want, { collect = true } = {}) {
  const res = { id, options: [], picked: null };
  try {
    const input = page.locator(`#${id}`);
    const box = input.locator('xpath=ancestor::div[contains(@class,"ant-select")][1]');
    await box.scrollIntoViewIfNeeded(); await box.click({ timeout: 8000 }); await sleep(900);
    if (typed) { await input.pressSequentially(typed, { delay: 120 }); await sleep(1500); }
    const dd = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
    await dd.waitFor({ timeout: 8000 });
    const seen = new Set();
    if (collect) {
      const holder = dd.locator('.rc-virtual-list-holder').first();
      for (let i = 0; i < 80; i++) {
        (await dd.locator('.ant-select-item-option').allInnerTexts()).forEach((t) => seen.add(t.trim()));
        if (!(await holder.count())) break;
        const done = await holder.evaluate((h) => { const before = h.scrollTop; h.scrollTop += 200; return h.scrollTop === before; });
        await sleep(120); if (done) { (await dd.locator('.ant-select-item-option').allInnerTexts()).forEach((t) => seen.add(t.trim())); break; }
      }
      await dd.locator('.rc-virtual-list-holder').first().evaluate((h) => { h.scrollTop = 0; }).catch(() => {});
      await sleep(300);
    }
    res.options = [...seen];
    log(`  select #${id}${typed ? ' typed "' + typed + '"' : ''} → ${res.options.length} options: ${res.options.slice(0, 60).join(' | ')}${res.options.length > 60 ? ' …' : ''}`);
    if (want) {
      // scroll until the wanted option is rendered, then click it
      for (let i = 0; i < 80; i++) {
        const texts = (await dd.locator('.ant-select-item-option').allInnerTexts()).map((t) => t.trim());
        const idx = texts.findIndex((t) => want.test(t));
        if (idx >= 0) { await dd.locator('.ant-select-item-option').nth(idx).click(); res.picked = texts[idx]; break; }
        const holder = dd.locator('.rc-virtual-list-holder').first(); if (!(await holder.count())) break;
        const done = await holder.evaluate((h) => { const b = h.scrollTop; h.scrollTop += 150; return h.scrollTop === b; }); await sleep(120); if (done) break;
      }
      log(`    picked: ${res.picked || 'NONE'}  → shows "${(await box.locator('.ant-select-selection-item').first().innerText().catch(() => '')).trim()}"`);
      if (!res.picked) await page.keyboard.press('Escape');
    } else await page.keyboard.press('Escape');
    await sleep(600);
  } catch (e) { log(`  select #${id} FAILED: ${e.message.split('\n')[0]}`); await page.keyboard.press('Escape').catch(() => {}); }
  return res;
}

async function text(page, id, v) {
  try { const el = page.locator(`#${id}`); await el.scrollIntoViewIfNeeded(); await el.click(); await el.fill(''); await el.pressSequentially(v, { delay: 70 }); await sleep(250); log(`  text #${id} = "${await el.inputValue()}"`); }
  catch (e) { log(`  text #${id} FAILED: ${e.message.split('\n')[0]}`); }
}

async function date(page, id, v) {
  try {
    const el = page.locator(`#${id}`); await el.scrollIntoViewIfNeeded(); await el.click(); await sleep(500);
    await el.fill(''); await el.pressSequentially(v, { delay: 90 }); await sleep(400); await el.press('Enter'); await sleep(500);
    const disabled = await page.locator('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden) .ant-picker-cell-disabled').count().catch(() => 0);
    await page.keyboard.press('Escape').catch(() => {}); await sleep(300);
    log(`  date #${id} typed "${v}" → value "${await el.inputValue()}"${disabled ? ' (picker shows disabled cells)' : ''}`);
  } catch (e) { log(`  date #${id} FAILED: ${e.message.split('\n')[0]}`); }
}

async function selectorPath(page, loc) {
  return loc.evaluate((e) => { const out = []; for (let n = e; n && n !== document.body && out.length < 7; n = n.parentElement) out.push(n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).slice(0, 3).join('.') : '')); return out.join(' < '); });
}

async function pressNextBlocked(page, label) {
  // abort every POST/PUT/PATCH/DELETE while we press Next — nothing can be sent
  const guard = (route) => { const r = route.request(); if (r.method() !== 'GET') { log(`  [blocked ${r.method()}] ${r.url().slice(0, 120)}`); return route.abort(); } return route.fallback(); };
  await page.route('**/*', guard);
  // the form's Next (the note's Next stays in the DOM, hidden): last rendered <button> whose text is Next
  const info = await page.$$eval('button', (bs) => bs.map((b, i) => ({ i, w: b.getBoundingClientRect().width, t: b.innerText.trim(), html: b.outerHTML.slice(0, 160) })));
  const cand = info.filter((b) => b.w > 0 && /^next$/i.test(b.t));
  log(`  Next candidates: ${JSON.stringify(cand)}`);
  if (!cand.length) { log('  no visible Next found'); await page.unroute('**/*', guard); return; }
  const next = page.locator('button').nth(cand[cand.length - 1].i);
  if (await next.isDisabled()) { log('  Next is DISABLED (it unlocks only after the final declaration is ticked) — not pressed'); await page.unroute('**/*', guard); return; }
  log(`\n--- pressing Next (${label}); writes blocked. Next is: ${await selectorPath(page, next)}`);
  await next.scrollIntoViewIfNeeded(); await sleep(800); await next.click(); await sleep(3500);
  log(`  url after Next: ${page.url()}`);
  const msgs = await page.$$eval('.ant-message, .ant-notification, .ant-modal-wrap:not([style*="display: none"]) .ant-modal-body, .ant-form-item-explain-error', (es) => es.filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.innerText.trim().replace(/\s+/g, ' ').slice(0, 200)).filter(Boolean));
  log(`  messages: ${[...new Set(msgs)].join(' / ') || '(none)'}`);
  await page.unroute('**/*', guard);
}

(async () => {
  fs.writeFileSync(path.join(OUT, 'map.txt'), `# explore-live-vn ${new Date().toISOString()}\n`);
  const headless = process.argv.includes('--headless');
  const browser = await chromium.launch({ headless, slowMo: 90 });          // fresh temp profile, nothing signed in
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
  const page = await ctx.newPage();
  await throttleAssets(page, log);
  page.on('response', (r) => { if (r.status() >= 400) log(`  [http ${r.status()}] ${r.request().method()} ${r.url().split('?')[0].slice(0, 120)}`); });
  page.on('pageerror', (e) => log(`  [pageerror] ${e.message.slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') log(`  [console.error] ${m.text().slice(0, 160)}`); });
  page.on('request', (r) => { if (r.resourceType() === 'xhr' || r.resourceType() === 'fetch') fs.appendFileSync(path.join(OUT, 'requests.txt'), `${r.method()} ${r.url().split('?')[0]}\n`); });
  fs.writeFileSync(path.join(OUT, 'requests.txt'), '');

  // ---- home ----
  await page.goto('https://evisa.gov.vn/', { waitUntil: 'networkidle', timeout: 60000 });
  // the SPA sometimes stays blank on first load: one reload (no loops — government sites flag retry storms)
  if (!(await page.locator('button:visible', { hasText: /apply now/i }).first().waitFor({ timeout: 30000 }).then(() => true).catch(() => false))) {
    log('  home stayed blank — one reload'); await page.reload({ waitUntil: 'networkidle', timeout: 60000 });
    await page.locator('button:visible', { hasText: /apply now/i }).first().waitFor({ timeout: 45000 });
  }
  await sleep(2000);
  await snap(page, 'home', false);
  const home = await page.locator('body').innerText();
  log('\n--- home text (fees etc.) ---\n' + home.split('\n').filter((l) => /fee|USD|90 days|refund|border gate|single|multiple/i.test(l)).join('\n'));
  log(`  visible checkbox wrappers on home before Apply: ${await page.locator('.ant-checkbox-wrapper:visible').count()}`);

  // ---- Apply now → note modal ----
  const apply = page.locator('button:visible', { hasText: /apply now/i }).first();
  log(`  Apply now: ${await selectorPath(page, apply)}`);
  await apply.click(); await sleep(2500);
  await snap(page, 'note', false);
  // the note is a custom dialog: take the nearest ancestor of its first checkbox that also holds the Next button
  const modal = page.locator('.ant-checkbox-wrapper:visible').first().locator('xpath=ancestor::div[.//button[normalize-space()="Next"]][1]');
  log(`  note modal: ${await selectorPath(page, modal)}`);
  fs.writeFileSync(path.join(OUT, 'note.txt'), await modal.innerText());
  log(`  note checkboxes: ${(await modal.locator('.ant-checkbox-wrapper').allInnerTexts()).join(' | ')}`);
  const mNext = modal.locator('button', { hasText: /^\s*Next\s*$/ });
  log(`  note Next disabled before ticks: ${await mNext.isDisabled()} — ${await selectorPath(page, mNext)}`);
  const cbs = modal.locator('.ant-checkbox-wrapper');
  for (let i = 0; i < await cbs.count(); i++) { await cbs.nth(i).click(); await sleep(700); }
  log(`  note Next disabled after ticks: ${await mNext.isDisabled()}`);
  await mNext.click(); await page.waitForLoadState('networkidle').catch(() => {}); await sleep(3500);
  log(`  url: ${page.url()}`);

  // ---- form, empty ----
  await snap(page, 'form-top', false);
  await describe(page, 'FORM (empty)'); await snap(page, 'form-empty');
  const imgs = await page.locator('text=FOREIGNER\'S IMAGES').locator('xpath=ancestor::*[self::section or self::div][3]').first().innerText().catch(() => '');
  log('\n--- images section text ---\n' + imgs.slice(0, 2500));
  log(`  file inputs: ${JSON.stringify(await page.$$eval('input[type=file]', (fs_) => fs_.map((f) => ({ id: f.id, accept: f.accept }))))}`);
  log(`  yes/no rows (.pt-5.border-b): ${JSON.stringify(await page.$$eval('.pt-5.border-b', (rs) => rs.map((r, i) => i + ': ' + r.innerText.split('\n')[0].slice(0, 70))))}`);
  log(`  section headings: ${JSON.stringify(await page.$$eval('.ant-collapse-header, h2, h3, .font-bold', (hs) => hs.filter((h) => h.getBoundingClientRect().width > 0).map((h) => h.innerText.trim().slice(0, 60)).filter((t) => /^\d\.|IMAGES/.test(t))))}`);
  const hidden = await page.$$eval('.ant-form-item', (els) => els.filter((e) => !(e.getBoundingClientRect().width > 0)).length);
  log(`  hidden form items: ${hidden}`);

  await pressNextBlocked(page, 'empty form');
  await describe(page, 'FORM (empty, after Next)'); await snap(page, 'form-empty-errors');

  // ---- fill with the fictional sample traveller (no uploads) ----
  log('\n=== filling (fictional sample) ===');
  await text(page, 'basic_ttcnHo', 'HONG');
  await text(page, 'basic_ttcnDemVaTen', 'GILDONG');
  await date(page, 'basic_ttcnNgayThangNamSinhStr', '15/05/1990');
  await antSelect(page, 'basic_ttcnGioiTinh', null, /^male$/i);
  await antSelect(page, 'basic_ttcnMaQt', null, null);                    // full list
  await antSelect(page, 'basic_ttcnMaQt', 'KOREA', /korea.*(south|republic)|republic of korea/i, { collect: true });
  await text(page, 'basic_ttcnEmail', 'sample.traveller@example.com');
  await text(page, 'basic_ttcnTonGiao', 'NONE');
  await text(page, 'basic_ttcnNoiSinh', 'SEOUL');
  await text(page, 'basic_ttcnConfirmEmail', 'sample.traveller@example.com');
  await describe(page, 'FORM after section 1');

  const entry = day(30), to = day(44);
  await date(page, 'basic_nddnTtdtTuNgayStr', entry);
  await date(page, 'basic_nddnTtdtDenNgayStr', to);
  await text(page, 'basic_hcSo', 'M12345678');
  await text(page, 'basic_hcNoiCap', 'MINISTRY OF FOREIGN AFFAIRS');
  await antSelect(page, 'basic_hcLoai', null, /ordinary/i);
  await date(page, 'basic_hcNgayCapStr', '01/01/2022');
  await date(page, 'basic_hcGiaTriDenStr', '31/12/2031');
  await text(page, 'basic_ttllDcThuongTru', '123 SAMPLE-RO, JONGNO-GU, SEOUL, KOREA');
  await text(page, 'basic_ttllDcLienHe', '123 SAMPLE-RO, JONGNO-GU, SEOUL, KOREA');
  await text(page, 'basic_ttllSdt', '821012345678');
  await text(page, 'basic_ttllLlHoTen', 'HONG GILSOON');
  await text(page, 'basic_ttllLlNoiOHienTai', '123 SAMPLE-RO, JONGNO-GU, SEOUL, KOREA');
  await text(page, 'basic_ttllLlSdt', '821087654321');
  await text(page, 'basic_ttllLlQuanHe', 'SISTER');
  await antSelect(page, 'basic_nnNgheNghiep', null, null);
  await antSelect(page, 'basic_ttcdMucDich', null, /touris/i);
  await date(page, 'basic_ttcdThoiGianNcStr', entry);
  await text(page, 'basic_ttcdSoNgayTamTru', '14');
  await antSelect(page, 'basic_ttcdTinhTp', null, /da nang|đà nẵng/i);
  await sleep(1500);
  await antSelect(page, 'basic_ttcdPhuongXa', null, /hai chau|hải châu/i);
  // "Residential address in Viet Nam" is an Ant AutoComplete (free text + suggestions): type, look for suggestions, Tab out
  try {
    const a = page.locator('#basic_ttcdDcTamTru'); await a.scrollIntoViewIfNeeded(); await a.click(); await sleep(600);
    await a.pressSequentially('123 EXAMPLE STREET, HAI CHAU', { delay: 90 }); await sleep(1800);
    const sug = await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').allInnerTexts().catch(() => []);
    log(`  autocomplete #basic_ttcdDcTamTru suggestions: ${sug.length ? sug.slice(0, 10).join(' | ') : '(none)'}`);
    await a.press('Tab'); await sleep(800);
    log(`  autocomplete value after Tab: "${await a.inputValue()}" / shown "${(await page.locator('#basic_ttcdDcTamTru').locator('xpath=ancestor::div[contains(@class,"ant-select")][1]').innerText()).trim()}"`);
  } catch (e) { log(`  address FAILED ${e.message.split('\n')[0]}`); }
  await antSelect(page, 'basic_ttcdNcCuaKhau', null, /da nang|đà nẵng/i);
  await antSelect(page, 'basic_ttcdXcCuaKhau', null, /da nang|đà nẵng/i);
  await antSelect(page, 'basic_kpbhMuaBaoHiem', null, null);
  await antSelect(page, 'basic_kpbhNguoiDamBao', null, null);
  await describe(page, 'FORM (filled, no uploads)');
  await snap(page, 'form-filled');
  fs.writeFileSync(path.join(OUT, 'form-filled.html'), (await page.content()).slice(0, 600000));

  // checkboxes near the end: temporary-residence commitment + final declaration (ticked); account checkbox untouched
  for (const re of [/Committed to declare temporary residence/i, /I hereby declare/i]) {
    try { const c = page.locator('.ant-checkbox-wrapper', { hasText: re }).first(); await c.scrollIntoViewIfNeeded(); await c.click(); await sleep(600); log(`  ticked: ${re}`); log(`    path: ${await selectorPath(page, c)}`); }
    catch (e) { log(`  tick ${re} FAILED ${e.message.split('\n')[0]}`); }
  }
  // untick "Agree to create account by email" before the Next press, so even a non-blocked request could not create one
  try { const acc = page.locator('.ant-checkbox-wrapper', { hasText: /create account/i }).first(); if (await acc.locator('input:checked').count()) { await acc.click(); log('  unticked "Agree to create account by email" (exploration only)'); } } catch (e) { log('  account untick FAILED ' + e.message.split('\n')[0]); }
  await describe(page, 'FORM (filled + ticks)');

  await pressNextBlocked(page, 'filled, no uploads');
  await describe(page, 'FORM (filled, after Next)'); await snap(page, 'form-filled-after-next');
  await snap(page, 'after-next-viewport', false);
  log('\n--- requests seen (xhr/fetch, unique) ---\n' + [...new Set(fs.readFileSync(path.join(OUT, 'requests.txt'), 'utf8').split('\n'))].join('\n'));
  // STOP here. No upload, no CAPTCHA, no Submit/Pay.
  await sleep(1500);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
