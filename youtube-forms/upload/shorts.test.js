// run: node --test youtube-forms/upload/shorts.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { segments } = require('./shorts');

const cues = [
  { id: 'a-mistake', t: 20000 }, { id: 'b-step', t: 40000 },
  { id: 'c-mistake', t: 60000 }, { id: 'd-step', t: 90000 },
  { id: 'e-mistake', t: 100000 }, { id: 'f-mistake', t: 130000 },
];

test('Short is about 30 s: total under 34 s, at most 3 segments', () => {
  const s = segments(cues);
  assert.ok(s.length >= 1 && s.length <= 3);
  assert.ok(s.reduce((a, x) => a + x.end - x.start, 0) <= 34000);
});

test('first segment opens on the wrong screen (at most 0.6 s before the mistake cue)', () => {
  const [first] = segments(cues);
  assert.strictEqual(first.start, 20000 - 600);
});

test('shorts.js has a 3-second hook line for ko and en', () => {
  const src = fs.readFileSync(require.resolve('./shorts'), 'utf8');
  assert.match(src, /hook: '이거 틀리면/);
  assert.match(src, /enable='lt\(t,3\)'/);
});
