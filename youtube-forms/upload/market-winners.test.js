// run: node --test youtube-forms/upload/market-winners.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { median, parseFeed, rank, topicOf, collect, marketMarkdown, shortList, refreshMarket, NO_TOPIC } = require('./market-winners');

const now = Date.parse('2026-12-27T09:00:00Z'), DAY = 864e5;
const rule = { now, minRatio: 2, minVideos: 4, matureDays: 7, windowDays: 180, minViews: 50, adSuspectRatio: 20 };
const v = (id, age, views) => ({ id, title: `T ${id}`, published: new Date(now - age * DAY).toISOString(), views });
const base = [v('a', 10, 100), v('b', 20, 100), v('c', 30, 100), v('d', 40, 100)];

test('median', () => { assert.strictEqual(median([3, 1, 2]), 2); assert.strictEqual(median([1, 2, 3, 4]), 2.5); assert.strictEqual(median([]), null); });
test('ranks against the channel median; new videos are kept apart and do not move the median', () => {
  const r = rank([...base, v('win', 15, 250), v('fresh', 2, 300), v('freshLow', 1, 3), v('old', 400, 9999), v('hidden', 20, null)], rule);
  assert.strictEqual(r.median, 100); assert.strictEqual(r.counted, 5);
  assert.deepStrictEqual(r.winners.map((x) => [x.id, x.ratio]), [['win', 2.5]]);
  assert.deepStrictEqual(r.building.map((x) => x.id), ['fresh']);
});
test('under 2x, under the view floor, too few videos and a zero median give no winner', () => {
  assert.deepStrictEqual(rank([...base, v('x', 9, 199)], rule).winners, []);
  assert.deepStrictEqual(rank([v('a', 9, 1), v('b', 9, 1), v('c', 9, 1), v('d', 9, 30)], rule).winners, []);
  assert.ok(rank(base.slice(1), rule).skipped);
  assert.ok(rank(base.map((x) => ({ ...x, views: 0 })), rule).skipped);
});
test('20x and more is marked as possible ad views', () => assert.strictEqual(rank([...base, v('ad', 9, 2000)], rule).winners[0].adSuspect, true));
test('topics', () => {
  const topics = [{ match: 'matching headings', topic: '제목 고르기', idea: '하나' }, { match: 'maps', group: 'ielts', topic: '지도' }];
  assert.deepStrictEqual(topicOf('Matching Headings tips', topics, 'ielts'), { topic: '제목 고르기', idea: '하나' });
  assert.strictEqual(topicOf('maps', topics, 'oc').topic, NO_TOPIC);
});

const entry = (x) => `<entry><yt:videoId>${x.id}</yt:videoId><title>${x.title} &amp; more</title><published>${x.published}</published><media:statistics views="${x.views}"/></entry>`;
const feed = (list) => ({ status: 200, ok: true, text: async () => `<feed>${list.map(entry).join('')}</feed>` });
const get = async (url) => (url.includes('UULF') ? feed([...base, v('win', 15, 500)]) : { status: 404, ok: false });
const config = { groups: { g: { label: '그룹', channels: [{ id: 'UCabc', name: 'One' }] } }, topics: [] };

test('feed is parsed and titles are unescaped', async () => {
  const [x] = parseFeed(await feed([v('a', 1, 7)]).text());
  assert.strictEqual(x.title, 'T a & more'); assert.strictEqual(x.views, 7);
});
test('no quota → public feeds; a channel without Shorts is not an error', async () => {
  let asked = 0;
  const yt = { playlistItems: { list: async () => { asked++; throw new Error('quotaExceeded'); } } };
  const m = await collect(config, { yt, now, get });
  assert.strictEqual(asked, 1); assert.strictEqual(m.notes.length, 1); assert.deepStrictEqual(m.groups[0].sources, { api: 0, feed: 2 });
  assert.strictEqual(m.groups[0].winners[0].id, 'win'); assert.strictEqual(m.groups[0].winners[0].isNew, null);
});
test('API path reads both lists and skips live streams', async () => {
  const yt = { playlistItems: { list: async ({ playlistId }) => ({ data: { items: playlistId.startsWith('UULF') ? [{ contentDetails: { videoId: 'x' } }] : [] } }) },
    videos: { list: async () => ({ data: { items: [...base, v('win', 15, 500), { ...v('live', 15, 900), live: 'live' }].map((x) => ({ id: x.id, snippet: { title: x.title, publishedAt: x.published, liveBroadcastContent: x.live || 'none' }, statistics: { viewCount: String(x.views) } })) } }) } };
  const m = await collect(config, { yt, now, get: async () => { throw new Error('no feed expected'); } });
  assert.deepStrictEqual(m.groups[0].winners.map((w) => w.id), ['win']); assert.deepStrictEqual(m.groups[0].sources, { api: 2, feed: 0 });
});
test('once a week: kept under 6 days, read again after or with force; new winners are marked; a failed read keeps the old result', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'market-'));
  assert.strictEqual(await refreshMarket(dir, { now, get }), null);
  fs.writeFileSync(path.join(dir, 'channels.json'), JSON.stringify(config));
  assert.strictEqual((await refreshMarket(dir, { now, get })).refreshed, true);
  assert.strictEqual((await refreshMarket(dir, { now: now + 3 * DAY, get })).refreshed, false);
  assert.strictEqual((await refreshMarket(dir, { now: now + 3 * DAY, get, force: true })).groups[0].winners[0].isNew, false);
  const down = async () => { throw new Error('offline'); };
  assert.strictEqual((await refreshMarket(dir, { now: now + 20 * DAY, get: down })).refreshed, false);
  /* --stats-only (readNew: false): an old result is kept and nothing is fetched; with no result yet there is none */
  const never = async () => { throw new Error('no read expected'); };
  const before = fs.readdirSync(dir).length;
  assert.strictEqual((await refreshMarket(dir, { now: now + 20 * DAY, get: never, readNew: false })).refreshed, false);
  assert.strictEqual(fs.readdirSync(dir).length, before);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'market-'));
  fs.writeFileSync(path.join(empty, 'channels.json'), JSON.stringify(config));
  assert.strictEqual(await refreshMarket(empty, { now, get: never, readNew: false }), null);
});
test('short list: at most 3 per channel, possible ads last; the summary warns about causes', () => {
  const w = (channel, adSuspect) => ({ channel, adSuspect });
  assert.deepStrictEqual(shortList([w('A', true), w('A'), w('A'), w('A'), w('A'), w('B')], 10).map((x) => x.channel), ['A', 'A', 'A', 'B']);
  assert.match(marketMarkdown({ date: 'd', groups: [] }).join(' '), /이유라는 뜻은 아닙니다/);
});
