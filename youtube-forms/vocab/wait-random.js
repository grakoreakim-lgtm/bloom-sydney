// Owner 2026-12-25: daily uploads open at a random minute within 30 minutes of their fixed time. The minute is a hash of date + job, so a re-run agrees.
// Waits until then; already past (late start, re-run) → goes on at once. const { waitFor } = require('./wait-random'); await waitFor('17:30', 'vocab-daily')
const crypto = require('crypto');
function target(hhmm, key, now = Date.now()) { const day = new Date(now + 8 * 3600e3).toISOString().slice(0, 10), fixed = Date.parse(`${day}T${hhmm}:00+08:00`), ok = [];
  for (let m = -30; m <= 30; m++) { const t = fixed + m * 60e3; if (new Date(t).getUTCMinutes() % 30) ok.push(t); }
  return ok[crypto.createHash('sha256').update(`${day}|${key}`).digest().readUInt32BE(0) % ok.length]; }
async function waitFor(hhmm, key, log = console.log) { const t = target(hhmm, key), ms = t - Date.now(); log(`publish time today ${new Date(t + 8 * 3600e3).toISOString().slice(11, 16)} Malaysia${ms > 0 ? `, waiting ${Math.ceil(ms / 60e3)} min` : ' (past, going on)'}`); if (ms > 0) await new Promise((r) => setTimeout(r, ms)); }
module.exports = { target, waitFor };
if (require.main === module) waitFor(process.argv[2], process.argv[3]);
