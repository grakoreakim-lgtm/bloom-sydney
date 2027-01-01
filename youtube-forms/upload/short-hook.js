// Spoken lines of a KO card Short (one travel phrase, vertical).
// Before 2027-01: "<situation>. <meaning>. 일본어로는 이렇게 말해요." took 5–7 s before the phrase was heard, and viewers
// left during that last filler sentence. Now the situation alone is said (about 2 s, the answer is on screen from the first
// frame), the phrase follows at once, and the meaning is said after the first hearing instead of a silent gap.
const bare = (x) => String(x || '').replace(/[\s.?!,]/g, '');
const end = (t) => `${t}${/[.?!]$/.test(t) ? '' : '.'}`;
// opening: the situation line ("일본 카페에서 포장할 때 이 한마디."); without one, the meaning itself
function hookCardKo(p) { const l = String(p.short || p.label || '').trim(); return end(l || String(p.ko).trim()); }
// after the first hearing: the meaning ("포장해 주세요."); nothing when the opening already said it
function meanCardKo(p) { const k = String(p.ko || '').trim(), l = String(p.short || p.label || '').trim(); return !k || !l || bare(l) === bare(k) ? '' : end(k); }
module.exports = { hookCardKo, meanCardKo };
