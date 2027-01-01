#!/usr/bin/env node
// Read lines aloud for a hand-made explainer: node upload/lines-tts.js <lines.json> <outDir>
// lines.json = { lang, voice: { languageCode, name }, speakingRate, lines: [{ id, text }] } → <outDir>/<id>.mp3
const fs = require('fs'), path = require('path');
const { synthesize } = require('./narration');
(async () => {
  const [file, outDir] = process.argv.slice(2);
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.mkdirSync(outDir, { recursive: true });
  let chars = 0;
  for (const l of j.lines) {
    await synthesize(l.text, j.lang, path.join(outDir, `${l.id}.mp3`), { [j.lang]: j.voice }, j.speakingRate || 1);
    chars += l.text.length; console.log('✔', l.id, l.text.length);
  }
  console.log('characters', chars);
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
