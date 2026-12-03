# Spot-the-difference pilot (틀린그림찾기 시범편)

- **What**: `spot/jp-spot-01.json` — 10 puzzles, 23 words (+1 hidden bonus), stars 1–5, countdown 30 → 20 s, recall rounds and a final test.
  Pictures reuse the comic art (no new image cost); narration is the only cost.
- **Owner approval**: 2026-12-02 ("승인" — main + 3 Shorts may be published).
- **Main**: https://youtu.be/gyX_lXvdBL8 — built by `spot` run 47064286623 (QA PASS, main voice, 680 s), frames checked, made public 2026-12-03 ~08:40 UTC.
- **Shorts (3)**: not uploaded on 12-03, to stay under the daily upload limit (nightly run uses 4). Upload on 12-04 after 08:00 UTC with
  `spot.yml` inputs `main_url=https://youtu.be/gyX_lXvdBL8`, `shorts=true`, then check and publish with `set-public`.

## What to compare (judge 2026-12-17, two weeks)
| Measure | Spot main | Comic main (hl0UktSTmHk) | Card main (EpjxLcb2UIk) |
|---|---|---|---|
| Views at 14 days | | | |
| Average view duration / % | | | |
| Comments (answers, scores) | | | |
| Subscribers gained | | | |

Shorts: views of the 3 spot Shorts vs. the quiz Shorts of the same weeks.

## Decision rule
- Spot main beats both phrase mains on views **and** keeps ≥ 35 % average view → make one spot episode per comic episode (free art reuse).
- Only the Shorts work → keep spot as Shorts-only.
- Neither → stop; keep the tool for occasional use.
