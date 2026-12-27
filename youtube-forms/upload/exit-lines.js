// "What was being said when most viewers left" (owner 2026-12-27) — used by weekly-analytics.js, read-only.
//
// exitWindows(): from an audience-retention curve (100 points, 1% steps) to at most two moments in seconds: the biggest
// drop of all, and the biggest drop after the opening (10%–95%), because the biggest one is nearly always the first
// seconds. linesAt(): the narration heard around that moment. Lines come only from a real source, in this order:
//   1. the explainer timeline of the private ops repo (explainer/ledger.json → explainer/timelines/<slug>.json)
//   2. a transcript saved earlier (seo/transcripts/<videoId>.json)
//   3. our own video's captions (captions.list 50 + captions.download 200 quota units), saved so it is paid for once
// No source → "대사 없음". Nothing is ever guessed.

const fs = require('fs');
const path = require('path');

const LOW_VIEWS = 100;            // fewer views than this: the curve is only a hint
const MAX_LENGTH_GAP = 3;         // seconds a timeline may differ from the published video before it is not trusted
const NO_CAPTION_DAYS = 14;       // ask again for a video without captions after this many days
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;

/* pts: [[ratio 0.01…1, audienceWatchRatio], …] → [{ kind, from, to, drop, leftPct }] (seconds) */
function exitWindows(pts, seconds) {
  if (!seconds || !Array.isArray(pts) || pts.length < 20) return [];
  const p = pts.slice().sort((a, b) => a[0] - b[0]);
  const win = Math.max(2, Math.min(5, Math.ceil(12 / (seconds / 100))));
  const best = (lo, hi) => {
    let b = null;
    for (let i = 0; i + win < p.length; i++) {
      if (p[i][0] < lo || p[i + win][0] > hi) continue;
      const d = p[i][1] - p[i + win][1];
      if (d > 0 && (!b || d > b.d + 1e-9)) b = { d, i };
    }
    return b;
  };
  const shape = (kind, b) => ({
    kind, from: r1(p[b.i][0] * seconds), to: r1(p[b.i + win][0] * seconds), drop: r2(b.d),
    leftPct: p[b.i][1] > 0 ? Math.round((b.d / p[b.i][1]) * 100) : null      // share of those still watching who left
  });
  const all = best(0, 1), later = best(0.1, 0.95);
  const out = [];
  if (all) out.push(shape('biggest', all));
  if (later && (!all || later.i !== all.i)) out.push(shape('afterOpening', later));
  return out;
}

