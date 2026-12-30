// run: node --test youtube-forms/upload/exit-lines.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { exitWindows, linesAt, parseSrt, explainerCues, pickTrack, addExitLines, exitMarkdown } = require('./exit-lines');

/* 100-point curve: starts at 1, loses `d` at each given percent */
const curve = (drops) => { let w = 1; return Array.from({ length: 100 }, (_, i) => { w -= drops[i + 1] || 0; return [(i + 1) / 100, w]; }); };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'exit-'));
const srt = '1\n00:00:01,000 --> 00:00:03,500\n<i>Hello</i>\nthere\n\n2\n00:01:00,000 --> 00:01:02,000\nBye\n';

test('finds the opening drop and the biggest later drop, in seconds', () => {
  const [a, b, ...rest] = exitWindows(curve({ 3: 0.4, 50: 0.2, 98: 0.3 }), 600);
  assert.strictEqual(rest.length, 0);
  assert.strictEqual(a.kind, 'biggest'); assert.ok(a.from <= 18 && a.to >= 18); assert.strictEqual(a.drop, 0.4);
  assert.strictEqual(b.kind, 'afterOpening'); assert.ok(b.from <= 300 && b.to >= 300); assert.strictEqual(b.leftPct, 33);
});
test('one entry when the biggest drop is already after the opening; none without data', () => {
  assert.strictEqual(exitWindows(curve({ 50: 0.3 }), 100).length, 1);
  assert.deepStrictEqual(exitWindows(curve({}), 100), []);
  assert.deepStrictEqual(exitWindows(curve({ 5: 0.3 }), null), []);
  assert.deepStrictEqual(exitWindows([[0.1, 1]], 100), []);
});
test('lines overlap the moment and a few seconds before it', () => {
  const cues = [{ t0: 0, t1: 5, text: 'a' }, { t0: 5, t1: 10, text: 'b' }, { t0: 20, t1: 25, text: 'c' }];
  assert.strictEqual(linesAt(cues, 11, 15), 'b');
  assert.strictEqual(linesAt(cues, 15, 19), '');
});
test('SRT is read, tags removed', () => assert.deepStrictEqual(parseSrt(srt), [{ t0: 1, t1: 3.5, text: 'Hello there' }, { t0: 60, t1: 62, text: 'Bye' }]));
test('timeline is used only when its length matches the video', () => {
  const d = tmp(); fs.mkdirSync(path.join(d, 'explainer'));
  fs.writeFileSync(path.join(d, 'explainer/ledger.json'), JSON.stringify({ videos: [{ youtubeId: 'x', timeline: 'explainer/t.json' }, { youtubeId: 'y', timeline: null }] }));
  fs.writeFileSync(path.join(d, 'explainer/t.json'), JSON.stringify({ total: 30, beats: [{ t0: 0, t1: 30, text: 'hi' }] }));
  assert.strictEqual(explainerCues(d, 'x', 31).length, 1);
  assert.strictEqual(explainerCues(d, 'x', 40), null);
  assert.strictEqual(explainerCues(d, 'y', 30), null);
});
test('track choice: spoken language of ours, then automatic, then any', () => {
  const t = (id, language, trackKind) => ({ id, snippet: { language, trackKind, status: 'serving' } });
  assert.strictEqual(pickTrack([t('en', 'en', 'standard'), t('asr', 'ko', 'asr'), t('ko', 'ko-KR', 'standard')], 'en').id, 'ko');
  assert.strictEqual(pickTrack([t('en', 'en', 'standard'), t('asr', 'ko', 'asr')], 'en').id, 'asr');
  assert.strictEqual(pickTrack([t('ja', 'ja', 'standard')], 'ko').id, 'ja');
  assert.strictEqual(pickTrack([], 'ko'), null);
});
const video = (id, views) => ({ id, title: id, views, seconds: 100, short: false, retention: { exits: [{ kind: 'biggest', from: 1, to: 3, drop: 0.2, leftPct: 20 }] } });
const fakeYt = (calls, over = {}) => ({ captions: {
  list: async ({ videoId }) => { calls.push(videoId); return { data: { items: videoId === 'nocap' ? [] : [{ id: 't', snippet: { language: 'en', trackKind: 'asr' } }] } }; },
  download: async () => ({ data: srt }), ...over } });
