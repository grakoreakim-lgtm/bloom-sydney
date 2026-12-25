#!/usr/bin/env node
// First comment under every Wren / Mockday video (owner approved 2026-12-25, follow-done-ops OWNER-RULES §75, texts in
// handover/youtube-first-comment.md): free-test link + subscribe link, written as the channel.
//   node upload/first-comment.js --days 3               # videos of the last 3 days (runs after every explainer-upload)
//   node upload/first-comment.js --days 0 [--limit 60]  # all videos of both channels (backfill)
//   … --dry    print only   ·   --test   check the texts, no network
// Safe to run again: a video that already has our comment (link tag "ytc-") is skipped. Private and made-for-kids videos are
// skipped (kids videos have no comments). The API cannot pin a comment. 50 quota units per comment.
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const SUB = { wren: 'https://www.youtube.com/@wrenpractice?sub_confirmation=1', testhub: 'https://www.youtube.com/@mockdayprep?sub_confirmation=1' };

function comment(channel, v) {
  const desc = v.description || '', title = v.title.replace(/\s*#shorts\b/ig, '').trim(), short = /#shorts\b/i.test(v.title);
  // same tag as the description link, yt-… → ytc-… (24 characters at most); no tag in the description → the video id
  const src = `ytc-${desc.match(/[?&]src=yt-([\w-]+)/)?.[1] || v.id}`.slice(0, 24).replace(/-+$/, '');
  if (channel === 'wren') {
    const site = title.match(/^(OC|Selective) (Maths|Reading|Thinking(?: Skills)?) · Practice test (\d+) · Q(\d+)/);
    const free = `https://wrenprep.com/free?src=${src}`;
    if (site) return `📝 Worked solution: ${site[1]} ${{ Maths: 'Mathematical Reasoning', Reading: 'Reading' }[site[2]] || 'Thinking Skills'} · Practice test ${site[3]} · Question ${site[4]}

🆓 Want more questions like this? Take a free OC or Selective practice test on Wren: no account, no card, and a free report to your email. Every question has a written reason, and some have a video like this one.
👉 ${free}

🔔 Subscribe for more OC & Selective worked questions:
${SUB.wren}`;
    if (short) return `${/full solution/i.test(desc) ? '✏️ The full solution is in the description.\n\n' : ''}🆓 Free OC or Selective practice test (no account, no card, free report by email):
👉 ${free}

🔔 Subscribe for more quick questions:
${SUB.wren}`;
    return `🧠 In this video: ${title}

🆓 Try a free OC or Selective practice test on Wren: no account, no card, with a free report to your email.
👉 ${free}

📚 Free Selective vocabulary PDFs to print:
https://wrenprep.com/guides/selective-vocabulary-pdf/?src=${src}

🔔 Subscribe for more OC & Selective worked questions:
${SUB.wren}`;
  }
  const exam = title.match(/\b(IELTS|TOEFL|TOEIC)\b/)?.[1] || (desc.split('\n')[0].match(/\b(IELTS|TOEFL|TOEIC)\b/)?.[1]);
  const free = `https://mockdayprep.com/free?src=${src}`, name = exam ? `${exam} mock test` : 'IELTS, TOEFL or TOEIC mock test';
  if (short) return `🆓 Free ${name}, with an optional AI report:
👉 ${free}

🔔 Subscribe for more practice questions:
${SUB.testhub}`;
  return `🎯 In this video: ${title}

🆓 Try a free 15-minute sample, or take a full ${name} free (the full AI report is optional):
👉 ${free}

🔔 Subscribe for more IELTS · TOEFL · TOEIC practice:
${SUB.testhub}`;
}

function test() {
  const assert = require('assert');
  const a = comment('wren', { id: 'x', title: 'OC Maths · Practice test 1 · Q1: is the leftover small enough?', description: 'a https://wrenprep.com/free?src=yt-wren-sl-oc-maths-1-q1 b' });
  assert(a.includes('OC Mathematical Reasoning · Practice test 1 · Question 1') && a.includes('src=ytc-wren-sl-oc-maths-1-q\n'));
  const b = comment('wren', { id: 'x', title: 'Counted-Twice Trap: Soccer? #shorts', description: '✏️ Full solution\n…' });
  assert(b.startsWith('✏️') && b.includes('src=ytc-x\n'));
  assert(!comment('wren', { id: 'x', title: 'Q #shorts', description: '' }).includes('full solution'));
  assert(comment('wren', { id: 'x', title: 'Selective Thinking Skills · Practice test 2 · Q14: rules', description: '' }).includes('Selective Thinking Skills · Practice test 2'));
  assert(comment('testhub', { id: 'x', title: 'TOEIC Part 5: Read the Slot', description: '' }).includes('full TOEIC mock test free'));
  for (const t of ['A long title '.repeat(7).trim()]) assert(comment('wren', { id: 'abcdefghijk', title: t, description: '' }).length <= 600);
  console.log('texts ok\n\n' + a + '\n\n---\n' + b);
}

async function run() {
  const { google } = require('googleapis'); const { authorize } = require('./auth');
  const cfg = JSON.parse(fs.readFileSync(opt('config', path.join(__dirname, 'config.ci.json')), 'utf8'));
  const days = Number(opt('days', 3)), limit = Number(opt('limit', 60)), dry = argv.includes('--dry');
  const since = days > 0 ? Date.now() - days * 86400e3 : 0; let left = limit, failed = 0;
  for (const channel of ['wren', 'testhub']) {
    const mine = cfg.channelIds[channel]; const n = { posted: 0, had: 0, skipped: 0 };
    try {
      const yt = google.youtube({ version: 'v3', auth: await authorize(channel) });
      const me = (await yt.channels.list({ part: ['contentDetails'], mine: true })).data.items?.[0];
      if (!me || me.id !== mine) throw new Error(`token belongs to ${me?.id}, not ${mine}`);
      const ids = []; let pageToken;
      do {
        const r = (await yt.playlistItems.list({ part: ['contentDetails', 'snippet'], playlistId: me.contentDetails.relatedPlaylists.uploads, maxResults: 50, pageToken })).data;
        const fresh = r.items.filter((i) => Date.parse(i.snippet.publishedAt) >= since); ids.push(...fresh.map((i) => i.contentDetails.videoId));
        pageToken = fresh.length ? r.nextPageToken : null;
      } while (pageToken);
      console.log(`${channel}: ${ids.length} video(s) to check`);
      for (let i = 0; i < ids.length && left > 0; i += 50) {
        for (const v of (await yt.videos.list({ part: ['snippet', 'status'], id: ids.slice(i, i + 50) })).data.items || []) {
          if (left <= 0) break;
          if (v.status.privacyStatus === 'private' || v.status.madeForKids) { n.skipped++; continue; }
          let have;
          try { have = (await yt.commentThreads.list({ part: ['snippet'], videoId: v.id, maxResults: 100, textFormat: 'plainText' })).data.items || []; }
          catch (e) { if (/disabled comments|has disabled/i.test(e.message)) { n.skipped++; continue; } throw e; }
          if (have.some((t) => { const s = t.snippet.topLevelComment.snippet; return s.authorChannelId?.value === mine && /src=ytc-/.test(s.textOriginal || s.textDisplay || ''); })) { n.had++; continue; }
          const text = comment(channel, { id: v.id, title: v.snippet.title, description: v.snippet.description });
          if (dry) { console.log(`--- would comment on ${v.id} [${v.status.privacyStatus}] ${v.snippet.title}\n${text}`); n.posted++; left--; continue; }
          try {
            await yt.commentThreads.insert({ part: ['snippet'], requestBody: { snippet: { channelId: mine, videoId: v.id, topLevelComment: { snippet: { textOriginal: text } } } } });
            n.posted++; left--; console.log(`  commented ${v.id} ${v.snippet.title}`); await new Promise((r) => setTimeout(r, 1500));
          } catch (e) {
            failed++; console.log(`  NOT commented ${v.id}: ${String(e.message).split('\n')[0]}`);
            if (/quota|rate|insufficient|permission/i.test(e.message)) throw e;   // the next run picks up the rest
          }
        }
      }
    } catch (e) { failed++; console.log(`✖ first comments, ${channel}: ${String(e.message || e).split('\n')[0]}`); }
    console.log(`${channel}: ${dry ? 'would post' : 'posted'} ${n.posted}, already there ${n.had}, skipped (private/kids/off) ${n.skipped}`);
  }
  if (left <= 0) console.log(`limit ${limit} reached: run again for the rest`);
  if (failed) process.exitCode = 1;
}
if (argv.includes('--test')) test(); else run().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
