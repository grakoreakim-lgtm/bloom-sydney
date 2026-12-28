// node --test youtube-forms/upload/travel-plan.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const TP = require('./travel-plan');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.ci.json'), 'utf8')), T = cfg.travel;
const START = '2026-12-29';
const OLD = { 'phrases:jp-hotel': { date: '2026-11-29', url: 'u' }, 'phrases:jp-airport': { date: '2026-12-05', url: 'u' }, 'phrases:jp-airport-en': { date: '2026-12-28', url: 'u' } };
const ep = () => ({ phrases: Array.from({ length: 8 }, (_, i) => (i < 4 ? { short: 's' } : {})) });
const episodes = Object.fromEntries([...TP.travelIds(cfg)].map((id) => [id, ep()]));

function simulate(n, { skip = () => false, stuck = () => false, twice = false } = {}) {
  const produced = { ...OLD }, shorts = {}, log = []; let k = 0;
  for (let i = 0; i < n; i++) {
    const date = TP.addDays(START, i); if (skip(i)) { log.push({ date, mains: [], shorts: [] }); continue; }
    const day = { date, mains: [], shorts: [] };
    for (let r = 0; r < (twice ? 2 : 1); r++) {
      for (const d of TP.duePlan(T, produced, date)) { if (stuck(d.key)) continue; produced[`phrases:${d.queue[0]}`] = { date, url: 'u' }; day.mains.push(d.key); }
      for (const s of TP.shortPlan(T, produced, shorts, episodes, date)) { shorts[`s${k++}`] = { form: `phrases:${s.id}`, idx: s.idx, date }; day.shorts.push(s.key); }
    }
    log.push(day);
  }
  return { log, shorts, count: (kind, key) => log.reduce((a, d) => a + d[kind].filter((x) => x === key).length, 0) };
}

test('30 days: 10 long videos and about 30 Shorts per language, no crowded day', () => {
  const s = simulate(30);
  for (const key of Object.keys(T.langs)) {
    assert.ok([9, 10].includes(s.count('mains', key)), `${key} mains ${s.count('mains', key)}`);
    assert.ok(s.count('shorts', key) >= 27 && s.count('shorts', key) <= 30, `${key} shorts ${s.count('shorts', key)}`);
  }
  for (const d of s.log) { assert.ok(d.mains.length <= 2, d.date); assert.ok(d.shorts.length <= 4, d.date); }
  const keys = Object.values(s.shorts).map((x) => `${x.form}#${x.idx}`); assert.strictEqual(new Set(keys).size, keys.length, 'a phrase was used twice');
});
test('a second run for the same date adds nothing', () => { assert.deepStrictEqual(simulate(12, { twice: true }).log, simulate(12).log); });
test('missed nights are not made up in bulk', () => {
  const s = simulate(20, { skip: (i) => i >= 4 && i <= 10 });
  for (const d of s.log) { assert.ok(d.mains.length <= 2 && new Set(d.mains).size === d.mains.length, d.date); assert.ok(d.shorts.length <= 4, d.date); }
});
test('one stuck language does not stop the others', () => {
  const s = simulate(30, { stuck: (k) => k === 'thai' });
  assert.strictEqual(s.count('mains', 'thai'), 0); assert.strictEqual(s.count('shorts', 'thai'), 0);
  for (const k of ['jp', 'mandarin', 'malay']) assert.ok(s.count('mains', k) >= 9, k);
});
test('no Short before the first long video of the language', () => {
  const s = simulate(6);
  for (const k of Object.keys(T.langs)) { const m = s.log.findIndex((d) => d.mains.includes(k)), h = s.log.findIndex((d) => d.shorts.includes(k)); assert.ok(m >= 0 && h >= m, k); }
});
test('Shorts go public after that day\'s long video of the language', () => { for (const [k, L] of Object.entries(T.langs)) assert.ok(Number(L.shortAt.slice(0, 2)) - Number(L.mainAt.slice(0, 2)) >= 2, k); });
test('every queued episode exists, is complete, and no sentence or Short line repeats', () => {
  for (const [key, L] of Object.entries(T.langs)) {
    const seen = new Set(), lines = new Set();
    for (const id of L.queue) {
      const E = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'phrases', `${id}.json`), 'utf8'));
      assert.strictEqual(E.id, id); assert.ok(id.startsWith(L.prefix)); assert.ok(!E.comic, `${id} still waits for comic art`);
      assert.strictEqual(E.phrases.length, 8, id); assert.ok(E.phrases.filter((p) => p.short).length >= 3, `${id}: fewer than 3 Short lines`);
      for (const p of [...E.phrases, E.bonus]) {
        for (const f of ['label', 'ja', 'pron', 'ko', 'when', ...(p === E.bonus ? [] : ['tip']), ...(key === 'thai' ? ['alt'] : key === 'mandarin' ? ['roman'] : [])]) assert.ok(p[f], `${id} ${p.label}: ${f}`);
        assert.ok(!seen.has(p.ja), `${id}: "${p.ja}" twice`); seen.add(p.ja);
        assert.ok(!/[A-Za-z\u0E00-\u0E7F\u4E00-\u9FFF\u3040-\u30FF]/.test(p.when + (p.tip || '')), `${id} ${p.label}: when/tip is read by the Korean voice, no foreign letters`);
        if (p.short) { assert.ok(!lines.has(p.short), `${id}: Short line twice: ${p.short}`); lines.add(p.short); }
      }
      assert.ok(E.title.length <= 60 && !/일본어|태국어|중국어|말레이어|만화/.test(E.title), `${id}: ${E.title}`);
    }
  }
});
