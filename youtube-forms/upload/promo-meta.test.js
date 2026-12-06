// run: node --test youtube-forms/upload/promo-meta.test.js   (offline: the YouTube client is a mock)
const test = require('node:test');
const assert = require('node:assert');
const { validate, plan, run } = require('./promo-meta');

const channelIds = { wren: 'UC_WREN', testhub: 'UC_TESTHUB' };
const ID1 = 'AAAAAAAAAAA', ID2 = 'BBBBBBBBBBB', ID3 = 'CCCCCCCCCCC';
const videos = {
  [ID1]: { id: ID1, snippet: { channelId: 'UC_WREN', title: 'Old title', description: 'line 1\nline 2', tags: ['a', 'b'], categoryId: '27', defaultLanguage: 'en', defaultAudioLanguage: 'en' },
    status: { privacyStatus: 'public', embeddable: true, license: 'youtube', publicStatsViewable: true, selfDeclaredMadeForKids: false, containsSyntheticMedia: true } },
  [ID2]: { id: ID2, snippet: { channelId: 'UC_TESTHUB', title: 'Mockday old', description: 'd', tags: ['x'], categoryId: '27', defaultLanguage: 'en' },
    status: { privacyStatus: 'private', publishAt: '2027-01-01T00:00:00Z', embeddable: true, license: 'youtube', publicStatsViewable: true, madeForKids: false } },
  [ID3]: { id: ID3, snippet: { channelId: 'UC_SOMEONE_ELSE', title: 'Not ours', description: '', categoryId: '22' }, status: { privacyStatus: 'public' } },
};
function mockYt(channel, calls, mine = channelIds[channel]) {
  return {
    channels: { list: async () => ({ data: { items: [{ id: mine }] } }) },
    videos: {
      list: async ({ id }) => { calls.push(['list', channel, id[0]]); return { data: { items: videos[id[0]] ? [videos[id[0]]] : [] } }; },
      update: async (req) => { calls.push(['update', channel, req.part[0], req.requestBody]); return { data: {} }; },
    },
  };
}
const quiet = () => {};

test('validate: catches bad keys, channels, ids, lengths, privacy, duplicates and blocked words', () => {
  const errs = validate([
    { channel: 'ko', youtubeId: ID1, title: 't' },
    { channel: 'wren', youtubeId: 'short', title: 't', extra: 1 },
    { channel: 'wren', youtubeId: ID2, title: 'x'.repeat(101) },
    { channel: 'wren', youtubeId: ID2, privacyStatus: 'hidden' },
    { channel: 'wren', youtubeId: ID3, description: 'see /Users/someone/file' },
    { channel: 'testhub', youtubeId: 'DDDDDDDDDDD' },
  ], channelIds).join('\n');
  for (const want of ['channel must be one of', 'youtubeId must be', 'key "extra" not allowed', 'max 100', 'appears twice', 'privacyStatus must be', 'contains "/Users/"', 'nothing to change']) assert.match(errs, new RegExp(want.replace(/[()[\]/]/g, '\\$&')));
  assert.deepStrictEqual(validate([{ channel: 'wren', youtubeId: ID1, title: 'New title', tags: ['a b', 'c'], privacyStatus: 'unlisted' }], channelIds), []);
  assert.match(validate({}, channelIds)[0], /non-empty JSON array/);
});

test('plan: merges the snippet, keeps category / languages / tags when absent', () => {
  const p = plan({ channel: 'wren', youtubeId: ID1, title: 'New title' }, videos[ID1], 'UC_WREN');
  assert.deepStrictEqual(p.snippet, { title: 'New title', description: 'line 1\nline 2', categoryId: '27', tags: ['a', 'b'], defaultLanguage: 'en', defaultAudioLanguage: 'en' });
  assert.strictEqual(p.status, null);
  const q = plan({ channel: 'wren', youtubeId: ID1, tags: [] }, videos[ID1], 'UC_WREN');
  assert.deepStrictEqual(q.snippet.tags, []);   // explicit [] clears
});

test('plan: refuses a video from another channel; no snippet update when nothing changes', () => {
  assert.match(plan({ channel: 'wren', youtubeId: ID3, title: 'x' }, videos[ID3], 'UC_WREN').error, /refusing/);
  assert.match(plan({ channel: 'wren', youtubeId: ID3, title: 'x' }, undefined, 'UC_WREN').error, /not found/);
  const p = plan({ channel: 'wren', youtubeId: ID1, title: 'Old title', privacyStatus: 'public' }, videos[ID1], 'UC_WREN');
  assert.strictEqual(p.snippet, null); assert.strictEqual(p.status, null);
});

test('plan: privacy change keeps the other status fields and drops publishAt', () => {
  const p = plan({ channel: 'testhub', youtubeId: ID2, privacyStatus: 'unlisted' }, videos[ID2], 'UC_TESTHUB');
  assert.deepStrictEqual(p.status, { privacyStatus: 'unlisted', embeddable: true, license: 'youtube', publicStatsViewable: true, selfDeclaredMadeForKids: false });
  assert.match(p.lines.join('\n'), /publishAt .* is removed/);
  const w = plan({ channel: 'wren', youtubeId: ID1, privacyStatus: 'private' }, videos[ID1], 'UC_WREN');
  assert.strictEqual(w.status.containsSyntheticMedia, true);
});

test('run (dry): reads only, prints a diff, never calls update', async () => {
  const calls = []; const out = [];
  const r = await run([
    { channel: 'wren', youtubeId: ID1, title: 'New title', description: 'line 1\nline 2 changed\nline 3', privacyStatus: 'private' },
    { channel: 'testhub', youtubeId: ID2, tags: ['x', 'y'] },
  ], { channelIds, ytFor: async (ch) => mockYt(ch, calls), log: (l) => out.push(l) });
  assert.strictEqual(r.failed, 0);
  assert.ok(calls.every((c) => c[0] === 'list'));
  const text = out.join('\n');
  assert.match(text, /DRY RUN/); assert.match(text, /«Old title» → «New title»/); assert.match(text, /lines \+2 −1, first change at line 2/);
  assert.match(text, /privacy: public → private/); assert.match(text, /tags: 1 → 2 {2}\+\[y\]/);
});

test('run (apply): snippet then status update; a foreign video and a bad token fail, others go on', async () => {
  const calls = [];
  const r = await run([
    { channel: 'wren', youtubeId: ID1, title: 'New title', privacyStatus: 'private' },
    { channel: 'wren', youtubeId: ID3, title: 'Hijack' },
    { channel: 'testhub', youtubeId: ID2, title: 'Mockday new' },
  ], { channelIds, apply: true, log: quiet, ytFor: async (ch) => mockYt(ch, calls, ch === 'testhub' ? 'UC_WRONG' : undefined) });
  assert.strictEqual(r.failed, 2);
  const updates = calls.filter((c) => c[0] === 'update');
  assert.deepStrictEqual(updates.map((c) => [c[1], c[2], c[3].id]), [['wren', 'snippet', ID1], ['wren', 'status', ID1]]);
  assert.strictEqual(updates[0][3].snippet.tags.length, 2);
  assert.match(r.results[1].failed, /refusing/); assert.match(r.results[2].failed, /points to channel UC_WRONG/);
});

test('run: one invalid item stops everything before any API call', async () => {
  let asked = false;
  const r = await run([{ channel: 'wren', youtubeId: ID1, title: 'ok' }, { channel: 'wren', youtubeId: ID2, title: 'secret plan' }],
    { channelIds, apply: true, log: quiet, ytFor: async () => { asked = true; } });
  assert.strictEqual(r.failed, 1); assert.strictEqual(asked, false);
});
