#!/usr/bin/env node
// Drafts → phrases/<id>.json for the travel series. A draft file is a JSON array of episodes without the fields that are
// the same for the whole language (added here).   node upload/travel-import.js <thai|mandarin|malay|jp> drafts.json
const fs = require('fs');
const path = require('path');
const V = (languageCode, a, b) => ({ voice: { languageCode, name: `${languageCode}-${a}` }, fallbackVoice: { languageCode, name: `${languageCode}-${b}` } });
const LANGS = {
  jp: { country: '일본', flag: '🇯🇵', target: { lang: 'ja', label: { ko: '일본어' }, ...V('ja-JP', 'Chirp3-HD-Leda', 'Neural2-B') } },
  thai: { country: '태국', flag: '🇹🇭', target: { lang: 'th', label: { ko: '태국어' }, ...V('th-TH', 'Chirp3-HD-Leda', 'Neural2-C') } },
  mandarin: { country: '중국', flag: '🇨🇳', target: { lang: 'zh', label: { ko: '중국어' }, ...V('cmn-CN', 'Chirp3-HD-Leda', 'Wavenet-A') } },
  malay: { country: '말레이시아', flag: '🇲🇾', target: { lang: 'ms', label: { ko: '말레이어' }, ...V('ms-MY', 'Wavenet-A', 'Standard-A') } },
};
const [key, file] = process.argv.slice(2), L = LANGS[key];
if (!L || !file) { console.error('usage: travel-import.js <jp|thai|mandarin|malay> <drafts.json>'); process.exit(1); }
for (const e of JSON.parse(fs.readFileSync(file, 'utf8'))) {
  if (!new RegExp(`^${key}-[a-z0-9-]+$`).test(e.id)) throw new Error(`bad id ${e.id}`);
  const { id, topic, ...rest } = e;
  fs.writeFileSync(path.join(__dirname, '..', 'phrases', `${id}.json`), JSON.stringify({ id, channel: 'ko', country: L.country, topic, flag: L.flag, target: L.target, checkedOn: new Date().toISOString().slice(0, 10), thumbYear: '2027', ...rest }, null, 1) + '\n');
  console.log(`✔ phrases/${id}.json`);
}
