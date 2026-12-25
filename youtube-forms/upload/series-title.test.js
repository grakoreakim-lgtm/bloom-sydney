// run: node --test youtube-forms/upload/series-title.test.js
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const ST = require('./series-title');
const SERIES = require(path.join(__dirname, '..', 'plan', 'series.json'));

const cat = (ch, key) => SERIES.channels[ch].categories.find((c) => c.key === key);
const spec = (ch, key, lang) => cat(ch, key).titles[lang];

test('search-led tutorial: series tag at the END, keyword stays first', () => {
  const r = ST.seriesTitle('말레이시아 입국신고서 MDAC 작성법 2027 | 5분 따라하기', spec('ko', 'arrival', 'ko'), { n: 1 });
  assert.strictEqual(r.title, '말레이시아 입국신고서 MDAC 작성법 2027 | 5분 따라하기 · 입국신고서 1');
  assert.ok(r.changed);
});

test('idempotent: a numbered title is left alone and its number is read back', () => {
  const s = spec('ko', 'arrival', 'ko');
  const once = ST.seriesTitle('말레이시아 입국신고서 MDAC 작성법 2027 | 5분 따라하기', s, { n: 4 }).title;
  const twice = ST.seriesTitle(once, s, { n: 9 });
  assert.strictEqual(twice.title, once);
  assert.strictEqual(twice.changed, false);
  assert.strictEqual(twice.numbered, 4);
});

test('Short keeps #shorts at the very end', () => {
  const r = ST.seriesTitle('MDAC 실수 TOP 3 #shorts', spec('ko', 'arrival', 'ko'), { n: 2, short: true });
  assert.strictEqual(r.title, 'MDAC 실수 TOP 3 · 입국신고서 2 #shorts');
  assert.strictEqual(ST.seriesTitle(r.title, spec('ko', 'arrival', 'ko'), { n: 7, short: true }).changed, false);
});

test('100-character cap: long search-led title is shortened at a break, tag and keyword kept', () => {
  const long = '말레이시아 입국신고서 MDAC 작성법 2027 | 5분 따라하기 | 처음 가는 사람도 그대로 따라 하면 끝나는 완벽 가이드 (여권·항공편·숙소 입력까지 전부 다 보여드림)';
  const r = ST.seriesTitle(long, spec('ko', 'arrival', 'ko'), { n: 12 });
  assert.ok(ST.len(r.title) <= 100, `${ST.len(r.title)}: ${r.title}`);
  assert.ok(r.title.startsWith('말레이시아 입국신고서 MDAC'));
  assert.ok(r.title.endsWith(' · 입국신고서 12'));
  assert.ok(!/[(（]/.test(r.title.replace(/[(（][^)）]*[)）]/g, '')), 'no unbalanced bracket');
});

test('mdko vocab main: series + unit at the FRONT, topic kept, lead words and level dropped', () => {
  const old = '상황 보고 뉘앙스로 외우는 아이엘츠 빈출 어휘 16개 | 교육 개혁 (curriculum, assessment, literacy…) B2~C1';
  const r = ST.seriesTitle(old, spec('mdko', 'IE', 'ko'), { n: 3 });
  assert.strictEqual(r.title, '아이엘츠(IELTS) 빈출어휘 Unit 3 | 교육 개혁 | 상황 보고 뉘앙스로 외우기');
  assert.strictEqual(ST.seriesTitle(r.title, spec('mdko', 'IE', 'ko'), { n: 3 }).changed, false);
});

test('mdko vocab Short: old series suffix replaced by series + unit', () => {
  const r = ST.seriesTitle('peer pressure, 무슨 뜻일까요? | 아이엘츠 빈출 어휘 #shorts', spec('mdko', 'IE', 'ko'), { n: 2, short: true });
  assert.strictEqual(r.title, 'peer pressure, 무슨 뜻일까요? | 아이엘츠 주제별 영단어 2과 #shorts');
});

test('Japanese (mdja) main and Short', () => {
  const m = ST.seriesTitle('場面を見てニュアンスで覚えるIELTS頻出単語16個｜教育改革（curriculum, assessment…）B2~C1', spec('mdja', 'IE', 'ja'), { n: 3 });
  assert.strictEqual(m.title, 'IELTS頻出単語 第3課・教育改革｜場面で覚える英単語16個');
  const s = ST.seriesTitle('peer pressure ってどんな意味？ | IELTS頻出単語 #shorts', spec('mdja', 'IE', 'ja'), { n: 2, short: true });
  assert.strictEqual(s.title, 'peer pressure ってどんな意味？ | IELTS頻出単語 第2課 #shorts');
  assert.strictEqual(ST.seriesTitle(s.title, spec('mdja', 'IE', 'ja'), { n: 2, short: true }).changed, false);
});

test('Traditional Chinese (mdzh) main and Short', () => {
  const m = ST.seriesTitle('看情境學語感：雅思高頻單字16個｜教育改革（curriculum, assessment…）B2~C1', spec('mdzh', 'IE', 'zh'), { n: 3 });
  assert.strictEqual(m.title, '雅思高頻單字 第3課・教育改革｜看情境記英文單字16個');
  const s = ST.seriesTitle('peer pressure 是什麼意思？ | 雅思高頻單字 #shorts', spec('mdzh', 'IE', 'zh'), { n: 2, short: true });
  assert.strictEqual(s.title, 'peer pressure 是什麼意思？ | 雅思高頻單字 第2課 #shorts');
});

