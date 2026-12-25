#!/usr/bin/env node
// Text check of <ID>.nuance.json without building anything: node vocab/nuance-check.js [--audio] IE/U15 IE/U16 …
// The unit text comes from vocab/units, or from the Mac pipeline output while the unit is not imported yet. --audio also wants the clips.
const fs = require('fs'), path = require('path'), NU = require('../upload/vocab-nuance');
const a = process.argv.slice(2), audio = a.includes('--audio'), OUT = '/Users/k/code/mec/vocab-comics/output'; let rc = 0; const quizzes = {};
for (const u of a.filter((x) => !x.startsWith('--'))) {
  const id = u.replace('/', '_'), dir = path.join(__dirname, 'units', u), src = [path.join(dir, `${id}.json`), path.join(OUT, u, `${id}.json`)].find((f) => fs.existsSync(f)); let bad;
  try { const U = JSON.parse(fs.readFileSync(src, 'utf8')), N = NU.read(dir, id, 'ko'); if (!N) throw new Error('no nuance file');
    bad = NU.check(N, { U, ID: id, UNIT: dir, wordOf: Object.fromEntries(U.words.map((w) => [w.word, w])) }).filter((x) => audio || !/\.mp3 is missing$/.test(x));
    N.quiz.forEach((q) => { const k = [q.answer, q.other].sort().join(' / '); (quizzes[k] ||= []).push(id); });
  } catch (e) { bad = [e.message]; }
  console.log(bad.length ? `✖ ${id}\n${bad.map((x) => '    ' + x).join('\n')}` : `✔ ${id}`); if (bad.length) rc = 1;
}
for (const [k, v] of Object.entries(quizzes)) if (v.length > 1) console.log(`  note: the pair ${k} is used in ${v.join(', ')}`);
process.exit(rc);
