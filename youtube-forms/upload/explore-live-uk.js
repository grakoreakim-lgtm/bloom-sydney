#!/usr/bin/env node
// Explore the live UK ETA web application (GOV.UK → apply-for-an-eta.homeoffice.gov.uk) with FICTIONAL sample data,
// to map the real pages for forms/uk-eta-live-steps.js. Adapted from upload/explore-live.js (SGAC).
//   node upload/explore-live-uk.js            # visible browser window, human pace (default)
//   node upload/explore-live-uk.js --headless
// Output: out/explore/uk-eta/{map.txt, NN-*.png, NN-*.html}
//
// Safety: fresh temporary browser profile (Playwright default, no user-data dir). For each page it first presses
// Continue on the EMPTY page (to record the validation messages), then answers with the fictional sample traveller
// and continues. It STOPS — without touching anything — at: an email/SMS code box, any file upload or camera step,
// a payment / submit / "send" button, a CAPTCHA, a password / account page, or any page it has no rule for.
// It never retries in a loop: one pass, then it closes.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.join(__dirname, '..', 'out', 'explore', 'uk-eta'); fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'map.txt'), s + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const headless = process.argv.includes('--headless');
const START = 'https://www.gov.uk/eta/apply';
let shot = 0;
const snap = async (page, name) => {
  const n = String(++shot).padStart(2, '0');
  await page.screenshot({ path: path.join(OUT, `${n}-${name}.png`), fullPage: true });
  fs.writeFileSync(path.join(OUT, `${n}-${name}.html`), (await page.content()).slice(0, 400000));
  log(`  [shot] ${n}-${name}.png`);
};

// fictional sample traveller (same person as forms/uk-eta.js)
const S = { email: 'sample.traveller@example.com', familyName: 'HONG', givenName: 'GILDONG' };

async function describe(page, label) {
  log(`\n=== ${label} — ${page.url()}`);
  log(`  title: ${await page.title()}`);
  const heads = await page.$$eval('h1, h2, legend, .govuk-caption-l, .govuk-caption-xl', (hs) => hs.map((h) => `${h.tagName.toLowerCase()}: ${h.innerText.trim().replace(/\s+/g, ' ')}`).filter((x) => x.length > 4));
  heads.slice(0, 12).forEach((h) => log('  ' + h));
  const items = await page.$$eval('input, select, textarea, button, a.govuk-button, [role="button"]', (els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0) && !['radio', 'checkbox', 'file'].includes(e.type)) return null;
    if (e.type === 'hidden') return null;
    const lab = (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)?.innerText) || e.closest('label')?.innerText || e.getAttribute('aria-label') || '';
    const hint = e.getAttribute('aria-describedby') ? e.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id)?.innerText || '').join(' ') : '';
    const opts = e.tagName === 'SELECT' ? ` options(${e.options.length})=[${[...e.options].slice(0, 6).map((o) => o.text.trim()).join(' | ')}…]` : '';
    return `${e.tagName.toLowerCase()}${e.type ? '[' + e.type + ']' : ''} id="${e.id}" name="${e.getAttribute('name') || ''}" value="${(e.type === 'radio' || e.type === 'checkbox' ? e.value : '').slice(0, 40)}" ac="${e.getAttribute('autocomplete') || ''}" label="${lab.trim().replace(/\s+/g, ' ').slice(0, 90)}" hint="${hint.trim().replace(/\s+/g, ' ').slice(0, 120)}" text="${(e.tagName === 'BUTTON' || e.tagName === 'A' ? e.innerText : '').trim().replace(/\s+/g, ' ').slice(0, 50)}"${opts}`;
  }).filter(Boolean));
  items.forEach((i) => log('  ' + i));
  const errs = await page.$$eval('.govuk-error-summary, .govuk-error-message, [role="alert"]', (es) => es.map((e) => e.innerText.trim().replace(/\s+/g, ' ')).filter(Boolean));
  if (errs.length) log('  errors: ' + [...new Set(errs)].join(' / '));
  const frames = page.frames().map((f) => f.url()).filter((u) => u && u !== 'about:blank' && u !== page.url());
  if (frames.length) log('  frames: ' + frames.join(' | '));
  log('  --- text ---\n' + (await page.locator('main, body').first().innerText().catch(() => '')).replace(/\n{2,}/g, '\n').slice(0, 2500).split('\n').map((l) => '    ' + l).join('\n'));
}

