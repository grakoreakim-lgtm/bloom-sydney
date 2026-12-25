// run: node --test youtube-forms/upload/publish-spread.test.js
const test = require('node:test');
const assert = require('node:assert');
const { spreadPublishAt } = require('./publish-spread');
const slugs = Array.from({ length: 300 }, (_, i) => `wren-lec-x-${i}`);
const at = (s, now) => Date.parse(spreadPublishAt(s, new Date(now)));

test('early run: within 30 minutes either side of 16:20 MYT, whole minutes, both sides used', () => {
  const p = Date.parse('2026-12-26T16:20:00+08:00');
  const off = slugs.map((s) => (at(s, '2026-12-26T14:00:00+08:00') - p) / 60000);
  assert.ok(off.every((o) => Number.isInteger(o) && Math.abs(o) <= 30));
  assert.ok(off.some((o) => o < -15) && off.some((o) => o > 15));
});
test('16:21 run: at least 15 minutes ahead, spread, not past 17:07', () => {
  const now = '2026-12-26T16:21:30+08:00'; const t = slugs.map((s) => at(s, now));
  assert.ok(t.every((x) => x - Date.parse(now) >= 15 * 60000 && x <= Date.parse('2026-12-26T17:07:00+08:00') && x % 60000 === 0));
  assert.ok(new Set(t).size > 15);
});
test('late run (Mac slept): still later than now, never at once', () => {
  const now = '2026-12-26T19:50:00+08:00';
  assert.ok(slugs.every((s) => { const d = (at(s, now) - Date.parse(now)) / 60000; return d >= 15 && d <= 45; }));
});
test('re-run on the same day gives the same time', () => {
  assert.strictEqual(spreadPublishAt('wren-lec-cc-201', new Date('2026-12-26T10:00:00+08:00')), spreadPublishAt('wren-lec-cc-201', new Date('2026-12-26T11:00:00+08:00')));
});
