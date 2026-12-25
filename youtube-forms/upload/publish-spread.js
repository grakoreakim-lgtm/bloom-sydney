// Public explainer-upload videos (Wren, Mockday, Copy My Screen) open at a planned time plus a random -30…+30 minutes (owner 2026-12-25), not all at the upload minute.
// The offset comes from the slug, so a re-run on the same day gives the same time. A time already past, or less than
// LEAD_MIN away, moves later — never earlier, never "public now".
const crypto = require('crypto');
const PLANNED = '16:20';   // MYT, the daily upload run
const SPREAD_MIN = 30, LEAD_MIN = 15;
const MIN = 60000;

function spreadPublishAt(slug, now = new Date()) {
  const day = new Date(now.getTime() + 8 * 60 * MIN).toISOString().slice(0, 10);   // date in Malaysia (UTC+8)
  const planned = Date.parse(`${day}T${PLANNED}:00+08:00`);
  const h = crypto.createHash('sha256').update(String(slug)).digest();
  const off = (h.readUInt32BE(0) % (2 * SPREAD_MIN + 1)) - SPREAD_MIN;
  const earliest = now.getTime() + LEAD_MIN * MIN;
  let t = planned + off * MIN;
  if (t < earliest) t = planned + Math.abs(off) * MIN;   // the same distance, on the later side
  if (t < earliest) t = Math.ceil(earliest / MIN) * MIN + (h.readUInt32BE(4) % (SPREAD_MIN + 1)) * MIN;   // late run
  return new Date(t).toISOString();
}
module.exports = { spreadPublishAt };
