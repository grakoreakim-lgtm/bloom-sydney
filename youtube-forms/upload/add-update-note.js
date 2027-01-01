#!/usr/bin/env node
// One-off, owner-approved 2027-01-02: put a link to the new MyNIISe app video on top of the two older MDAC videos'
// descriptions and leave one channel comment with the same link. Safe to re-run: a video that already has the link is skipped,
// and nothing is changed while the new video is not public yet.
//   node upload/add-update-note.js [--dry]
const { google } = require('googleapis'); const { authorize } = require('./auth');
const NEW = 'sPLdO-0b1V0', URL = `https://youtu.be/${NEW}`;
const JOBS = [
  { channel: 'ko', id: 'YHFipTesQuw',
    line: `🆕 2027년 1월 1일부터 건강 신고가 추가됐습니다. 앱(MyNIISe)으로 하는 법은 새 영상에서: ${URL}`,
    comment: `📌 2027년 1월 1일부터 말레이시아 입국 신고에 건강 신고가 추가됐습니다. 앱(MyNIISe)으로 하는 방법은 새 영상에서 확인하세요 → ${URL}` },
  { channel: 'en', id: 'IF_NHM_lRrA',
    line: `🆕 Update: from 1 January 2027 the MDAC includes a health declaration, and the MyNIISe app is the recommended way to submit. Our app walkthrough (in Korean): ${URL}`,
    comment: `📌 Update: from 1 January 2027 the MDAC includes a health declaration, and the MyNIISe app is the recommended way to submit. Our app walkthrough (in Korean) → ${URL}` },
];
(async () => {
  const dry = process.argv.includes('--dry');
  const ko = google.youtube({ version: 'v3', auth: await authorize('ko') });
  const nv = (await ko.videos.list({ part: ['status'], id: [NEW] })).data.items?.[0];
  if (!nv || nv.status.privacyStatus !== 'public') { console.log(`new video is ${nv ? nv.status.privacyStatus : 'missing'} — nothing changed`); process.exitCode = 2; return; }
  let failed = 0;
  for (const j of JOBS) {
    try {
      const yt = google.youtube({ version: 'v3', auth: await authorize(j.channel) });
      const v = (await yt.videos.list({ part: ['snippet'], id: [j.id] })).data.items?.[0];
      if (!v) throw new Error('not found with this channel token');
      const s = v.snippet;
      if (s.description.includes(NEW)) { console.log(`⏭ ${j.id} already has the link`); continue; }
      const description = `${j.line}\n${s.description}`;
      if (description.length > 4900) throw new Error('description would be too long');
      console.log(`${dry ? 'would add' : 'adding'} to ${j.id} (${s.title})`);
      if (dry) continue;
      await yt.videos.update({ part: ['snippet'], requestBody: { id: j.id, snippet: { title: s.title, description, tags: s.tags, categoryId: s.categoryId, defaultLanguage: s.defaultLanguage, defaultAudioLanguage: s.defaultAudioLanguage } } });
      console.log(`✔ description ${j.id}`);
      try {
        await yt.commentThreads.insert({ part: ['snippet'], requestBody: { snippet: { channelId: s.channelId, videoId: j.id, topLevelComment: { snippet: { textOriginal: j.comment } } } } });
        console.log(`✔ comment ${j.id}`);
      } catch (e) { console.log(`  comment failed for ${j.id}: ${String(e.message || e).split('\n')[0]}`); }
    } catch (e) { failed++; console.log(`✖ ${j.id} ${String(e.message || e).split('\n')[0]}`); }
  }
  if (failed) process.exitCode = 1;
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
