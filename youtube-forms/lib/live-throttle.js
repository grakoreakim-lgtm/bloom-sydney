// Polite loading for live sites whose web server rejects bursts of static files (evisa.gov.vn answers some of its
// ~40 parallel script preloads with HTTP 400, and one failed module leaves the whole app blank).
// Static assets matching `glob` are fetched at most `concurrency` at a time; a 400/429/5xx gets ONE more try after a
// short pause (no loops). Everything else passes through untouched.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function throttleAssets(page, log = () => {}, { glob = '**/assets/**', concurrency = 4 } = {}) {
  let active = 0; const queue = [];
  const acquire = () => new Promise((res) => { if (active < concurrency) { active++; res(); } else queue.push(res); });
  const release = () => { const next = queue.shift(); if (next) next(); else active--; };
  await page.route(glob, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    await acquire();
    try {
      let resp = await route.fetch().catch(() => null);
      if (!resp || resp.status() === 400 || resp.status() === 429 || resp.status() >= 500) {
        log(`  [asset ${resp ? resp.status() : 'error'} → one retry] ${route.request().url().split('?')[0].slice(-60)}`);
        await sleep(1500); resp = await route.fetch().catch(() => null);
      }
      if (resp) await route.fulfill({ response: resp }); else await route.abort();
    } catch (e) { await route.abort().catch(() => {}); }
    finally { release(); }
  });
}

module.exports = { throttleAssets };
