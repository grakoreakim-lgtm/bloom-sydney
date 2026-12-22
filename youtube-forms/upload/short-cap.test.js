// run: node --test youtube-forms/upload/short-cap.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { mp4Duration, shortCapProblem } = require('./short-cap');

// a minimal mp4: ftyp + moov/mvhd (version 0 or 1) + mdat, enough for the header reader
function fakeMp4(seconds, { version = 0, timescale = 1000, mdatFirst = false } = {}) {
  const box = (type, body) => { const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length, 0); h.write(type, 4, 'latin1'); return Buffer.concat([h, body]); };
  let mvhd;
  if (version === 0) { mvhd = Buffer.alloc(100); mvhd.writeUInt32BE(timescale, 12); mvhd.writeUInt32BE(Math.round(seconds * timescale), 16); }
  else { mvhd = Buffer.alloc(112); mvhd[0] = 1; mvhd.writeUInt32BE(timescale, 20); mvhd.writeBigUInt64BE(BigInt(Math.round(seconds * timescale)), 24); }
  const parts = [box('ftyp', Buffer.from('isom\0\0\0\0isom')), box('moov', Buffer.concat([box('mvhd', mvhd), box('trak', Buffer.alloc(20))]))];
  const mdat = box('mdat', Buffer.alloc(64));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cap-')), 'v.mp4');
  fs.writeFileSync(f, Buffer.concat(mdatFirst ? [parts[0], mdat, parts[1]] : [...parts, mdat]));
  return f;
}

test('reads the mp4 length (mvhd v0, v1, moov after mdat)', () => {
  assert.strictEqual(mp4Duration(fakeMp4(18.55)), 18.55);
  assert.strictEqual(mp4Duration(fakeMp4(39.08, { version: 1, timescale: 90000 })), 39.08);
  assert.strictEqual(mp4Duration(fakeMp4(24.9, { mdatFirst: true })), 24.9);
});

test('a Wren Short over 25 s is refused, 25 s or less passes', () => {
  assert.match(shortCapProblem('wren', 'wren-q-seq-205-short', {}, 39.08), /longer than the 25 s cap/);
  assert.strictEqual(shortCapProblem('wren', 'wren-q-seq-205-short', {}, 18.55), null);
  assert.strictEqual(shortCapProblem('wren', 'wren-q-seq-205-short', {}, 25), null);
  assert.match(shortCapProblem('wren', 'wren-x-short', {}, null), /cannot read/);
});

test('Wren main videos and the other channel are not capped', () => {
  assert.strictEqual(shortCapProblem('wren', 'wren-spat-301', {}, 150), null);
  assert.strictEqual(shortCapProblem('testhub', 'md-toeic-p5-given-short', {}, 44), null);
});

test('a real ffmpeg mp4, when ffmpeg is installed', (t) => {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { return t.skip('no ffmpeg'); }
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cap-')), 'v.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=white:s=108x192:d=3.5', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '3.5', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', f]);
  assert.ok(Math.abs(mp4Duration(f) - 3.5) < 0.1, String(mp4Duration(f)));
});
