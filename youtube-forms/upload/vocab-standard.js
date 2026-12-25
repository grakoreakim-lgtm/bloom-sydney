// Korean vocab channel: one form of title and thumbnail badge for every series (owner 2026-12-25). Rule text: vocab/units/README.md.
// Names and templates: vocab/strings.json (stdTitle, stdName, stdThumb, stdThumbName). Short topics: vocab/short-topics.ko.json.
const S = require('../vocab/strings.json').ko, TOPICS = require('../vocab/short-topics.ko.json'), ST = require('./series-title');
const TOPIC_MAX = 14;   // a phone shows about this much after "<series> Unit <n> | "
const fill = (tpl, v) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(v[k]));
const nameOf = (map, series) => { const x = map[series]; if (!x) throw new Error(`series ${series} has no name in vocab/strings.json (stdName, stdThumbName): add it, never an old title form`); return x; };
// short topic from the list, else the unit title cut at a natural break
const topic = (series, unit, title) => TOPICS[series]?.[String(unit).padStart(2, '0')] || ST.shorten(String(title || '').replace(/\s*[(（].*$/, ''), TOPIC_MAX);
const titleOf = (series, unit, t) => fill(S.stdTitle, { name: nameOf(S.stdName, series), n: Number(unit), topic: t });
const badgeOf = (series, unit, count) => fill(S.stdThumb, { name: nameOf(S.stdThumbName, series), n: Number(unit), count });
module.exports = { topic, titleOf, badgeOf, TOPIC_MAX, SERIES: Object.keys(S.stdName) };
