const test = require('node:test'), assert = require('node:assert');
const { hookCardKo, meanCardKo } = require('./short-hook');

test('opening is the situation only: no meaning, no "…로는 이렇게 말해요"', () => {
  const p = { short: '일본 카페에서 포장할 때 이 한마디', label: '포장할게요', ko: '포장해 주세요' };
  assert.equal(hookCardKo(p), '일본 카페에서 포장할 때 이 한마디.');
  assert.equal(meanCardKo(p), '포장해 주세요.');
  assert(!/이렇게 말해요/.test(hookCardKo(p) + meanCardKo(p)));
});
test('no short line: the label opens; punctuation is not doubled', () => {
  assert.equal(hookCardKo({ label: '카드 되나요', ko: '카드로 낼 수 있어요?' }), '카드 되나요.');
  assert.equal(meanCardKo({ label: '카드 되나요', ko: '카드로 낼 수 있어요?' }), '카드로 낼 수 있어요?');
});
test('the meaning is not said twice', () => {
  assert.equal(meanCardKo({ label: '먹고 갈게요', ko: '먹고 갈게요.' }), '');
  assert.equal(hookCardKo({ ko: '이거 주세요' }), '이거 주세요.');
  assert.equal(meanCardKo({ ko: '이거 주세요' }), '');
});
