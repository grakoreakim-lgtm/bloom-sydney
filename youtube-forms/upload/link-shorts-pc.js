#!/usr/bin/env node
// Run on YOUR PC (not on GitHub): sets each Short's "Related video" to its full tutorial in YouTube Studio.
// YouTube has no API for this, so it drives Studio in a browser that stays signed in to your Google account.
//
//   cd youtube-forms
//   git pull                        (gets the latest plan/shorts.json)
//   node upload/link-shorts-pc.js            # first time: a browser opens → sign in to grakorea.kim@gmail.com once
//   node upload/link-shorts-pc.js            # daily run on macOS (visible window: Studio rejects headless Chrome there, 2026-12-04)
//   node upload/link-shorts-pc.js --headless # Windows only (the daily Windows task)
//
// Reads plan/shorts.json  { "<shortId>": { "main": "<videoId>", "channel": "ko"|"en"|"wren"|… } }
// Remembers what is done in ~/.follow-done-studio/linked.json, so each Short is handled once.
// It only sets the related video and saves — it never deletes, publishes or changes anything else.
//
// Brand channels: opening studio.youtube.com/channel/<id> in a fresh profile is refused ("권한이 없습니다"), so before each
// Short the script switches the account on https://www.youtube.com/channel_switcher (clicks the ytd-account-item-renderer
// of the target channel: exact channel-id href first, else the exact @handle line from config.channelHandles, else the
// EXACT channel-name line from config.channelTitles / brands — never a substring, so "Copy My Screen" cannot pick
// "Copy My Screen: Gov Edition") and only then opens Studio. Mac note: the profile can be open in ONE process at a time — sign in from a normal
// Chrome window (open -na "Google Chrome" --args --user-data-dir=$HOME/.follow-done-studio/browser --use-mock-keychain),
// not a Playwright window, then run this script.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PROFILE = path.join(os.homedir(), '.follow-done-studio');
const DONE = path.join(PROFILE, 'linked.json');
const headless = process.argv.includes('--headless');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.ci.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { related: /관련 동영상|Related video|Related content/i, save: /^\s*(저장|Save)\s*$/i, done: /^\s*(완료|Done|선택|Select|확인|OK)\s*$/i, signin: /accounts\.google\.com/ };
// Studio's one-time welcome dialog ("YouTube 스튜디오에 오신 것을 환영합니다" + 계속) covers the edit page, so every click timed out:
// channel mdko failed this way every day from 12-12 to 12-22 (all fail-*.png show it). Close it with its own button.
const WELCOME = { text: /YouTube\s*스튜디오에 오신 것을 환영합니다|Welcome to YouTube Studio/i, ok: /^\s*(계속|Continue|시작하기|Get started)\s*$/i };
async function closeWelcome(page) {
  for (let i = 0; i < 2; i++) {
    if (!(await page.getByText(WELCOME.text).first().isVisible().catch(() => false))) return;
    const ok = page.getByRole('button', { name: WELCOME.ok }).first();
    if (await ok.count()) await ok.click({ timeout: 5000 }).catch(() => {}); else await page.keyboard.press('Escape').catch(() => {});
    console.log('  ↺ closed the "Welcome to YouTube Studio" dialog'); await sleep(1500);
  }
}

async function titleOf(id) {
  try { const r = await fetch(`https://www.youtube.com/oembed?url=https://youtu.be/${id}&format=json`); if (r.ok) return (await r.json()).title; } catch {}
  return null;
}

