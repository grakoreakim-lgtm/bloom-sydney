// Last check before a Wren Short goes to YouTube: Wren Shorts are one question, 25 seconds or less (owner decision
// 2026-12-22, kept in the private ops repo). The Mac renderer already refuses longer ones; this keeps explainer-upload.js
// from uploading one that got past it. Reads the duration from the mp4 header (moov/mvhd), so no ffprobe is needed.
const fs = require('fs');

const CAPS = { wren: 25 };   // channel → longest Short in seconds

// Duration in seconds from the mp4 'moov' → 'mvhd' box, or null when the file has none.
function mp4Duration(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const read = (pos, n) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, pos); return b; };
    const boxes = (start, end, fn) => {
      let pos = start;
      while (pos + 8 <= end) {
        const h = read(pos, 16);
        let len = h.readUInt32BE(0); const type = h.toString('latin1', 4, 8); let hdr = 8;
        if (len === 1) { len = Number(h.readBigUInt64BE(8)); hdr = 16; } else if (len === 0) len = end - pos;
        if (len < hdr) return null;
        const r = fn(type, pos + hdr, pos + len);
        if (r != null) return r;
        pos += len;
      }
      return null;
    };
    return boxes(0, size, (type, s, e) => type !== 'moov' ? null : boxes(s, e, (t2, s2) => {
      if (t2 !== 'mvhd') return null;
      const b = read(s2, 32);
      return b[0] === 1 ? Number(b.readBigUInt64BE(24)) / b.readUInt32BE(20) : b.readUInt32BE(16) / b.readUInt32BE(12);
    }));
  } finally { fs.closeSync(fd); }
}

const isShort = (slug, meta) => meta?.short === true || /-short$/.test(slug);

// null when fine, else the reason not to upload. `seconds` = mp4Duration(video) (null = unreadable).
function shortCapProblem(channel, slug, meta, seconds) {
  const cap = CAPS[channel];
  if (!cap || !isShort(slug, meta)) return null;
  if (seconds == null || !Number.isFinite(seconds)) return `cannot read the length of this ${channel} Short (cap ${cap} s) — not uploaded`;
  if (seconds > cap) return `${channel} Short is ${seconds.toFixed(1)} s, longer than the ${cap} s cap — not uploaded`;
  return null;
}

module.exports = { mp4Duration, shortCapProblem, CAPS };
