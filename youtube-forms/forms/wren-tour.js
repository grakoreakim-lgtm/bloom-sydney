// WREN-TOUR — Wren (wrenprep.com): the "Get started" page, from the first child to the free first test.
// English channel "Wren Practice Room — OC & Selective" (owner decision 2026-12-04, OWNER-RULES §11):
// Australian parents whose child sits the NSW Opportunity Class (Year 4) or Selective High School (Year 6) test.
// ENGLISH ONLY: every text object has just an `en` key. Format A (live walkthrough of our own site), TTS only, no comic art.
//
// v2 (2026-12-05): re-scripted for the redesigned start page. A new family now answers ONE screen — child's first name
// and school year — and "Start the free test" saves the child with the recommended week and opens the free Reading paper.
// The old 7 screens (test day, results, goal, minutes, email language, plan) are now the optional "Finish set-up",
// offered after the first test (/start/?finish=1, needs a family on the device), so they are not walked through here.
// `?quick=1` is still read by the page but changes nothing any more (one screen is the default), so it is not used.
//
// Recorded LIVE on https://wrenprep.com/start/ (config liveForms). Our own product, so `url.mock` and `selectors.mock` are
// the same page. Sample family: parent "Alex Sample" (alex.sample@example.com, never typed — the page has no email field
// for a new family), child "Sam" — obviously fictional. The last step ("Start the free test") is a `stop`: never pressed,
// so nothing is saved and no counter fires beyond the page open. "+ Add another child" is pointed at, not pressed (a
// second card shows the two-child pass price — no selling on camera, §11).
//
// Facts from the live page (opened in Playwright 2026-12-05): label "Get started · about 30 seconds"; heading "Who is
// sitting the test?"; sub "Your child's first name and school year. That is all for now."; label "In 2027 this child will
// be in"; chips "Year 4 · OC / Year 6 · Selective / Younger, starting early" (younger adds "OC first / Selective first");
// after Year 6 the card reads "Selective High School Placement Test · Thursday 13 May 2027. Each test is held over two days
// and your child is told which is theirs; change the date later in Parents."; note under the button: "Practice days,
// reminders and email language can wait. After the first test, a "Finish set-up" card asks about them — or skip it and
// keep the recommended week." Recommended week (wren.js DEFAULTS): Saturday practice test, up to 20 minutes Mon–Fri,
// reminder after school. Finish set-up's email-language screen: English, 简体中文, 繁體中文, 한국어, हिन्दी, Tiếng Việt,
// 日本語 — "Your child's screens stay in English, like the real test. Only the emails to you use this language."
// /free/: "no account · no card". The free paper's clock starts when the child presses Start.
// Rules: Wren is independent and not affiliated with the NSW Department of Education; Wren's questions are Wren's own, not
// official papers — said in the intro and the outro (metadata adds the channel disclaimer line). No selling in narration.

const SITE = 'https://wrenprep.com/start/';

// Sample family — obviously fictional. Never use real names or a real email on camera.
const S = { parent: 'Alex Sample', child: 'Sam', email: 'alex.sample@example.com' };

const route = { from: 'START', fromCity: 'GET STARTED PAGE', to: 'TEST', toCity: 'FREE FIRST TEST' };

const SELECTORS = {
  heading: '#h', stepLabel: '#stepLabel',
  kidCard: '[data-kid="0"]', childName: '[data-kid="0"] [data-name]',
  yearY6: '[data-kid="0"] [data-yk="y6"]', yearChips: '[data-kid="0"] .chips', examLine: '[data-kid="0"] [data-line]',
  addKid: '#addKid', laterNote: '#quickNote', start: '#n1',
};

const BRAND = '▶ Wren Practice Room — OC & Selective';

