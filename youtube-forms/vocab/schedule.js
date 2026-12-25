// IELTS opening times (owner 2026-12-25: two units a day, every video at a random minute within 30 minutes of its fixed time).
// Fixed times, Malaysia: odd unit 17:30, even unit 20:30, U05 and U06 on 2026-12-26. Shorts: 30 min and 2 h 30 after that, the third 4 h 30 after,
// or 12:30 the next day for a 20:30 unit. The minute comes from a hash of unit + part, so a second run gives the same time; never :00 or :30, and a
// Short opens at least 10 minutes after its main video (it links to it). node vocab/schedule.js 5 6 → main video times · --table 5 18 → all, Malaysia time
const crypto = require('crypto'); const MIN = 60e3, H = 60 * MIN, iso = (t) => new Date(t).toISOString().replace('.000', '');
const base = (n) => { n = Number(n); if (!(Number.isInteger(n) && n >= 5 && n <= 50)) throw new Error(`no scheduled time for unit ${n}`); return Date.UTC(2026, 11, 26 + Math.floor((n - 5) / 2), n % 2 ? 9 : 12, 30); };
const shortHours = (n) => (n % 2 ? [0.5, 2.5, 4.5] : [0.5, 2.5, 16]);
const spread = (fixed, key, from = 0) => {   // any whole minute within 30 of the fixed time, not on :00/:30, not before "from"
  const ok = []; for (let m = -30; m <= 30; m++) { const t = fixed + m * MIN; if (t >= from && new Date(t).getUTCMinutes() % 30) ok.push(t); }
  return ok[crypto.createHash('sha256').update(key).digest().readUInt32BE(0) % ok.length]; };
const mainAt = (n) => spread(base(n), `IE|${Number(n)}|main`);
const at = (n) => iso(mainAt(n)), shortAt = (n, i) => iso(spread(base(n) + shortHours(Number(n))[i] * H, `IE|${Number(n)}|short${i + 1}`, mainAt(n) + 10 * MIN));
module.exports = { at, shortAt, base, shortHours };
if (require.main === module) { const a = process.argv.slice(2), my = (t) => new Date(Date.parse(t) + 8 * H).toISOString().slice(5, 16).replace('T', ' ');
  if (a[0] === '--table') for (let n = Number(a[1]); n <= Number(a[2]); n++) console.log(`U${n} main ${my(at(n))} · Shorts ${[0, 1, 2].map((i) => my(shortAt(n, i))).join(' · ')}`); else for (const n of a) console.log(at(n)); }
