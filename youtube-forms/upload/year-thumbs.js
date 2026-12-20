#!/usr/bin/env node
// Change only the year badge on existing thumbnails (owner 2026-12-20: "썸네일 연도도 2027로 바꿔줘").
// For each video: download its current thumbnail (i.ytimg.com maxresdefault), find the white year badge in the top-right
// corner (thumbnail.js draws it at right:40px top:34px), paint a new badge with the same style and the new year over it,
// and save <out>/<id>.png. With --apply the new image is set as the thumbnail (thumbnails.set, 50 quota units each).
// A video whose badge is not found is skipped and reported (never a guessed overlay).
//   node upload/year-thumbs.js --videos ko:ID,ko:ID,en:ID --year 2027 --out thumbs [--apply] --config upload/config.ci.json
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const APPLY = argv.includes('--apply');
const YEAR = String(opt('year', '2027'));
const OUT = opt('out', 'thumbs'); fs.mkdirSync(OUT, { recursive: true });
const vids = String(opt('videos', '')).split(',').filter(Boolean).map((s) => { const [ch, id] = s.split(':'); return { ch, id }; });

async function fetchThumb(id) {
  for (const name of ['maxresdefault', 'sddefault', 'hqdefault']) {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/${name}.jpg`);
    if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); if (b.length > 2000) return { buf: b, name }; }
  }
  throw new Error('no thumbnail');
}

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const results = [];
  for (const v of vids) {
    try {
      const { buf, name } = await fetchThumb(v.id);
      fs.writeFileSync(path.join(OUT, `${v.id}.orig.jpg`), buf);
      const src = `data:image/jpeg;base64,${buf.toString('base64')}`;
      await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
        body{margin:0;width:1280px;height:720px;overflow:hidden;position:relative;font-family:"Pretendard","Noto Sans CJK KR","Noto Sans KR","Segoe UI",system-ui,sans-serif}
        img{position:absolute;left:0;top:0;width:1280px;height:720px}
        .year{position:absolute;display:none;background:#fff;color:#111;font-weight:900;font-size:44px;border-radius:14px;box-sizing:border-box;align-items:center;justify-content:center}
      </style></head><body><img id="i" src="${src}"><div class="year" id="y">${YEAR}</div></body></html>`, { waitUntil: 'load' });
      const box = await page.evaluate(() => {
        const img = document.getElementById('i'); const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, 1280, 720);
        const X0 = 980, Y0 = 0, W = 300, H = 160; const d = g.getImageData(X0, Y0, W, H).data;
        const white = (x, y) => { const i = ((y - Y0) * W + (x - X0)) * 4; return d[i] > 220 && d[i + 1] > 220 && d[i + 2] > 220; };
        // thumbnail.js puts the badge at right:40px top:34px: its right edge is near x=1239. Find a row inside its top padding
        // whose white run ends there, then walk up/down the left padding column (no digits there) to get the real edges.
        let row = -1, left = 9999, right = -1;
        for (let y = 30; y <= 46 && row < 0; y++) {
          let x = 1250; while (x > 1225 && !white(x, y)) x--;
          if (x <= 1225) continue;
          let s = x; while (s > X0 && white(s - 1, y)) s--;
          if (x - s >= 90) { row = y; left = s; right = x; }
        }
        if (row < 0) return null;
        // the first rows are shortened by the rounded corners: take the widest run a few rows lower (still above the digits)
        for (let y = row + 3; y <= row + 9; y++) {
          let x = 1250; while (x > 1225 && !white(x, y)) x--;
          if (x <= 1225) continue;
          let st = x; while (st > X0 && white(st - 1, y)) st--;
          if (x - st >= 90) { left = Math.min(left, st); right = Math.max(right, x); }
        }
        const col = left + 8;   // inside the left padding (digits start ~20px in)
        let top = row; while (top > 0 && white(col, top - 1)) top--;
        let bottom = row; while (bottom < 150 && white(col, bottom + 1)) bottom++;
        return { top, bottom, left, right };
      });
      if (!box || box.bottom - box.top < 40 || box.bottom - box.top > 90 || box.right > 1250) throw new Error(`year badge not found (${JSON.stringify(box)})`);
      // cover the old badge with 2px to spare (JPEG edges)
      const pad = 2; const b = { left: box.left - pad, top: box.top - pad, width: box.right - box.left + 1 + pad * 2, height: box.bottom - box.top + 1 + pad * 2 };
      await page.evaluate((b) => { const y = document.getElementById('y'); Object.assign(y.style, { display: 'flex', left: b.left + 'px', top: Math.max(0, b.top) + 'px', width: b.width + 'px', height: b.height + 'px' }); }, b);
      const out = path.join(OUT, `${v.id}.png`);
      await page.screenshot({ path: out, type: 'png' });
      let set = '';
      if (APPLY) {
        const { google } = require('googleapis'); const { authorize } = require('./auth');
        const yt = google.youtube({ version: 'v3', auth: await authorize(v.ch) });
        await yt.thumbnails.set({ videoId: v.id, media: { mimeType: 'image/png', body: fs.createReadStream(out) } });
        set = ' (set)';
      }
      console.log(`✔ ${v.ch} ${v.id} from ${name}, badge ${JSON.stringify(box)}${set}`); results.push(out);
    } catch (e) { console.log(`✖ ${v.ch} ${v.id}: ${String(e.message || e).split('\n')[0]}`); process.exitCode = 1; }
  }
  // contact sheet for a visual check
  if (results.length) {
    const cells = results.map((f) => `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}" style="width:640px;height:360px">`).join('');
    const rows = Math.ceil(results.length / 2);
    await page.setViewportSize({ width: 1280, height: rows * 360 });
    await page.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;width:1280px">${cells}</body>`);
    await page.screenshot({ path: path.join(OUT, 'sheet.png'), fullPage: true });
  }
  await browser.close();
})();