module.exports = {
  id: 'wren-tour',
  pack: 'exam',
  channel: 'wren',
  country: { en: 'Australia' }, flag: '🇦🇺',
  fee: 'Free first test', when: 'Any time before the test', captcha: false,
  title: { en: 'Wren Start Page: OC & Selective Practice Set Up in 30 Seconds' },
  shortTitle: { en: 'Wren start page' },   // Shorts headline / title
  videoTitle: { en: 'OC & Selective Practice Setup {year} | Wren Start Page: One Screen, 30 Seconds | Wren Practice Room' },
  liveLocale: 'en-AU',

  url: { mock: SITE, live: SITE },
  selectors: { mock: SELECTORS, live: { ...SELECTORS } },

  strings: {
    en: { easyPill: '👀 Just copy the screen', mistakeTitle: '⚠ Common mistake', pause: '⏸ Do this, then press play', pauseSub: '' },
  },

  steps: [
    // ---------- INTRO (ticket) ----------
    { type: 'card', hold: 4500, card: {
      en: { id: 'intro', speech: `Your child is sitting the OC or Selective test in 2027, and you want to start practice without a long sign-up? This is Wren's start page. It is one screen, and it takes about thirty seconds. Wren is an independent practice site, not affiliated with the NSW Department of Education, and its questions are Wren's own, not official papers. I will use a sample family, ${S.parent} and child ${S.child}, and point out the one place parents often slip.`,
            route, title: 'Wren start page:\n**one screen, 30 seconds**', subtitle: 'Independent practice site · not affiliated with the NSW Department of Education',
            meta: [{ k: 'TIME', v: '30 sec' }, { k: 'SCREENS', v: '1' }, { k: 'FOR', v: 'Year 4 OC · Year 6 Selective' }, { k: 'TEST YEAR', v: '2027' }], stamp: 'WREN\nPRACTICE\nROOM', flag: '🇦🇺',
            rightTitle: 'Get started · 1 screen', rightText: 'Need: child\'s first name · school year\nEverything else can wait', brand: BRAND },
    }},

    // ---------- THE ONE SCREEN ----------
    { type: 'manual', field: 'heading', hl: 'stepLabel', tipHold: 2800, text: {
      en: { label: 'Get started · about 30 seconds', speech: { tip: 'Who is sitting the test? The page asks for two things only: your child\'s first name and their school year. That is all for now.' },
            tip: '**One screen**: first name + school year. That is all for now' },
    }},
    { type: 'type', field: 'childName', value: S.child, hl: 'kidCard', text: {
      en: { label: 'Child\'s first name', speech: { tip: `Type your child's first name. I am typing ${S.child}, our sample child.` },
            tip: 'Your child\'s **first name**' },
    }},
    { type: 'click', field: 'yearY6', hl: 'yearChips', text: {
      en: { label: 'In 2027 this child will be in', speech: { tip: `Now the school year. Year 4 for the Opportunity Class test, Year 6 for the Selective test, or Younger, starting early, which then asks whether OC or Selective comes first. ${S.child} is sitting Selective, so Year 6.`, mistake: 'Read the label carefully: in 2027 this child will be in. It asks about 2027, not this year\'s class. A child in Year 5 in 2026, sitting Selective in 2027, picks Year 6.' },
            tip: '**Year 4 · OC** · **Year 6 · Selective** · or Younger, starting early', mistake: 'The year **in 2027**, not this year\'s class.', bad: 'this year\'s class', good: 'the year in 2027' },
    }},
    { type: 'manual', field: 'examLine', hl: 'kidCard', tipHold: 3000, text: {
      en: { label: 'The test and its date', speech: { tip: 'Under the chips, the test and its date appear. For Selective, Thursday the thirteenth of May, 2027. Each test is held over two days and your child is told which day is theirs. You can change the date later in Parents.' },
            tip: 'The **test and its date** appear here. Change the date later in **Parents**' },
    }},
    { type: 'manual', field: 'addKid', tipHold: 2600, text: {
      en: { label: 'More than one child', speech: { tip: 'More than one child sitting a test? Add another child gives each one their own card. We only need one.' },
            tip: '**+ Add another child**: one card per child' },
    }},
    { type: 'manual', field: 'laterNote', tipHold: 3400, text: {
      en: { label: 'Days, reminders, email language: later', speech: { tip: 'What about practice days, reminders and email language? They can wait. After the first test, a Finish set-up card asks about them. Or skip it and keep the recommended week: a Saturday practice test, and up to twenty minutes on school days. In Finish set-up, your emails can come in English, Chinese, simplified or traditional, Korean, Hindi, Vietnamese or Japanese. Only the emails to you change. Your child\'s screens stay in English, like the real test.' },
            tip: 'Later, in **Finish set-up**: days · reminders · email language (7 languages). **Child\'s screens stay in English**' },
    }},
    { type: 'stop', field: 'start', tipHold: 3200, text: {
      en: { label: 'Start the free test', speech: { tip: `Last, Start the free test. It saves ${S.child} on this device and opens the free Reading practice test, and the clock only starts when your child presses Start. I will not press it here, because ${S.child} is a sample child.` },
            tip: '**Start the free test** → the free Reading paper. Not pressed in this video (sample family)' },
    }},

    // ---------- OUTRO (ticket) ----------
    { type: 'card', hold: 5000, card: {
      en: { id: 'outro', speech: 'That is the whole start page. To recap. Type the first name. Pick the year your child will be in in 2027, not this year\'s class, and check the test date that appears. Days, reminders and the language of your emails can wait for Finish set-up, and your child\'s screens stay in English. Remember, Wren is independent, not affiliated with the NSW Department of Education, and its questions are Wren\'s own, not official papers. Tell us your child\'s year and test in the comments, and subscribe for the next walkthrough.',
            route, title: 'Done. **Remember these three**', subtitle: 'The year in 2027 · check the test date · the rest can wait for Finish set-up',
            meta: [{ k: 'TIME', v: '30 sec' }, { k: 'SCREENS', v: '1' }, { k: 'CHANGE', v: 'Any time in Parents' }], stamp: 'ALL\nSET', flag: '🇦🇺',
            rightTitle: 'Please note', rightText: 'Independent practice site · not affiliated with the NSW Department of Education\nWren\'s own questions, not official papers', next: ['📅 OC & Selective 2027 key dates', '🔔 Subscribe for the next walkthrough'], brand: BRAND },
    }},
  ],
};