test('Mockday vocab (en) and Wren label + number', () => {
  const m = ST.seriesTitle('See the Situation, Learn 16 Must-Know IELTS Words | Education Reform (curriculum, assessment…) B2~C1', spec('testhub', 'IE', 'en'), { n: 3 });
  assert.strictEqual(m.title, 'IELTS Vocabulary by Topic 3: Education Reform | 16 Must-Know Words');
  const w = ST.seriesTitle('OC Maths Trap: The Clock Is 15 Minutes Fast. Is It 25?', spec('wren', 'maths', 'en'), { n: 5 });
  assert.strictEqual(w.title, 'OC Maths Trap #5: The Clock Is 15 Minutes Fast. Is It 25?');
  assert.strictEqual(ST.seriesTitle(w.title, spec('wren', 'maths', 'en'), { n: 8 }).numbered, 5);
});

test('front series with a very long topic: shortened topic, still ≤ 100 and still numbered', () => {
  const old = `상황 보고 뉘앙스로 외우는 아이엘츠 빈출 어휘 16개 | ${'아주 긴 주제 이름 '.repeat(12)}(a, b…) B2`;
  const r = ST.seriesTitle(old, spec('mdko', 'IE', 'ko'), { n: 10 });
  assert.ok(ST.len(r.title) <= 100);
  assert.ok(r.title.startsWith('아이엘츠(IELTS) 빈출어휘 Unit 10 | '));
  assert.ok(r.title.endsWith('| 상황 보고 뉘앙스로 외우기'));
  assert.strictEqual(ST.seriesTitle(r.title, spec('mdko', 'IE', 'ko'), { n: 10 }).changed, false);
});

test('every template of every channel renders ≤ 100 chars for a 100-char old title', () => {
  for (const [ch, C] of Object.entries(SERIES.channels)) for (const c of C.categories) for (const [lang, s] of Object.entries(c.titles)) for (const short of [false, true]) {
    const r = ST.seriesTitle('가'.repeat(60) + ' | ' + 'b'.repeat(37) + (short ? ' #shorts' : ''), s, { n: 123, short });
    assert.ok(ST.len(r.title) <= 100, `${ch}/${c.key}/${lang}/${short}: ${ST.len(r.title)}`);
    assert.strictEqual(ST.seriesTitle(r.title, s, { n: 1, short }).changed, false, `${ch}/${c.key}/${lang}/${short} not idempotent: ${r.title}`);
    if (short) assert.ok(/#shorts$/.test(r.title), `${ch}/${c.key}/${lang}: #shorts lost`);
  }
});

test('keep: vocab volume titles are already numbered and stay as they are', () => {
  const r = ST.seriesTitle('초등 필수 영단어 16개, 몇 개 알아요? | 만화 영단어 1권 3과 #shorts', spec('mdko', 'JR', 'ko'), { n: 3, short: true });
  assert.strictEqual(r.changed, false);
  assert.strictEqual(r.numbered, 3);
});

test('description: series line goes second (Shorts keep their first line), never added twice, old 📚 line replaced', () => {
  const line = '📚 이 시리즈 전체 보기: https://www.youtube.com/playlist?list=PL1';
  const d1 = ST.withSeriesLine('▶ 본편: https://youtu.be/x\n\n설명', line, 'PL1');
  assert.strictEqual(d1, `▶ 본편: https://youtu.be/x\n${line}\n\n설명`);
  assert.strictEqual(ST.withSeriesLine(d1, line, 'PL1'), d1);
  const d2 = ST.withSeriesLine('📚 시리즈 전체 보기: https://www.youtube.com/playlist?list=OLD\n⬅ 이전 편: https://youtu.be/y\n\n본문', line, 'PL1');
  assert.strictEqual(d2, `${line}\n⬅ 이전 편: https://youtu.be/y\n\n본문`);
  assert.strictEqual(ST.withSeriesLine('', line, 'PL1'), line);
});

test('shortening keeps as much as fits: a weak break late beats a strong break early', () => {
  const r = ST.seriesTitle('How to Install a Travel eSIM 2027 | Buy, Set Up, Avoid Roaming Charges (Step-by-Step)', spec('en', 'apps', 'en'), { n: 1 });
  assert.strictEqual(r.title, 'How to Install a Travel eSIM 2027 | Buy, Set Up, Avoid Roaming Charges · Travel Apps 1');
});

test('a romanized phrase is dropped whole, never cut in half', () => {
  const r = ST.seriesTitle('"Do you have an English menu?" in Japanese? | Eigo no menyuu wa arimasu ka? #Shorts', spec('en', 'japanese', 'en'), { n: 1, short: true });
  assert.strictEqual(r.title, '"Do you have an English menu?" in Japanese? · Travel Japanese 1 #shorts');
  const z = ST.seriesTitle('SG Arrival Card Tutorial 2027 | Follow Along to Fill It Out in 5 Minutes (Official & Free)', spec('en', 'zh-arrival', 'en'), { n: 2 });
  assert.strictEqual(z.title, 'SG Arrival Card Tutorial 2027 | Follow Along to Fill It Out in 5 Minutes · Chinese Guide 2');
});
