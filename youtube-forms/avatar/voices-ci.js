// CI helper for .github/workflows/tutor-sample.yml (step "voices"): makes the narration clips of request.forms in the
// chosen voice set, then listens to EVERY final clip (also the ones reused from last time) and writes check.json.
// request.redo = ["<cue id>", ...] removes those clips first so they are made again.
const fs = require('fs');
const path = require('path');
const { narrate, checkLog, transcribe, similarity, forCheck } = require('../upload/narration');
const cfg = require('../upload/config.ci.json');
const req = require('./ci-request.json');
const OUT = process.argv[2] || '/tmp/out';
const MIN = 0.85;

(async () => {
  const report = [];
  for (const fl of req.forms.split(',')) {
    const [f, lang] = fl.split(':');
    const form = require(`../forms/${f}.js`);
    const target = (cfg.liveForms || []).includes(f) ? 'live' : (cfg.target || 'mock');
    const voices = { ...cfg.tts.voices, [lang]: cfg.tts.sets[req.voiceSet || 'gemini'][lang] };
    const opts = { voices, speakingRate: cfg.tts.speakingRate, target };
    const cache = path.join(OUT, 'tts-cache');
    if ((req.redo || []).length) {   // first pass only to learn the file names of the lines to redo
      const before = new Set(fs.existsSync(cache) ? fs.readdirSync(cache) : []);
      const known = await narrate(form, lang, cache, { ...opts, onlyCached: true }).catch(() => null);
      for (const id of req.redo) {
        const c = known && known[id];
        if (c && before.has(path.basename(c.file))) { fs.unlinkSync(c.file); console.log('redo', id); }
      }
    }
    const clips = await narrate(form, lang, cache, opts);
    console.log(fl, Object.keys(clips).length, 'clips');
    for (const [id, c] of Object.entries(clips)) {
      const made = checkLog.find((x) => x.text === c.text.slice(0, 80) && typeof x.score === 'number');
      let score = made ? made.score : null; let heard = made && made.heard;
      if (score == null) {
        heard = await transcribe(fs.readFileSync(c.file), lang).catch((e) => { transcribe.lastError = e.message; return null; });
        if (heard != null) score = Math.max(similarity(heard, c.text), similarity(forCheck(heard), forCheck(c.text)));
      }
      report.push({ form: fl, id, score: score == null ? null : +score.toFixed(3), text: c.text, heard: score != null && score < MIN ? heard : undefined });
    }
  }
  fs.writeFileSync(path.join(OUT, 'check.json'), JSON.stringify(report, null, 1));
  const none = report.filter((x) => x.score == null), bad = report.filter((x) => x.score != null && x.score < MIN);
  console.log(`voice check: ${report.length - none.length - bad.length}/${report.length} passed, ${bad.length} low, ${none.length} not checked`);
  bad.forEach((x) => console.log('  ✖', x.score, x.id, x.text, '| heard:', x.heard));
  if (none.length) console.log('  checker error:', transcribe.lastError || '(none recorded)');
})().catch((e) => { console.error(e); process.exit(1); });