// why we must stop on this page (null = ok to go on)
async function stopReason(page) {
  const t = (await page.locator('body').innerText().catch(() => '')).toLowerCase();
  if (await page.locator('input[type=file]').count()) return 'file upload (photo / passport) — never upload anything';
  if (await page.locator('input[type=password]').count()) return 'password / account page';
  if (page.frames().some((f) => /captcha|recaptcha|hcaptcha|arkose|turnstile/i.test(f.url()))) return 'CAPTCHA';
  if (/enter (the|your) (security |verification |6-digit |6 digit )?code|we('ve| have) sent (a|an|you)|check your email/.test(t)) return 'email/SMS code — sample address cannot receive it';
  if (await page.locator('button, a.govuk-button, input[type=submit]', { hasText: /pay|submit|send application|confirm and send/i }).count()) return 'pay / submit button';
  if (/card number|payment details|apple pay|google pay/.test(t) && /£\s?\d/.test(t)) return 'payment page';
  if (/camera|take a photo|scan your/.test(t) && await page.locator('video').count()) return 'camera / face scan';
  return null;
}

const cont = (page) => page.locator('button, a.govuk-button, input[type=submit]', { hasText: /^\s*(continue|continue application|start now|start|next|save and continue)\s*$/i }).first();

async function pickRadio(page, re) {
  const labs = page.locator('label.govuk-radios__label, label.govuk-checkboxes__label, .govuk-radios label');
  const texts = (await labs.allInnerTexts()).map((x) => x.trim());
  const i = texts.findIndex((x) => re.test(x));
  log(`  radios: [${texts.join(' | ')}] → ${i >= 0 ? texts[i] : 'NO MATCH'}`);
  if (i < 0) return false;
  await labs.nth(i).click(); await sleep(700); return true;
}
async function typeIn(page, sel, v) { const el = page.locator(sel).first(); await el.click(); await el.fill(''); await el.pressSequentially(v, { delay: 90 }); await sleep(500); log(`  typed ${sel} = ${v}`); }

// answer rules: first one whose regex matches the page heading/legend text wins. Return false = no answer → stop.
const RULES = [
  { re: /who are you applying for|applying for yourself|are you applying for/i, act: (p) => pickRadio(p, /myself|yourself|^me$|for me/i) },
  { re: /how (do you want|would you like) to apply|use the (uk eta )?app|apply (online|using)/i, act: (p) => pickRadio(p, /online|website|continue online|this website|web/i) },
  { re: /email/i, act: async (p) => {
    const boxes = p.locator('input[type=email], input[name*=mail i], input[id*=mail i], input[autocomplete=email]');
    const n = await boxes.count(); if (!n) return false;
    for (let i = 0; i < n; i++) { const b = boxes.nth(i); if (await b.isVisible()) { await b.click(); await b.fill(''); await b.pressSequentially(S.email, { delay: 80 }); await sleep(400); } }
    log(`  typed ${n} email box(es) = ${S.email}`); return true;
  } },
];

async function answer(page) {
  const head = (await page.$$eval('h1, legend', (hs) => hs.map((h) => h.innerText).join(' | ')).catch(() => '')).trim();
  for (const r of RULES) if (r.re.test(head)) { log(`  rule ${r.re} ← "${head.slice(0, 100)}"`); return r.act(page); }
  // info-only pages (no inputs) can just be continued
  const inputs = await page.locator('input:visible:not([type=hidden]), select:visible, textarea:visible').count();
  if (!inputs) { log('  info page (no inputs) → continue'); return true; }
  log(`  NO RULE for "${head.slice(0, 120)}" — stopping here (add a rule after reading the map)`); return false;
}

(async () => {
  fs.writeFileSync(path.join(OUT, 'map.txt'), `explore-live-uk ${new Date().toISOString()}\n`);
  const browser = await chromium.launch({ headless, slowMo: headless ? 0 : 120 });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-GB' });
  const page = await ctx.newPage();
  await page.goto(START, { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2500);
  // GOV.UK cookie banner: reject additional cookies
  await page.locator('button', { hasText: /reject additional cookies/i }).first().click({ timeout: 3000 }).catch(() => {});
  await describe(page, 'GOV.UK /eta/apply'); await snap(page, 'govuk-apply');
  const start = page.locator('a', { hasText: /^\s*Start now\s*$/i }).first();
  log(`  Start now → ${await start.getAttribute('href')}`);
  await start.click(); await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {}); await sleep(3500);

  for (let n = 1; n <= 30; n++) {
    await page.locator('button', { hasText: /reject (additional|analytics) cookies|reject cookies/i }).first().click({ timeout: 1500 }).catch(() => {});
    await describe(page, `SERVICE PAGE ${n}`); await snap(page, `p${n}`);
    const why = await stopReason(page);
    if (why) { log(`\n■ STOP at page ${n}: ${why}`); break; }
    // validation: press Continue on the empty page once (pages with inputs only), record the errors
    const hasInputs = await page.locator('input:visible:not([type=hidden]), select:visible, textarea:visible').count();
    const c = cont(page);
    if (!(await c.count())) {
      // app-push pages have no Continue — the way on for the web route is a text link
      const fwd = page.locator('a', { hasText: /cannot apply on the (UK ETA )?app|continue (application )?online|continue on (this|the) website|apply online( instead)?|use the website/i }).first();
      if (await fwd.count()) { log(`  no Continue → link "${(await fwd.innerText()).trim()}" (${await fwd.getAttribute('href')})`); await fwd.click(); await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {}); await sleep(3000); continue; }
      log(`\n■ STOP at page ${n}: no Continue button`); break;
    }
    if (hasInputs) {
      const url = page.url(); await c.click(); await sleep(2000);
      if (page.url() === url) { const errs = await page.$$eval('.govuk-error-summary li, .govuk-error-message', (es) => es.map((e) => e.innerText.trim().replace(/\s+/g, ' '))); log(`  validation (empty): ${[...new Set(errs)].join(' / ') || '(none shown)'}`); }
      else { log('  (continued without input — no validation)'); continue; }
    }
    if (!(await answer(page))) { log(`\n■ STOP at page ${n}: no answer rule`); break; }
    await sleep(800); await snap(page, `p${n}-filled`);
    const before = page.url();
    await cont(page).click(); await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {}); await sleep(3000);
    if (page.url() === before) {
      const errs = await page.$$eval('.govuk-error-summary li, .govuk-error-message', (es) => es.map((e) => e.innerText.trim().replace(/\s+/g, ' ')));
      if (errs.length) { log(`  still on page after answer — errors: ${[...new Set(errs)].join(' / ')}`); log(`\n■ STOP at page ${n}: answer rejected`); await snap(page, `p${n}-rejected`); break; }
    }
  }
  await sleep(1500);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
