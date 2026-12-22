// Series titles (owner 2026-12-23, follow-done-ops OWNER-RULES §71): every video gets a series name + number in its title.
// Pure functions only (no API) so they can be tested: node --test youtube-forms/upload/series-title.test.js
//
// A template is a string with {placeholders}: {n} = series number, {title} = the cleaned old title, plus any named group
// the category's "parse" regex found in the old title (e.g. {topic}, {count}, {word}). The same template, turned into a
// regex, tells whether a title is ALREADY numbered — that is what makes renaming idempotent (never a double prefix) and
// keeps numbers stable: the number lives in the title itself and is read back on the next run.
const MAX = 100;   // YouTube rejects longer titles
const len = (s) => [...String(s)].length;   // characters, not UTF-16 units (emoji)
const cut = (s, k) => [...String(s)].slice(0, Math.max(0, k)).join('');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SHORTS = /\s*#shorts\b/gi;
const isShortTitle = (t) => /#shorts\b/i.test(t || '');
const stripShorts = (t) => String(t || '').replace(SHORTS, ' ').replace(/\s+/g, ' ').trim();

// "{a} · x {n}" → /^(?<a>.+?) · x (?<n>\d+)$/ ; repeated placeholders become back-references
function templateRegex(tpl) {
  const seen = new Set();
  const body = tpl.split(/(\{\w+\})/).map((part) => {
    const m = part.match(/^\{(\w+)\}$/); if (!m) return esc(part).replace(/ /g, '\\s*');
    if (seen.has(m[1])) return `\\k<${m[1]}>`; seen.add(m[1]);
    return m[1] === 'n' ? '(?<n>\\d+)' : `(?<${m[1]}>.+?)`;
  }).join('');
  return new RegExp(`^${body}$`, 'iu');
}
const varsOf = (tpl) => [...tpl.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
const render = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

// shorten text to at most `budget` characters at a natural break (" | ", " — ", ": ", ", ", space), never mid-word
// when avoidable; an opening bracket left without its partner is dropped together with what follows it
function shorten(text, budget) {
  text = String(text).trim();
  if (len(text) <= budget) return text;
  if (budget <= 0) return '';
  const head = cut(text, budget + 1);
  // drop whole segments rather than cut a phrase in half (a romanized Japanese line cut mid-way changes its meaning):
  // a strong break (" | ", " — ", " (") is taken if it keeps at least 40% of the room, a weaker one (", ", ": ") 60%,
  // a plain space last
  const SEPS = [[' | ', 0.4], ['｜', 0.4], [' — ', 0.4], [' – ', 0.4], [' - ', 0.4], [' (', 0.4], ['（', 0.4],
    [' · ', 0.6], [': ', 0.6], ['：', 0.6], [', ', 0.6], ['、', 0.6], ['，', 0.6], [' ', 0]];
  let out = null;
  for (const [sep, keep] of SEPS) {
    const i = head.lastIndexOf(sep);
    if (i >= Math.max(Math.min(8, budget / 2), budget * keep)) { out = head.slice(0, i); break; }
  }
  if (out == null) out = cut(text, budget);
  out = out.replace(/\s*[|｜:：,，、·—–-]\s*$/u, '').trim();
  // unbalanced ( or （ → cut before it
  for (const [o, c] of [['(', ')'], ['（', '）'], ['[', ']'], ['「', '」']]) {
    const i = out.lastIndexOf(o); if (i >= 0 && out.indexOf(c, i) < 0) out = out.slice(0, i).trim();
  }
  return out.replace(/\s*[|｜:：,，、·—–-]\s*$/u, '').trim();
}

// templates: array of template strings (first one whose placeholders are all available wins)
// vars: { n, title, ...parsed groups }; shrink: which placeholder may be shortened to fit 100 characters
function formatTitle(templates, vars, { shrink = ['topic', 'title', 'word'], max = MAX } = {}) {
  for (const tpl of [].concat(templates)) {
    if (!varsOf(tpl).every((k) => vars[k] != null && String(vars[k]).trim() !== '')) continue;
    let v = { ...vars }, out = render(tpl, v);
    for (const k of [].concat(shrink)) {
      if (len(out) <= max) break;
      if (!varsOf(tpl).includes(k)) continue;
      const fixed = len(render(tpl, { ...v, [k]: '' }));
      v = { ...v, [k]: shorten(v[k], max - fixed) }; out = render(tpl, v);
    }
    if (len(out) > max) out = cut(out, max).trim();   // last resort (never expected with sane templates)
    return out.replace(/\s+/g, ' ').trim();
  }
  return null;
}

// does this title already carry the series number? → { n } or null
function numberedBy(title, templates) {
  for (const tpl of [].concat(templates || [])) {
    const m = String(title || '').replace(/\s+/g, ' ').trim().match(templateRegex(tpl));
    if (m && m.groups?.n) return { n: Number(m.groups.n), tpl };
  }
  return null;
}

// cleaned old title for {title}: #shorts removed, then each `clean` regex removed (e.g. an old series suffix)
function cleanTitle(title, clean = []) {
  let t = stripShorts(title);
  for (const re of [].concat(clean)) t = t.replace(new RegExp(re, 'iu'), '').trim();
  return t.replace(/\s+/g, ' ').trim();
}

// the whole decision for one title in one language
// spec: { main: [...], short: [...], parse?: regex string, clean?: [regex strings], keep?: [regex strings], shrink?: [...] }
// → { title, numbered: n|null, changed: bool, kept?: true }
function seriesTitle(oldTitle, spec, { n, short = false, extra = {} } = {}) {
  const templates = (short ? spec.short : spec.main) || [];
  const already = numberedBy(oldTitle, templates);
  if (already) return { title: oldTitle, numbered: already.n, changed: false };
  if ((spec.keep || []).some((re) => new RegExp(re, 'iu').test(oldTitle))) {
    const m = (spec.keep || []).map((re) => String(oldTitle).match(new RegExp(re, 'iu'))).find(Boolean);
    return { title: oldTitle, numbered: m?.groups?.n ? Number(m.groups.n) : null, changed: false, kept: true };
  }
  if (n == null) return { title: oldTitle, numbered: null, changed: false };
  const base = stripShorts(oldTitle);
  const parsed = spec.parse ? (base.match(new RegExp(spec.parse, 'iu'))?.groups || {}) : {};
  const vars = { ...extra, ...Object.fromEntries(Object.entries(parsed).filter(([, x]) => x != null).map(([k, x]) => [k, x.trim()])), n, title: cleanTitle(oldTitle, spec.clean) };
  const title = formatTitle(templates, vars, { shrink: spec.shrink || ['topic', 'title', 'word', 'rest'] });
  if (!title) return { title: oldTitle, numbered: null, changed: false };
  return { title, numbered: n, changed: title !== oldTitle };
}

// "📚 …: <playlist url>" line in the description: line 2 (after the first line), or replace an older 📚 playlist line
const playlistUrl = (id) => `https://www.youtube.com/playlist?list=${id}`;
function withSeriesLine(desc, line, playlistId) {
  const d = String(desc || '');
  if (playlistId && d.includes(`list=${playlistId}`)) return d;
  const lines = d.split('\n');
  const old = lines.findIndex((l) => /^📚/u.test(l.trim()) && /playlist\?list=/.test(l));
  if (old >= 0) { lines[old] = line; return lines.join('\n'); }
  if (!d.trim()) return line;
  lines.splice(1, 0, line);
  return lines.join('\n');
}

module.exports = { MAX, len, shorten, formatTitle, numberedBy, templateRegex, seriesTitle, cleanTitle, stripShorts, isShortTitle, withSeriesLine, playlistUrl, render };
