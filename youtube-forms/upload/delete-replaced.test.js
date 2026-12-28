const test = require('node:test'), assert = require('node:assert'); const { problems } = require('./delete-replaced');
const now = Date.parse('2026-12-29T08:00:00Z'), v = (id, o = {}) => ({ id, snippet: { channelId: 'C', title: 'T', publishedAt: o.up || '2026-12-28T08:00:00Z', ...o.snippet }, status: { privacyStatus: 'private', publishAt: '2027-01-04T04:22:00Z', uploadStatus: 'processed', ...o.status }, statistics: { viewCount: o.views || '0' } });
const N = (o) => v('new', { up: '2026-12-29T07:00:00Z', ...o });
test('a hidden old video with a corrected copy passes', () => assert.deepStrictEqual(problems(v('old'), N(), 'C', now), []));
test('everything else is refused', () => {
  for (const [o, n] of [[undefined, N()], [v('old'), undefined], [N(), N()], [v('old', { status: { privacyStatus: 'public', publishAt: undefined } }), N()], [v('old', { views: '3' }), N()], [v('old', { snippet: { title: 'X' } }), N()],
    [v('old', { snippet: { channelId: 'D' } }), N()], [v('old'), N({ status: { publishAt: undefined } })], [v('old'), N({ status: { publishAt: '2027-01-05T04:22:00Z' } })], [v('old'), N({ status: { uploadStatus: 'failed' } })], [N(), v('old')],
    [v('old', { status: { publishAt: '2026-12-29T07:59:00Z' } }), N()]]) assert.ok(problems(o, n, 'C', now).length);
});