/* cues: [{ t0, t1, text }] → text heard from a few seconds before the drop until its end ('' = nothing was said) */
function linesAt(cues, from, to, lead = 4) {
  const text = cues.filter((c) => c.t1 > from - lead && c.t0 < to).map((c) => String(c.text).replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ');
  return text.length > 400 ? `${text.slice(0, 399)}…` : text;
}

/* SRT or VTT text → cues */
function parseSrt(srt) {
  const t = (s) => { const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(s); return m ? Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`) : null; };
  const cues = [];
  for (const block of String(srt).replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n'), i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->'), text = lines.slice(i + 1).join(' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    if (text && t(a) !== null && t(b) !== null) cues.push({ t0: t(a), t1: t(b), text });
  }
  return cues;
}

/* explainer videos: the timeline written when the video was rendered */
function explainerCues(opsDir, videoId, seconds) {
  try {
    const row = JSON.parse(fs.readFileSync(path.join(opsDir, 'explainer', 'ledger.json'), 'utf8')).videos.find((v) => v.youtubeId === videoId);
    if (!row || !row.timeline) return null;
    const tl = JSON.parse(fs.readFileSync(path.join(opsDir, row.timeline), 'utf8'));
    const cues = (tl.beats || []).filter((b) => b.text && Number.isFinite(b.t0) && Number.isFinite(b.t1)).map(({ t0, t1, text }) => ({ t0, t1, text }));
    const total = tl.total || (cues.length ? cues[cues.length - 1].t1 : 0);
    if (!cues.length || Math.abs(total - seconds) > MAX_LENGTH_GAP) return null;
    return cues;
  } catch (e) { return null; }
}

/* the track to read: made by us in the spoken language → automatic → any other track made by us */
function pickTrack(items, lang) {
  const ok = (items || []).filter((i) => i.snippet && !i.snippet.isDraft && i.snippet.status !== 'failed');
  const base = (l) => String(l || '').toLowerCase().split('-')[0];
  const kind = (i) => String(i.snippet.trackKind || '').toLowerCase();
  const asr = ok.find((i) => kind(i) === 'asr'), own = ok.filter((i) => kind(i) !== 'asr');
  const spoken = base(asr ? asr.snippet.language : lang);
  return own.find((i) => base(i.snippet.language) === spoken) || asr || own[0] || null;
}

const isQuota = (e) => /quota|rateLimit/i.test(`${JSON.stringify(e?.response?.data?.error || '')} ${e?.message || ''}`);

/* fills video.retention.exits[].lines for every channel; captions are bought for at most maxCaptions videos.
   jobs: [{ yt, lang, videos }] · returns counts only (safe for the public log) */
async function addExitLines(jobs, { opsDir, dir, maxCaptions = 4, now = Date.now() }) {
  const count = { videos: 0, timeline: 0, saved: 0, captions: 0, none: 0 };
  const todo = jobs.flatMap((j) => j.videos.filter((v) => v.retention?.exits?.length).map((v) => ({ v, ...j }))).sort((a, b) => !!a.v.short - !!b.v.short || b.v.views - a.v.views);   // long videos first: their scripts gain most
  let left = maxCaptions;
  const isAuto = (kind) => String(kind || '').toLowerCase() === 'asr';
  for (const { v, yt, lang } of todo) {
    count.videos++;
    const file = path.join(dir, `${v.id}.json`);
    let auto = false, source = 'timeline', cues = opsDir ? explainerCues(opsDir, v.id, v.seconds) : null, stored = null;
    if (!cues) {
      try { stored = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* not saved yet */ }
      if (stored?.cues?.length) { cues = stored.cues; source = 'saved'; auto = isAuto(stored.trackKind); }
    }
    const askedLately = stored && !stored.cues?.length && now - Date.parse(stored.checked) < NO_CAPTION_DAYS * 864e5;
    if (!cues && yt && left > 0 && !askedLately && v.views >= LOW_VIEWS) {
      left--;
      try {
        const track = pickTrack((await yt.captions.list({ part: ['snippet'], videoId: v.id })).data.items, lang);
        let got = [];
        if (track) {
          const res = await yt.captions.download({ id: track.id, tfmt: 'srt' }, { responseType: 'text' });
          got = parseSrt(typeof res.data?.text === 'function' ? await res.data.text() : res.data);
        }
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, JSON.stringify({ videoId: v.id, checked: new Date(now).toISOString(), language: track?.snippet.language || null, trackKind: track?.snippet.trackKind || null, cues: got }) + '\n');
        if (got.length) { cues = got; source = 'captions'; auto = isAuto(track.snippet.trackKind); }
      } catch (e) { if (isQuota(e)) left = 0; }
    }
    v.retention.lowViews = v.views < LOW_VIEWS;
    v.retention.linesFrom = cues ? source : null;
    if (auto) v.retention.autoCaptions = true;            // speech recognition: words can be wrong
    for (const x of v.retention.exits) x.lines = cues ? linesAt(cues, x.from, x.to, v.short ? 1 : 4) : null;
    count[cues ? source : 'none']++;
  }
  return count;
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* Korean lines for one channel's section of the weekly summary */
function exitMarkdown(videos, max = 5) {
  const vs = videos.filter((v) => v.retention?.exits?.length).slice(0, max);
  if (!vs.length) return [];
  const out = ['**가장 많이 나간 순간에 하던 말** (이유가 아니라 그때 나온 대사입니다)'];
  for (const v of vs) {
    out.push(`- ${String(v.title || v.id).slice(0, 60)}${v.short ? ' (쇼츠)' : ''} · 조회 ${v.views}${v.retention.lowViews ? ' · 숫자가 적어 참고만' : ''}${v.retention.autoCaptions ? ' · 자동 자막이라 글자가 틀릴 수 있음' : ''}`);
    for (const x of v.retention.exits) {
      const said = x.lines === null || x.lines === undefined ? '대사 없음(자료가 없음)' : x.lines ? `"${x.lines}"` : '그때는 말이 없음';
      out.push(`  - ${x.kind === 'biggest' ? '가장 크게' : '첫 부분 뒤'} ${clock(x.from)}~${clock(x.to)}${x.leftPct === null ? '' : `, 보던 사람의 ${x.leftPct}%가 나감`}: ${said}`);
    }
  }
  return [...out, ''];
}

module.exports = { exitWindows, linesAt, parseSrt, explainerCues, pickTrack, addExitLines, exitMarkdown, isQuota, LOW_VIEWS };
