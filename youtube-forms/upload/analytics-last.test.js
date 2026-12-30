// run: node --test youtube-forms/upload/analytics-last.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { lastKnown, fillMeta, staleLine } = require('./analytics-last');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'analytics-last-'));
const save = (dir, date, channels) => fs.writeFileSync(path.join(dir, `${date}.json`), JSON.stringify({ v: 1, channels }));
const full = (key, subs, videos = [], extra = {}) => ({ key, title: `Channel ${key}`, channelId: `UC${key}`, subscribers: subs, publicVideos: 40, videos, newThisWeek: [], ...extra });

test('takes the newest file in which the channel was read in full', () => {
  const dir = tmp();
  save(dir, '2026-12-25', [full('wren', 100, [{ id: 'a', title: 'Old title', published: '2026-12-20', seconds: 300, short: false }])]);
  save(dir, '2026-12-26', [{ key: 'wren', error: 'The request cannot be completed because you have exceeded your quota.' }, full('ko', 7)]);
  save(dir, '2026-12-27', [full('wren', 120, [], { dataApiNote: 'titles and subscribers are from the last saved file' })]);
  const l = lastKnown(dir, 'wren', '2026-12-28');
  assert.strictEqual(l.file, '2026-12-25.json'); assert.strictEqual(l.date, '2026-12-25');
  assert.strictEqual(l.subscribers, 100); assert.strictEqual(l.title, 'Channel wren'); assert.strictEqual(l.channelId, 'UCwren'); assert.strictEqual(l.publicVideos, 40);
  assert.deepStrictEqual(l.meta.a, { title: 'Old title', published: '2026-12-20', seconds: 300, short: false, public: true });
  assert.strictEqual(lastKnown(dir, 'ko', '2026-12-28').file, '2026-12-26.json');
});

test('a full read earlier the same day counts; a later file does not', () => {
  const dir = tmp();
  save(dir, '2026-12-27', [full('wren', 100)]);
  save(dir, '2026-12-29', [full('wren', 130)]);
  save(dir, '2026-12-30', [full('wren', 140)]);
  assert.strictEqual(lastKnown(dir, 'wren', '2026-12-29').subscribers, 130);
  assert.strictEqual(lastKnown(dir, 'wren', '2026-12-28').subscribers, 100);
});

test('null when there is nothing to fall back on; broken and other files are skipped', () => {
  const dir = tmp();
  assert.strictEqual(lastKnown(path.join(dir, 'missing'), 'wren', '2026-12-28'), null);
  assert.strictEqual(lastKnown(dir, 'wren', '2026-12-28'), null);
  fs.writeFileSync(path.join(dir, '2026-12-26.json'), '{ not json');
  fs.writeFileSync(path.join(dir, '2026-12-26.md'), '# report');
  fs.writeFileSync(path.join(dir, 'channels.json'), '{}');
  save(dir, '2026-12-24', [full('ko', 5)]);
  assert.strictEqual(lastKnown(dir, 'wren', '2026-12-28'), null);
  assert.strictEqual(lastKnown(dir, 'ko', '2026-12-28').file, '2026-12-24.json');
});

test('video titles come from both lists; a new upload keeps its date', () => {
  const dir = tmp();
  save(dir, '2026-12-25', [full('wren', 1, [{ id: 'a', title: 'A', seconds: 45, short: true }, { id: 'x' }], { newThisWeek: [{ id: 'a', title: 'A', published: '2026-12-24', short: true, views: 3 }, { id: 'b', title: 'B', published: '2026-12-23', short: false, views: 0 }] })]);
  const { meta } = lastKnown(dir, 'wren', '2026-12-26');
  assert.deepStrictEqual(Object.keys(meta).sort(), ['a', 'b']);
  assert.deepStrictEqual(meta.a, { title: 'A', published: '2026-12-24', seconds: 45, short: true, public: true });
  assert.strictEqual(meta.b.published, '2026-12-23');
});

test('fillMeta keeps what the API returned and only fills the gaps', () => {
  const meta = { a: { title: 'Fresh', lifetimeViews: 9 } };
  fillMeta(meta, { meta: { a: { title: 'Stale' }, b: { title: 'B' } } });
  assert.strictEqual(meta.a.title, 'Fresh'); assert.strictEqual(meta.b.title, 'B');
  assert.deepStrictEqual(fillMeta({}, null), {});
});

test('the report says in Korean which values are not from today', () => {
  assert.strictEqual(staleLine(full('ko', 5)), '');
  const withFile = staleLine({ dataApiNote: 'x', dataFrom: '2026-12-25' });
  assert.match(withFile, /2026-12-25/); assert.match(withFile, /구독자/);
  assert.match(staleLine({ dataApiNote: 'x', dataFrom: null }), /읽지 못했습니다/);
});
