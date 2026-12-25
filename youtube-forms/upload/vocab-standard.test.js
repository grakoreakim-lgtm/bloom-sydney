// node --test youtube-forms/upload/vocab-standard.test.js
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const STD = require('./vocab-standard'), ST = require('./series-title'), S = require('../vocab/strings.json').ko, TOPICS = require('../vocab/short-topics.ko.json');
const cats = require('../plan/series.json').channels.mdko.categories.filter((c) => c.match?.vocab);

test('every Korean vocab series has a standard name, also a new one', () => {
  const units = path.join(__dirname, '..', 'vocab', 'units'), dirs = fs.readdirSync(units).filter((d) => /^[A-Z]{2}$/.test(d) && fs.statSync(path.join(units, d)).isDirectory());
  for (const s of new Set([...Object.keys(S.series), ...dirs, ...cats.map((c) => c.match.vocab)])) { assert.match(STD.titleOf(s, '07', '주제'), /^.+ Unit 7 \| 주제 \| 상황 보고 뉘앙스로 외우기$/); assert.match(STD.badgeOf(s, '07', 12), /^Unit 7 · .+ 12개$/); }
  assert.throws(() => STD.titleOf('ZZ', 1, 'x'));
});
test('the nightly organize run leaves every standard title alone and finds its series', () => {
  for (const s of STD.SERIES) { const c = cats.find((x) => x.match.vocab === s); assert.ok(c, s);
    for (const [u, t] of Object.entries({ ...TOPICS[s], 50: '새 주제' })) { const title = STD.titleOf(s, u, t), r = ST.seriesTitle(title, c.titles.ko, { n: Number(u) });
      assert.strictEqual(r.changed, false, title); assert.strictEqual(r.numbered, Number(u)); assert.ok([...title].length <= 60, title);
      assert.strictEqual(cats.find((x) => (x.match.title || []).some((re) => new RegExp(re, 'iu').test(title)))?.match.vocab, s, title); } }
});
test('without a short topic the unit title is cut, never the old form', () => {
  assert.strictEqual(STD.topic('JR', 40, '바닷가에서 보내는 여름 방학과 모래놀이 (beach, sand…) A1').length <= STD.TOPIC_MAX, true);
});
