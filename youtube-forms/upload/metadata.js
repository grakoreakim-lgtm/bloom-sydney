// Metadata: title / description / tags / chapters / publish time for one calendar row.
// SEO: titles, the first description lines, tags and hashtags are composed from seo/keywords.json
// (+ real search terms learned by the biweekly seo-review) — see upload/seo.js.
const { loadSeo, entryFor, fillTitle, fitTags } = require('./seo');
const L = {
  ko: { official: '📌 공식 사이트(무료)', disclosure: '※ 아래 링크로 구매하시면 채널에 수수료가 지급될 수 있습니다. 가격은 동일합니다.', chapters: '⏱ 구간', esim: '📱 eSIM', hotel: '🏨 호텔', pickup: '🚆 공항 픽업·교통', tour: '🎟 투어·입장권',
        cta: '🎓 연습 시험 시작(무료)', ctaNote: '※ 이 채널은 Mockday를 만드는 사람들이 운영합니다.',
        lead: (p, c, f, live) => `${p} — ${c} 가기 전 꼭 해야 하는 ${f}, ${live ? '실제 사이트 화면 그대로' : '화면 그대로'} 따라 하면 끝납니다.`, faq: '🔎 이 영상에서 답하는 질문', search: '함께 찾는 검색어',
        outro: '💬 내 상황(경유, 아이 동반, 여권 종류 등)을 댓글로 남겨 주시면 맞는 방법을 답해 드려요. 구독하면 서식이 바뀔 때 최신판을 보내드립니다.', sample: '영상 속 개인정보는 모두 가상의 샘플입니다. 제출은 반드시 공식 사이트에서만 하세요.', ai: '🎙 내레이션은 AI 음성(Google TTS)이며, 화면과 내용은 직접 확인해 만들었습니다.' },
  en: { official: '📌 Official site (free)', disclosure: '※ Links below may earn this channel a commission at no extra cost to you.', chapters: '⏱ Chapters', esim: '📱 eSIM', insurance: '🛡 Travel insurance', hotel: '🏨 Hotels', pickup: '🚆 Airport transfer', tour: '🎟 Tours & tickets',
        cta: '🎓 Try a free practice test', ctaNote: '※ This channel is run by the people who make Wren.',
        lead: (p, c, f, live) => `${p} — fill in the ${f} for ${c} step by step, copying ${live ? 'the real site' : 'the screen'}.`, faq: '🔎 Questions answered in this video', search: 'Related searches',
        outro: '💬 Tell us your situation in the comments (transit, kids, passport type…) and we will reply with what fits. Subscribe — we re-upload whenever the form changes.', sample: 'All personal data on screen is fictional sample data. Only ever submit on the official site.', ai: '🎙 Narration uses an AI voice (Google TTS); the steps and content were checked by us.' },
};
const T = (lang) => L[lang] || L.en;
// one-tap subscribe link for the channel this video goes to (null when the channel id is not known yet)
const subLine = (cfg, ch, lang) => { const id = cfg?.channelIds?.[ch]; return id ? `${lang === 'ko' ? '🔔 구독하기' : '🔔 Subscribe'}: https://www.youtube.com/channel/${id}?sub_confirmation=1` : null; };
const FACT_EN = { '무료': 'Free', '도착 3일 전': 'Within 3 days before arrival', '도착 72시간 전': 'Within 72 hours before arrival', '출발 전 미리 (공식 사이트 무료)': 'Before you fly (free on the official site)', '2년 (여권 만료 시 종료)': '2 years (ends if your passport expires)' };

