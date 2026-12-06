// Blocked-word check shared by promo-upload.js (manifest text) and promo-meta.js (new title / description / tags).
// bloom-sydney is a PUBLIC repo and the text goes onto public videos: anything that looks private is refused.
const PRIVATE = /\/private\/|\/Users\/|scratchpad|sk_live|sk_test|whsec_|FIRSTTEST|SUMMER|\bowner\b|대표님|password|secret|token|api[_-]?key/i;
module.exports = { PRIVATE };
