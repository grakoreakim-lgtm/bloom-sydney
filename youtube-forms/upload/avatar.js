// Guide character in the corner of a tutorial (owner 2026-12-12, OWNER-RULES §40 in follow-done-ops).
// After mux: builds a narration-only track, lets avatar/track.py draw the character frame by frame (mouth from the
// voice, blinks, calm expressions, corner moves away from the highlight), and lays it over the video.
// Config: avatar: { enabled, character } — kit in avatar/characters/<character>/ (base, m_*, e_*, w_* PNGs).
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function voiceOnly(cues, clips, out) {
  const placed = cues.filter((c) => clips[c.id]);
  const inputs = placed.map((c) => `-i "${clips[c.id].file}"`).join(' ');
  const f = placed.map((c, i) => `[${i}:a]adelay=${Math.max(0, c.t)}|${Math.max(0, c.t)}[a${i}]`);
  f.push(`${placed.map((_, i) => `[a${i}]`).join('')}amix=inputs=${placed.length}:duration=longest:normalize=0[v]`);
  execSync(`ffmpeg -y -loglevel error ${inputs} -filter_complex "${f.join(';')}" -map "[v]" -ac 1 -ar 16000 "${out}"`, { shell: '/bin/bash' });
  return out;
}

/** video → video with the character; returns the new path (the input is kept as <name>.noavatar.mp4) */
function addAvatar(video, cues, clips, { character = 'guide', root = path.join(__dirname, '..') } = {}) {
  const kit = path.join(root, 'avatar', 'characters', character);
  if (!fs.existsSync(path.join(kit, 'base.png'))) throw new Error(`avatar kit missing: ${kit}/base.png`);
  const stem = video.replace(/\.mp4$/, '');
  const wav = voiceOnly(cues, clips, `${stem}.voice.wav`);
  const cueFile = `${stem}.avcues.json`;
  fs.writeFileSync(cueFile, JSON.stringify(cues.filter((c) => clips[c.id]).map((c) => ({ id: c.id, t: c.t, dur: clips[c.id].durationMs }))));
  execSync(`python3 "${path.join(root, 'avatar', 'track.py')}" --video "${video}" --voice "${wav}" --cues "${cueFile}" --kit "${kit}" --out "${stem}.av"`, { stdio: 'inherit' });
  const t = JSON.parse(fs.readFileSync(`${stem}.av.json`, 'utf8'));
  // x = right corner, except inside the "left" spans (a sum of between() terms, no deep nesting)
  const left = t.leftSpans.map(([s, e]) => `between(t,${s.toFixed(3)},${e.toFixed(3)})`).join('+');
  const x = left ? `${t.xRight}-${t.xRight - t.xLeft}*min(1,${left})` : `${t.xRight}`;
  const exprFile = `${stem}.av.filter`;
  fs.writeFileSync(exprFile, `[1:v]format=rgba[a];[0:v][a]overlay=x='${x.replace(/,/g, '\\,')}':y=${t.y}:eof_action=pass:format=auto[v]`);
  const kept = `${stem}.noavatar.mp4`;
  fs.renameSync(video, kept);
  execSync(`ffmpeg -y -loglevel error -i "${kept}" -i "${stem}.av.mov" -filter_complex_script "${exprFile}" -map "[v]" -map 0:a -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a copy -movflags +faststart "${video}"`, { stdio: 'inherit' });
  [wav, cueFile, `${stem}.av.mov`, exprFile].forEach((f) => { try { fs.unlinkSync(f); } catch {} });
  console.log(`    avatar ${character}: ${t.switches} corner moves, mouth open ${Math.round(t.mouthOpenShare * 100)}% of frames`);
  return video;
}

module.exports = { addAvatar };