const mmss = (ms) => { const s = Math.round(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

/**
 * @param row       calendar row (from upload-calendar CSV) — 국가, 서식/주제, 언어, 제목(초안), 공식 URL(설명란 1줄), 비용, 제출 시점·유효
 * @param form      form definition (for the official url fallback)
 * @param timeline  recorder timeline { chapters:[{t,label}] }
 * @param aff       affiliate links for this country/language { esim, hotel, pickup, tour } — or, for an own-product
 *                  channel (wren, testhub), { cta } = the channel's own site (no commission → no affiliate disclosure)
 *
 * Channel-keyed overrides (cfg.channelText[<channel>]): outro, hashtags, tags, disclaimer, sample, ctaNote, categoryId.
 * An empty cta ("") adds no CTA line and no ctaNote (e.g. testhub until mockdayprep.com is live).
 * publishWindow / timezone are looked up by channel first, then by language, then default.
 */
function buildMetadata(row, form, timeline, aff, cfg) {
  const lang = row['언어'].toLowerCase();
  const ch = form?.channel || lang;                     // same key subLine() uses (token suffix)
  const CT = cfg.channelText?.[ch] || {};
  const t = { ...T(lang), ...(CT.outro ? { outro: CT.outro } : {}), ...(CT.sample ? { sample: CT.sample } : {}), ...(CT.ctaNote ? { ctaNote: CT.ctaNote } : {}) };   // ctaNote: the channel's own "run by the makers" line (the en default names Wren)
  const official = (row['공식 URL(설명란 1줄)'] && row['공식 URL(설명란 1줄)'].startsWith('http')) ? row['공식 URL(설명란 1줄)'] : (form?.url?.live || '');
  const seo = loadSeo(cfg);
  const kw = form?.id ? entryFor(seo, form.id, lang) : null;
  const year = String(cfg.titleYear || row['날짜'].slice(0, 4));   // cfg.titleYear: the year shown in titles (owner 2026-12-12: 2027)
  const country = row['국가'].replace(/^\S+\s/, '');
  const formName = form?.title?.[lang] || row['서식/주제'];
  const title = (kw ? fillTitle((kw.titles && kw.titles[0]) || '{primary} {year} | {hook}', kw, year) : row['제목(초안)']).slice(0, 100);
  const chapters = [{ t: 0, label: lang === 'ko' ? '시작' : 'Intro' }, ...(timeline?.chapters || [])];
  // travel insurance (2026-12-06): never on the Korean channel — Korean insurance law forbids insurance ads by unregistered people (FSC sanctioned a YouTuber 2026-12-01); other languages only once cfg.affiliate.insurance[lang] holds a link the owner signed up for
  const ins = lang !== 'ko' && aff.esim && t.insurance ? cfg.affiliate?.insurance?.[lang] : null;
  const affLines = [aff.esim && `${t.esim}: ${aff.esim}`, ins && `${t.insurance}: ${ins}`, aff.pickup && `${t.pickup}: ${aff.pickup}`, aff.hotel && `${t.hotel}: ${aff.hotel}`, aff.tour && `${t.tour}: ${aff.tour}`].filter(Boolean);
  // own product (cta): its link right after the official-site line, with the "run by the makers" note; no commission line
  const ctaLines = aff.cta ? [`${t.cta}: ${aff.cta}`, t.ctaNote] : [];
  const sameHost = (a, b) => { try { return new URL(a).host === new URL(b).host; } catch { return false; } };
  // English descriptions never get untranslated Korean (calendar columns are Korean)
  const tr = (v) => (lang === 'ko' ? v : (FACT_EN[v] || (/[가-힣]/.test(v) ? null : v)));
  const facts = [row['비용'] && row['비용'] !== '-' && tr(row['비용']) ? `💰 ${tr(row['비용'])}` : null, row['제출 시점·유효'] && row['제출 시점·유효'] !== '-' && tr(row['제출 시점·유효']) ? `🗓 ${tr(row['제출 시점·유효'])}` : null].filter(Boolean).join('   ');
  const lead = kw?.lead || (kw && t.lead ? t.lead(kw.primary, form?.country?.[lang] || country, formName, (cfg.liveForms || []).includes(form?.id)) : null);   // keywords.json may give its own first line
  // channel-wide hashtags; the entry-form ones (#입국신고서 #전자비자 …) only on entry-form videos (cfg.entryForms)
  const common = (CT.hashtags || cfg.hashtags?.[lang] || cfg.hashtags?.en || []).filter((h) => !(cfg.entryFormHashtags?.[lang] || []).includes(h) || !cfg.entryForms || cfg.entryForms.includes(form?.id));
  const hashtags = [...new Set([...(kw?.hashtags || []), ...common])].slice(0, 8);
  const searchTerms = kw ? [...new Set([...(kw.learned || []), ...(kw.secondary || [])])].slice(0, 12) : [];
  // "(무료)" / "(free)" on the official-site line only when the form itself is free: a paid form (UK ETA £20, ESTA $40 …) must not read "free"
  const cost = String(row['비용'] || '').trim();
  const paid = cost !== '' && cost !== '-' && !/^(무료|free)$/i.test(cost);
  const description = [
    lead,                                   // first ~150 chars show in search results: keyword first
    /^https?:/.test(official) && !(aff.cta && sameHost(official, aff.cta)) ? `${paid ? t.official.replace(/\s*\((무료|free)\)/i, '') : t.official}: ${official}` : null,   // the CTA line carries the link when it is the same site
    ...ctaLines,
    affLines.length ? t.disclosure : null,   // commission disclosure only when there are commission links
    ...affLines,
    '',
    facts || null,
    '',
    t.chapters,
    ...chapters.map((c) => `${mmss(c.t)} ${c.label}`),
    '',
    kw?.questions?.length ? t.faq : null,
    ...(kw?.questions || []).map((q) => `• ${q}`),
    kw?.questions?.length ? '' : null,
    t.outro,
    subLine(cfg, form?.channel || lang, lang),
    t.sample,
    (cfg.liveForms || []).includes(form?.id) ? null : (lang === 'ko' ? '영상 속 화면은 연습용이라 실제 사이트와 칸 이름·순서가 조금 다를 수 있습니다.' : 'The screen in this video is a practice page; labels and order on the real site may differ slightly.'),
    CT.disclaimer || null,                  // channel disclaimer (e.g. trademarks / "not affiliated with the Department")
    t.ai || null,
    '',
    searchTerms.length ? `${t.search}: ${searchTerms.join(' · ')}` : null,
    hashtags.map((h) => `#${h.replace(/\s+/g, '')}`).join(' '),   // first 3 appear above the title
  ].filter((x) => x !== null).join('\n').slice(0, 4900);
  const localCountry = form?.country?.[lang] || (lang === 'ko' ? country : null);
  const tags = fitTags([kw?.primary, ...(kw?.learned || []), ...(kw?.secondary || []), lang === 'ko' ? row['서식/주제'] : null, formName, localCountry, ...(CT.tags || cfg.tags?.[lang] || cfg.tags?.en || [])]);
  // publish time in the channel's timezone (channel key first, then language, then default):
  //  - publishWindow {from, to}: a random minute inside the window (stable per date+slot+lang, so re-runs agree)
  //  - otherwise publishHours by slot
  const tz = cfg.timezone?.[ch] || cfg.timezone?.[lang] || cfg.timezone?.default || 'Asia/Seoul';
  const win = cfg.publishWindow?.[ch] || cfg.publishWindow?.[lang] || cfg.publishWindow?.default || null;
  let minuteOfDay;
  if (win) {
    const seed = [...`${row['날짜']}|${row['슬롯']}|${lang}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    minuteOfDay = win.from * 60 + (seed % ((win.to - win.from) * 60));
  } else {
    const hours = cfg.publishHours?.[ch] || cfg.publishHours?.[lang] || cfg.publishHours?.default || [7, 10, 13, 17, 20];
    minuteOfDay = hours[(Number(row['슬롯']) - 1) % hours.length] * 60;
  }
  let publishAt = localToIso(row['날짜'], Math.floor(minuteOfDay / 60), tz, minuteOfDay % 60);
  // YouTube needs publishAt in the future; if the run is late, publish 30 min from now instead
  const earliest = Date.now() + 30 * 60 * 1000;
  if (Date.parse(publishAt) < earliest) publishAt = new Date(earliest).toISOString();
  return { title, description, tags, publishAt, categoryId: CT.categoryId || '27', defaultLanguage: lang, chapters, seo: kw ? { form: form.id, primary: kw.primary, titleVariant: 0 } : null };
}

// "YYYY-MM-DD" + hour[:minute] in IANA tz → RFC3339 UTC
function localToIso(dateStr, hour, tz, minute = 0) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hour, minute, 0));
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const parts = Object.fromEntries(fmt.formatToParts(guess).map((p) => [p.type, p.value]));
  const asLocal = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour) % 24, Number(parts.minute));
  const offset = asLocal - guess.getTime();
  return new Date(guess.getTime() - offset).toISOString();
}

module.exports = { localToIso, subLine, buildMetadata, mmss };
