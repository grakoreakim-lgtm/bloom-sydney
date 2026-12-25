# Vocabulary comic units (input for `upload/vocab-comic.js`)

Units are made on the Mac (script JSON, panels, audio) and kept in Drive `만화영단어/<series folder>/UNN/`. This repo only assembles.

Rules from the production room (2026-12-05):
- **Ready check:** use a unit only when `READY.json` exists in its Drive folder and every path in its `files` map exists with exactly
  that byte size. Skip units with `NOT_READY.md` or no `READY.json` and retry later (READY.json is removed during a re-upload and
  written last).
- **Extras:** 7 or 11 cuts → `_END` only; 6 or 10 cuts → `_OPEN`, `_END`; 9 cuts → `_OPEN`, `_END`, `_THUMB`. The assembler falls
  back to the first / last panel when an extra is missing.
- **Re-crop 2026-12-05:** JR U01–U03 were re-cropped (frame lines trimmed, true 1920×1080) and audio re-normalised (`audio_sec`
  changed slightly). Anything fetched before that must be fetched again before rendering U02 / U03. The U01 copy in this repo is
  the earlier one (thin frame lines only).

## Title and thumbnail, Korean channel (owner 2026-12-25)

Every main video of every series (JR, AD, TC, TF, IE) uses one form. Shorts and the en / ja / zh channels are not covered.
- **Title:** `<series name> Unit <n> | <short topic> | 상황 보고 뉘앙스로 외우기`. `n` = unit number inside the series, no leading zero.
  No word count, sample words or level.
- **Thumbnail:** the short topic in large letters on top, badge `Unit <n> · <series> <count>개` below.
- **Short topic:** about 10 characters, in `vocab/short-topics.ko.json`. Without an entry the unit title is cut at a natural break.
- **One source:** names and templates are in `vocab/strings.json` (`stdTitle`, `stdName`, `stdThumb`, `stdThumbName`), built by
  `upload/vocab-standard.js`. `plan/series.json` must list the same title form first, or the nightly organize run rewrites it.
  A new series needs a name in both maps; `upload/vocab-standard.test.js` fails until it has one.

## "Same meaning, different use" — `<ID>.nuance.json` (owner 2026-12-25, Korean edition, every IELTS unit not yet uploaded)

Why: next to plain "word = meaning" videos the viewer must FEEL that knowing when a word is used beats knowing its meaning. We never name or
run down other channels. The file drives the opening of the main video, the red "when it is used" line under each meaning, the second try
near the end, and the three Shorts ("A? B? 둘 중 뭐가 맞을까요?"). Example: `IE/U14/IE_U14.nuance.json`. Check: `node vocab/nuance-check.js IE/U14`.

- `quiz` — 3 items. `[0]` is the strongest: it opens the main video and is the first Short.
  - `answer`: a target word of `panel`. Prefer a panel with ONE target word; three different panels.
  - `other`: a common word a Korean learner would really put there by mistake, usually easier than the answer. It must share a dictionary
    meaning with the answer. NOT a look-alike spelling (adapt/adopt, parole/patrol): those do not show nuance.
  - `shared`: the Korean meaning people learn for BOTH words (≤12 characters). A dictionary would have to agree for both.
  - `ask`: the scene in Korean, one sentence, spoken style (해요체), ≤40 characters, no English word of the pair. It must describe what the
    picture shows AND rule the other word out: a teacher must not be able to defend `other`.
  - `answer_use`, `other_use`: when each is used, ≤20 characters, "~할 때" form; read side by side the difference is obvious at once.
- `again` — the pair of `quiz[0]` in a NEW English sentence (≤90 characters, one `____`), natural and at IELTS level. `base` is the right word of the pair,
  `answer` the form that stands in the gap (went, exploited …), `ko` the translation (≤40). Only one of the two words may fit. Best when the right word here
  is the OTHER one than in `quiz[0]`, if that sentence is natural: the viewer then chooses by use, not from memory.
- `uses` — every word of the unit: when it is used, ≤20 characters, "~할 때" form. It adds something the meaning does not say (who, where, what
  tone, how strong, what it goes with) and fits the panel. Never the meaning over again ("규제하다" → not "규제할 때" but "법과 규칙으로 관리할 때").
- True first: a use line must not be narrower than the word really is in a way a teacher would call wrong. Plain Korean, no hard Sino-Korean words.
