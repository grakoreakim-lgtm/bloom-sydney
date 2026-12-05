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
