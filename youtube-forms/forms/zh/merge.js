// Adds a language edition (e.g. Simplified Chinese) to a form without touching its ko/en text.
// zh/<form>.js gives the text per step index; anything it leaves out (route, flag, bad/good examples …) is taken from `en`.
//   require('./zh/merge')(module.exports, 'zh', require('./zh/mdac'))
// keys: strings, country, title, shortTitle, videoTitle, steps: [...], stepsLive: [...]  (one entry per step, null = copy en)

function mergeStep(step, lang, add) {
  if (!step) return;
  if (step.type === 'card') { step.card[lang] = { ...step.card.en, ...(add || {}) }; return; }
  const en = step.text.en;
  step.text[lang] = { ...en, ...(add || {}), speech: { ...(add?.speech || {}) } };
  if (!add?.speech && en.speech) step.text[lang].speech = { ...en.speech };   // no translation → narrated in English (should not happen)
}

module.exports = function merge(form, lang, ed) {
  for (const k of ['strings', 'country', 'title', 'shortTitle', 'videoTitle']) if (ed[k] && form[k]) form[k][lang] = ed[k];
  const apply = (steps, adds) => { if (!steps || !adds) return; if (adds.length !== steps.length) throw new Error(`${form.id} ${lang}: ${adds.length} entries for ${steps.length} steps`); steps.forEach((s, i) => mergeStep(s, lang, adds[i])); };
  apply(form.steps, ed.steps);
  if (form.stepsLive && ed.stepsLive) {
    // stepsLive may share its last step (outro) with steps: merge only the ones not already done
    form.stepsLive.forEach((s, i) => { if (!(s.type === 'card' ? s.card[lang] : s.text[lang])) mergeStep(s, lang, ed.stepsLive[i]); });
    if (ed.stepsLive.length !== form.stepsLive.length) throw new Error(`${form.id} ${lang}: ${ed.stepsLive.length} live entries for ${form.stepsLive.length} steps`);
  }
  return form;
};
