# Spot the difference + Japanese words (틀린그림찾기)

One episode = 10 puzzles. Each puzzle shows the original picture next to a changed copy. Every changed thing is an
object worth learning in Japanese, so the viewer finds it and learns its word in the same moment.

```
node upload/spot.js spot/jp-spot-01.json --preview     # only the changed pictures + zoom sheets + picture checks
node upload/spot.js spot/jp-spot-01.json --fake-tts    # full local build, silent voice (no API key needed)
node upload/spot.js spot/jp-spot-01.json --upload      # real voices, upload PRIVATE (add --date YYYY-MM-DD to schedule)
```

Output in `out/spot/<id>/`: `<id>.mp4` (16:9), `<id>.png` (thumbnail), `<id>.qa.json`, `<id>.description.txt`,
`<id>.short<n>.mp4` (vertical, one per puzzle that has a `short` hook line; `--no-shorts` skips them).
`--preview` writes `preview/q<n>.changed.png`, `q<n>.answers.png` and `q<n>.zoom.png` (before/after per difference).

## How the changed picture is made
No image model. The original picture (1280x720, from `phrases/art/`) is drawn in HTML, and a clipped copy of the same
image is laid over each `box`. The answers are therefore exact, and the build checks them pixel by pixel.

| `change` | What happens | Needs |
|---|---|---|
| `recolor` | CSS filter `hue-rotate(hue) saturate(sat) brightness(bright)`. For white or grey objects use `tint` (a colour multiplied over the object). | `poly` in most cases |
| `remove` | The box is covered with a patch copied from a plain area of the same picture. | `from: [x, y]` |
| `flip` | The box content is mirrored. Use it on things with a flat surrounding (a row of sushi on a board). | |
| `grow` / `shrink` | The object is scaled (`scale`, default 1.35 / 0.7) around `anchor` (`center`, `bottom`, `top`, `left`, `right`). `shrink` puts a `from` patch underneath. | `poly`; `from` for shrink |
| `copy` / `move` | The box content is pasted at `to: [x, y]`. `move` also covers the old place with a `from` patch. | `to`, `poly`; `from` for move |

Edges: a plain box fades out softly (`feather`, about 3 px), so leave about 10 px of air around the object.
`poly: [[x, y], …]` clips the copy to the object's own outline instead. Then no rectangle can show, on any background.
Draw the poly just inside the ink outline: black ink does not change under a colour filter.

What works and what does not (learned on the pilot):
- `recolor` with a `poly` is the cleanest change. Without a poly, coloured background inside the box changes too.
- `remove` only on a flat background. Take `from` from the same height (`y`), so horizontal lines carry on.
- `grow` and `copy` with a `poly` are clean on any background. `grow` looks a little soft when zoomed in.
- Do not use: glasses on a face, objects held in front of patterned shelves, anything half hidden by a hand.

## Episode file
- `words`: every word once: `"お箸": { "pron": "오하시", "ko": "젓가락", "tie": "お箸をください = 젓가락 주세요" }`.
  `tie` links the word to a phrase lesson (text only, shown under the word card). Use phrases from the phrase episodes.
- `puzzles[]`: `art` (`<folder>/p<n>` under `artRoot`), `stars` 1–5, optional `seconds`, `short` (hook line → vertical
  Short), `hint` (replaces the automatic "하나는 그림 오른쪽 위에 있어요"), and `diffs[]`.
- `diffs[]`: `ja` (key in `words`), `box: [x, y, w, h]` in source pixels, `change`, plus the fields in the table above.
  `what` replaces the default line ("색이 달라요", "사라졌어요" …). `bonus: true` marks the one hidden difference.

Finding boxes: look at the picture, write a first guess, run `--preview`, look at `q<n>.zoom.png`, and adjust until the
change is clearly visible and no edge shows. Reject objects that cannot be changed cleanly.

## Difficulty
Puzzles go from easy to hard. Stars are set by hand, and the build suggests a value from the data:

```
star = 1 + (differences − 3)                       3 → 5 differences
         + size of the smallest change             ≥12000 px²: 0 · ≥5000: 0.5 · ≥2000: 1 · smaller: 1.5
         + 1.5 × share of "shape" changes          flip, grow, shrink, copy, move (colour and missing objects are easier)
       rounded, between 1 and 5
```

A hand-set star that differs from the suggestion by more than 1 gives a QA warning.
Time limit: ★1–2 = 30 s, ★3 = 25 s, ★4–5 = 20 s (`seconds` overrides). Shorts: 10 s, or 12 s for ★4–5.

## Flow
1. Intro (two sentences).
2. Per puzzle: title card ("문제 3 · 난이도 ★★★ · 다른 곳 4개 · 25초") → countdown (shrinking bar + seconds, a soft tick
   in the last 5 s, a hint at half time: the quarter of the picture is marked) → answers: circles appear one by one on
   both pictures while the word card shows Japanese, Hangul reading, meaning and the phrase tie; the word is heard
   twice (normal, then 0.78 speed).
3. After puzzles 3, 6 and 9: recall round. Only the cropped object, "일본어로?" for 3 s, then the answer with audio
   (at most `recallMax`, default 6; words that come back later and words with a phrase tie go first).
4. Last puzzle: one extra difference that is never revealed ("숨은 1개는 댓글로!").
5. Final word test (all words as a grid of crops, each lit for 2 s, then answered) and the recap card.

Memory design: guess first, see the object with the word (dual coding), meet important words again in a later puzzle
(spaced repetition, at least 3 words must repeat), and recall them three times (round, final test, recap).

## QA (the build fails)
- Every box, poly, `from` patch and `to` target is inside the picture; boxes in one puzzle do not overlap.
- The changed picture differs from the original inside every box (at least 3% of its pixels) and nowhere else
  (6 px margin).
- Exactly one `bonus` difference, on the last puzzle. 3–5 revealed differences per puzzle, stars never go down.
- Audio parts and video length line up (as in `phrases.js`), every chapter is at least 10 s, the video is 8–15 minutes,
  every Short is under 59 s.

Narration uses the same voices, one-voice fallback and disk cache (`out/tts-cache`) as `phrases.js`.
Pictures have no text. Every word on screen is drawn by the code.
