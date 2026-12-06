// Shorts are bait for the long tutorials that earn (owner, 2026-12-06): a Short whose id matches a rule in
// config.shortFunnel points (description first line + related-video link via plan/shorts.json) to that form's long video.
// Returns null when no rule fits or that long video is not up yet — the Short then keeps pointing to its own main.
module.exports = function funnelFor(cfg, produced, id, channel, lang) {
  const rule = (cfg.shortFunnel || []).find((r) => id.startsWith(r.prefix) && (!r.channels || r.channels.includes(channel)));
  const url = rule && (produced[`${rule.form}:${lang}`] || {}).url;
  if (!url || !/youtu\.be\//.test(url)) return null;
  return { url, id: url.split('youtu.be/')[1].split(/[?&#]/)[0], line: `${(rule.label || {})[lang] || '▶'}: ${url}`, form: rule.form };
};
