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