// switch the signed-in Google account to the YouTube channel <ch> via the channel switcher (once per channel change)
let currentChannel = null;
async function switchChannel(page, ch) {
  if (currentChannel === ch) return;
  const chId = cfg.channelIds?.[ch] || null, handle = cfg.channelHandles?.[ch] || null, name = cfg.channelTitles?.[ch] || cfg.brands?.[ch] || null;
  if (!chId && !handle && !name) throw new Error(`channel "${ch}": no channelIds / channelHandles / channelTitles entry in config.ci.json`);
  await page.goto('https://www.youtube.com/channel_switcher', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {}); await sleep(2000);
  const items = page.locator('ytd-account-item-renderer');
  await items.first().waitFor({ timeout: 20000 });
  let pick = null;
  // 1) exact channel id in the item's link (href ends with /channel/<id>)
  if (chId) { const byId = items.filter({ has: page.locator(`a[href$="/channel/${chId}"], a[href*="/channel/${chId}?"], a[href*="/channel/${chId}/"]`) }); if (await byId.count() === 1) pick = byId.first(); }
  // 2) exact @handle line, 3) exact channel-name line — whole line equality only, never a substring
  if (!pick && (handle || name)) {
    const texts = (await items.allInnerTexts()).map((t) => t.split('\n').map((x) => x.trim()).filter(Boolean));
    const exact = (want) => { const hits = texts.map((ls, i) => (ls.some((l) => l.toLowerCase() === want.toLowerCase()) ? i : -1)).filter((i) => i >= 0); return hits.length === 1 ? hits[0] : -1; };
    let i = handle ? exact(handle) : -1;
    if (i < 0 && name) i = exact(name);
    if (i >= 0) pick = items.nth(i);
  }
  if (!pick) throw new Error(`channel_switcher: no single account item matches "${ch}" exactly (${chId || handle || name}) — fill channelIds/channelHandles in config.ci.json`);
  await pick.click(); await page.waitForLoadState('networkidle').catch(() => {}); await sleep(2500);
  currentChannel = ch; console.log(`  ↻ switched to channel ${ch}`);
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'plan', 'shorts.json'), 'utf8'));
  const done = fs.existsSync(DONE) ? JSON.parse(fs.readFileSync(DONE, 'utf8')) : {};
  let todo = Object.entries(map).filter(([sid, m]) => !done[sid] || done[sid].main !== m.main);   // also redo a Short whose target changed (replace.js, shortFunnel)
  // Google signs the profile out after many channel switches (2026-12-06: ~45 in 80 min). Group the Shorts by channel so each
  // channel is switched to once, and visit at most MAX_SWITCH_CHANNELS channels per run; the rest wait for the next run.
  const MAX_SWITCH_CHANNELS = 6, chans = [...new Set(todo.map(([, m]) => m.channel))];
  if (chans.length > MAX_SWITCH_CHANNELS) console.log(`  (channels this run: ${chans.slice(0, MAX_SWITCH_CHANNELS).join(', ')}; later: ${chans.slice(MAX_SWITCH_CHANNELS).join(', ')})`);
  todo = todo.filter(([, m]) => chans.indexOf(m.channel) < MAX_SWITCH_CHANNELS).sort((a, b) => chans.indexOf(a[1].channel) - chans.indexOf(b[1].channel));
  console.log(`Shorts to link: ${todo.length} (already linked: ${Object.keys(done).length})`);
  if (!todo.length) return;

  // a separate, persistent browser profile: you sign in once, it stays signed in
  const ctx = await chromium.launchPersistentContext(path.join(PROFILE, 'browser'), {
    headless, viewport: { width: 1400, height: 900 }, locale: 'ko-KR',
    ...(process.platform === 'win32' || process.platform === 'darwin' ? { channel: 'chrome' } : {}),
  }).catch(() => chromium.launchPersistentContext(path.join(PROFILE, 'browser'), { headless, viewport: { width: 1400, height: 900 }, locale: 'ko-KR' }));
  const page = ctx.pages()[0] || await ctx.newPage();

  await page.goto('https://studio.youtube.com', { waitUntil: 'domcontentloaded' });
  if (T.signin.test(page.url())) {
    if (headless) { console.log('✖ Not signed in. Run once without --headless and sign in to grakorea.kim@gmail.com (on a Mac: in a normal Chrome window on this profile, see the header comment).'); await ctx.close(); process.exit(2); }
    console.log('→ Sign in to grakorea.kim@gmail.com in the browser window (only needed once). Waiting up to 5 minutes…');
    await page.waitForURL(/studio\.youtube\.com/, { timeout: 300000 });
  }

  let ok = 0, fail = 0;
  for (const [sid, m] of todo) {
    const mainTitle = await titleOf(m.main);
    console.log(`\n● Short ${sid} → main ${m.main} (${mainTitle || 'title unknown'}) [${m.channel}]`);
    try {
      // open the Short's edit page as the owning channel: switch the account first (Studio's /channel/<id> URL is refused)
      await switchChannel(page, m.channel);
      await page.goto(`https://studio.youtube.com/video/${sid}/edit`, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle').catch(() => {}); await sleep(3000);
      // Studio sometimes shows a transient "오류가 발생했습니다" page: reload up to twice before giving up.
      for (let r = 0; r < 2; r++) {
        const txt = await page.evaluate(() => document.body.innerText).catch(() => '');
        if (!/오류가 발생했습니다|Something went wrong/.test(txt)) break;
        await sleep(5000); await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
        await page.waitForLoadState('networkidle').catch(() => {}); await sleep(4000);
      }

      await closeWelcome(page);

      // 1) the "Related video" field
      const trigger = page.getByText(T.related).first();
      await trigger.scrollIntoViewIfNeeded({ timeout: 15000 }); await sleep(500);
      await trigger.click(); await sleep(2000);

      // 2) the picker: search (if there is a box) and choose the main video by its id or title
      const box = page.locator('ytcp-dialog input, tp-yt-paper-dialog input, [role="dialog"] input').first();
      // Studio search matches whole words only: cut at a word boundary, and retry with fewer words if nothing shows (EN fails 2026-12-05).
      const words = (mainTitle || '').replace(/[|:()\[\]!?"]/g, ' ').split(/\s+/).filter(Boolean);
      const idSel = `[role="dialog"] a[href*="${m.main}"], ytcp-dialog a[href*="${m.main}"], [role="dialog"] img[src*="${m.main}"], ytcp-dialog img[src*="${m.main}"]`;
      if (words.length && await box.count()) {
        for (const n of [6, 3]) {
          await box.fill(words.slice(0, n).join(' ')); await sleep(3000);
          if (await page.locator(idSel).count()) break;
        }
      }
      let pick = page.locator(idSel).first();
      if (!(await pick.count()) && mainTitle) pick = page.locator('[role="dialog"], ytcp-dialog, tp-yt-paper-dialog').getByText(mainTitle.slice(0, 30), { exact: false }).first();
      await pick.click({ timeout: 15000 }); await sleep(1200);
      const confirm = page.locator('[role="dialog"] button, ytcp-dialog ytcp-button, tp-yt-paper-dialog ytcp-button').filter({ hasText: T.done }).first();
      if (await confirm.count()) { await confirm.click().catch(() => {}); await sleep(1200); }

      // 3) save the video details
      const save = page.locator('ytcp-button#save, #save, button').filter({ hasText: T.save }).first();
      await save.click({ timeout: 15000 }); await sleep(3500);

      done[sid] = { main: m.main, at: new Date().toISOString() };
      fs.writeFileSync(DONE, JSON.stringify(done, null, 1));
      ok++; console.log('  ✔ linked');
    } catch (e) {
      fail++;
      const shot = path.join(PROFILE, `fail-${sid}.png`);
      await page.screenshot({ path: shot, fullPage: false }).catch(() => {});
      console.log(`  ✖ ${e.message.split('\n')[0]}  (screenshot: ${shot})`);
    }
  }
  console.log(`\ndone — ${ok} linked, ${fail} failed`);
  await ctx.close();
  if (fail) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