test('captions: most viewed first, capped, saved, never asked twice; low views are flagged and not paid for', async () => {
  const dir = tmp(), calls = [], yt = fakeYt(calls);
  const videos = [video('low', 40), video('v1', 200), video('nocap', 900), video('v2', 150)];
  const n = await addExitLines([{ yt, lang: 'en', videos }], { opsDir: null, dir, maxCaptions: 2 });
  assert.deepStrictEqual(calls, ['nocap', 'v1']);
  assert.deepStrictEqual(n, { videos: 4, timeline: 0, saved: 0, captions: 1, none: 3 });
  assert.strictEqual(videos[1].retention.exits[0].lines, 'Hello there');
  assert.strictEqual(videos[0].retention.lowViews, true);
  assert.strictEqual(videos[2].retention.exits[0].lines, null);
  await addExitLines([{ yt, lang: 'en', videos }], { opsDir: null, dir, maxCaptions: 2 });
  assert.deepStrictEqual(calls, ['nocap', 'v1', 'v2']);
});
test('long videos get captions before Shorts; automatic captions are marked, also when read from the saved file', async () => {
  const dir = tmp(), calls = [], yt = fakeYt(calls), run = () => { const s = { ...video('s', 900), short: true }, l = video('l', 150); return { videos: [s, l] }; };
  const a = run(); await addExitLines([{ yt, lang: 'en', ...a }], { opsDir: null, dir, maxCaptions: 1 });
  assert.deepStrictEqual(calls, ['l']); assert.strictEqual(a.videos[1].retention.autoCaptions, true);
  const b = run(); await addExitLines([{ yt: null, lang: 'en', ...b }], { opsDir: null, dir });
  assert.strictEqual(b.videos[1].retention.linesFrom, 'saved'); assert.strictEqual(b.videos[1].retention.autoCaptions, true);
  assert.match(exitMarkdown(b.videos).join(' '), /자동 자막/); assert.strictEqual(b.videos[0].retention.autoCaptions, undefined);
});
test('quota error stops buying and is not remembered as "no captions"', async () => {
  const dir = tmp(), calls = [];
  const yt = fakeYt(calls, { download: async () => { throw new Error('exceeded your quota'); } });
  await addExitLines([{ yt, lang: 'en', videos: [video('a', 300), video('b', 200)] }], { opsDir: null, dir });
  assert.deepStrictEqual(calls, ['a']); assert.deepStrictEqual(fs.readdirSync(dir), []);
});
test('summary says so when there are no lines, and never invents them', () => {
  const v = video('a', 50); v.retention.lowViews = true; v.retention.exits[0].lines = null;
  const w = video('b', 500); w.retention.exits[0].lines = '';
  const md = exitMarkdown([v, w]).join('\n');
  assert.match(md, /대사 없음\(자료가 없음\)/); assert.match(md, /숫자가 적어 참고만/); assert.match(md, /그때는 말이 없음/);
  assert.deepStrictEqual(exitMarkdown([{ id: 'z', views: 1 }]), []);
});
test('maxCaptions 0 (the nightly numbers-only run) asks for no captions at all', async () => {
  const dir = tmp(); let calls = 0;
  const yt = { captions: { list: async () => { calls++; return { data: { items: [] } }; }, download: async () => { calls++; return { data: '' }; } } };
  const videos = [{ id: 'nocap1', views: 500, seconds: 600, short: false, retention: { exits: [{ kind: 'biggest', from: 10, to: 20, drop: 0.3 }] } }];
  const n = await addExitLines([{ yt, lang: 'en', videos }], { opsDir: null, dir, maxCaptions: 0 });
  assert.strictEqual(calls, 0); assert.strictEqual(n.captions, 0); assert.strictEqual(n.none, 1);
  assert.strictEqual(fs.readdirSync(dir).length, 0);
});
