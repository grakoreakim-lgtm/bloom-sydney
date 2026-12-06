// Per-channel upload slots for promo-upload.js: a slot is taken before an upload and given back when the video turned out to be a
// duplicate (already on the channel), so a re-run does not stall on videos that are already done.
function createSlots(max) {
  const used = {};
  return {
    take(channel) { if ((used[channel] || 0) >= max) return false; used[channel] = (used[channel] || 0) + 1; return true; },
    release(channel) { if (used[channel] > 0) used[channel] -= 1; },
    used: (channel) => used[channel] || 0,
  };
}
module.exports = { createSlots };
