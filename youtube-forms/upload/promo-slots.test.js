// run: node --test youtube-forms/upload/promo-slots.test.js
const test = require('node:test');
const assert = require('node:assert');
const { createSlots } = require('./promo-slots');

test('takes up to max per channel, channels are independent', () => {
  const s = createSlots(3);
  assert.ok(s.take('wren') && s.take('wren') && s.take('wren'));
  assert.strictEqual(s.take('wren'), false);
  assert.ok(s.take('testhub'));
});

test('a duplicate gives its slot back, so a re-run does not stall', () => {
  const s = createSlots(3);
  // re-run: 3 videos already on the channel, then 1 new one — simulate upload() results in manifest order
  const results = [{ duplicate: true }, { duplicate: true }, { duplicate: true }, { duplicate: false }];
  const uploaded = [];
  for (const [i, r] of results.entries()) {
    if (!s.take('wren')) continue;
    if (r.duplicate) s.release('wren'); else uploaded.push(i);
  }
  assert.deepStrictEqual(uploaded, [3]);
  assert.strictEqual(s.used('wren'), 1);
});

test('release never goes below zero', () => {
  const s = createSlots(1);
  s.release('wren');
  assert.strictEqual(s.used('wren'), 0);
  assert.ok(s.take('wren'));
});
