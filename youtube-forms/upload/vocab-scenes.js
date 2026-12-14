// Scene encoder for the vocab "권" long video (owner 2026-12-12, OWNER-RULES §29/§45-5): used by vocab-comic.js --volume and
// upload/vocab-volume.js. A scene = one picture (slow 5% zoom) + transparent overlays switched on by time + sound clips placed on
// the scene's own clock. The daily episode keeps its own inline copy in vocab-comic.js on purpose (§45: one change at a time —
// the daily videos are not touched by the volume work); keep the two in step when the look changes.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const sh = (c) => execSync(c, { stdio: ['ignore', 'pipe', 'pipe'], shell: '/bin/bash', maxBuffer: 1 << 26 }).toString();
const dur = (f) => Number(sh(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${f}"`).trim());

// every part made here has the same streams (1920x1080 30 fps h264 yuv420p, AAC 44.1 kHz stereo), so parts join with -c copy
function encodeScenes(scenes, out, { tmpDir, W = 1920, H = 1080, FPS = 30, log = () => {} }) {
  fs.mkdirSync(tmpDir, { recursive: true });
  let seq = 0; const tmp = (ext) => path.join(tmpDir, `s${String(++seq).padStart(5, '0')}.${ext}`);
  const vids = [];
  scenes.forEach((s) => { s.d = s.d ?? s.parts.reduce((a, p) => a + p.d, 0); });
  for (const [i, s] of scenes.entries()) {
    const o = tmp('mp4'), n = Math.max(1, Math.round(s.d * FPS)); let t = 0;
    const ins = s.parts.map((p) => `-loop 1 -t ${s.d.toFixed(3)} -i "${p.ov}"`).join(' '), masks = s.parts.filter((p) => p.blur);
    const mIns = masks.map((p) => `-loop 1 -t ${s.d.toFixed(3)} -i "${p.blur.mask}"`).join(' ');
    const zoom = s.still ? `scale=${Math.round(W * 1.08 / 2) * 2}:${Math.round(H * 1.08 / 2) * 2},crop=${W}:${H},fps=${FPS}` : `scale=${W * 2}:${H * 2},zoompan=z='1+0.05*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${n}:s=${W}x${H}:fps=${FPS}`;
    let chain = `[0:v]${zoom}${s.dim ? `,eq=brightness=${-s.dim}:saturation=${1 - s.dim}` : ''}[b0]`;
    s.parts.forEach((p, k) => { const en = `enable='between(t,${t.toFixed(3)},${(t + p.d - 0.001).toFixed(3)})'`; let src = `b${k}`;
      if (p.blur) { const B = p.blur, mi = s.parts.length + 1 + masks.indexOf(p);
        chain += `;[b${k}]split[s${k}a][s${k}b];[s${k}b]crop=${B.w}:${B.h}:${B.x}:${B.y},boxblur=14:2,format=rgba[bl${k}];[${mi}:v]format=gray,scale=${B.w}:${B.h}[mk${k}];[bl${k}][mk${k}]alphamerge[bm${k}];[s${k}a][bm${k}]overlay=${B.x}:${B.y}:${en}[c${k}]`; src = `c${k}`; }
      chain += `;[${src}][${k + 1}:v]overlay=0:0:${en}[b${k + 1}]`; t += p.d; });
    chain += `;[b${s.parts.length}]fade=t=in:st=0:d=0.25,format=yuv420p[v]`;
    const img = s.img ? `${s.still ? '-loop 1 ' : ''}-i "${s.img}"` : `-f lavfi -i color=c=0x101626:s=${W}x${H}:r=${FPS}`;
    sh(`ffmpeg -y -loglevel error ${img} ${ins} ${mIns} -filter_complex "${chain}" -map "[v]" -frames:v ${n} -r ${FPS} -c:v libx264 -preset veryfast -crf 20 "${o}"`);
    vids.push(o); s.d = n / FPS; if (i % 20 === 19) log(`  scenes ${i + 1}/${scenes.length}`);
  }
  const vList = tmp('txt'); fs.writeFileSync(vList, vids.map((f) => `file '${f}'`).join('\n'));
  const silent = tmp('mp4'); sh(`ffmpeg -y -loglevel error -f concat -safe 0 -i "${vList}" -c copy "${silent}"`);
  const length = scenes.reduce((a, s) => a + s.d, 0);
  const ev = []; let t0 = 0; for (const s of scenes) { s.sounds.forEach((x) => ev.push({ f: x.f, at: t0 + x.at })); t0 += s.d; }
  if (ev.length) {
    const voice = tmp('wav'), script = tmp('txt');
    fs.writeFileSync(script, ev.map((e, k) => `[${k}:a]aresample=44100,aformat=channel_layouts=mono,adelay=${Math.round(e.at * 1000)}[a${k}]`).join(';') + `;${ev.map((_, k) => `[a${k}]`).join('')}amix=inputs=${ev.length}:normalize=0:duration=longest,apad=whole_dur=${length.toFixed(3)}[a]`);
    sh(`ffmpeg -y -loglevel error ${ev.map((e) => `-i "${e.f}"`).join(' ')} -filter_complex_script "${script}" -map "[a]" -t ${length.toFixed(3)} -c:a pcm_s16le "${voice}"`);
    sh(`ffmpeg -y -loglevel error -i "${silent}" -i "${voice}" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -ar 44100 -ac 2 -t ${length.toFixed(3)} -movflags +faststart "${out}"`);
  } else {
    sh(`ffmpeg -y -loglevel error -i "${silent}" -f lavfi -i anullsrc=r=44100:cl=stereo -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -ar 44100 -ac 2 -t ${length.toFixed(3)} -movflags +faststart "${out}"`);
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return dur(out);
}

module.exports = { encodeScenes, sh, dur };
