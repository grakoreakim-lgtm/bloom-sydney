// WREN-TOUR — Wren (vocabmap-au.vercel.app): the 7-screen "Get started" page, from the first child to the first free test.
// First definition for the English channel "Wren Practice Room — OC & Selective" (owner decision 2026-12-04, OWNER-RULES §11):
// Australian parents whose child sits the NSW Opportunity Class (Year 4) or Selective High School (Year 6) test.
// ENGLISH ONLY: every text object has just an `en` key. Format A (live walkthrough of our own site), TTS only, no comic art.
//
// Recorded LIVE on https://vocabmap-au.vercel.app/start/ (config liveForms). The page is our own product, so there is
// no practice copy: `url.mock` and `selectors.mock` point at the same page. Sample family: parent "Alex Sample", child
// "Sam" — obviously fictional. The last step (Done) is a `stop`: nothing is created, nothing is paid, and the free first
// test needs no card anyway (home page: "No card needed").
//
// Facts come from the start page itself (fetched 2026-12-04): 7 screens; year chips "Year 4 · OC / Year 6 · Selective /
// Younger, starting early"; Quick start = Saturday practice test, 20 minutes on school days, emails in English; outside
// mock tests weekly → one section on test day, otherwise two; test day Saturday (recommended) / Sunday / a weekday;
// results "send / later / none"; goal does not predict placement; daily limit 15 or 20 minutes, practice stops at the
// limit and the rest moves to the next day, test papers do not count; reminders 4 pm / 7 pm / 7 am / none; holidays same /
// more (second test day midweek) / pause; email language English or Korean, the child's screens stay in English; parent
// email optional (parent page, weekly report, sign-in link); the first practice test is free.
// Rules: Wren is independent and not affiliated with the NSW Department of Education; the questions shown by Wren are
// Wren's own, not official papers — said in the intro and the outro (metadata adds the channel disclaimer line).

const SITE = 'https://vocabmap-au.vercel.app/start/';

// Sample family — obviously fictional. Never use real names or a real email on camera.
const S = { child: 'Sam', email: 'alex.sample@example.com' };

const route = { from: 'START', fromCity: 'GET STARTED PAGE', to: 'TEST', toCity: 'FIRST FREE TEST' };

const SELECTORS = {
  heading: '#h', stepLabel: '#stepLabel',
  kidCard: '[data-kid="0"]', childName: '[data-kid="0"] [data-name]', yearY6: '[data-kid="0"] [data-yk="y6"]', yearChips: '[data-kid="0"] .chips',
  addKid: '#addKid', quick: '#quick', n1: '#n1',
  extNone: '[data-ext="none"]', extFreq: '#extFreq', daySat: '[data-day="6"]', dayChoices: '#dayChoices', n2: '#n2',
  resNone: '[data-res="none"]', results: '#results', n3: '#n3',
  goalConf: '[data-goal="confidence"]', goal: '#goal', n4: '#n4',
  cap20: '[data-cap="20"]', cap: '#cap', presetSchool: '[data-preset="school"]', presets: '#presets', week: '#week',
  remindAfterSchool: '[data-remind="after-school"]', remind: '#remind', holSame: '[data-hol="same"]', holidays: '#holidays', n5: '#n5',
  langEn: '[data-lang="en"]', lang: '#lang', n6: '#n6',
  summary: '#summary', howItWorks: '#howItWorks', firstPaper: '#firstPaper', email: '#email', done: '#done',
};

const BRAND = '▶ Wren Practice Room — OC & Selective';

module.exports = {
  id: 'wren-tour',
  pack: 'exam',
  channel: 'wren',
  country: { en: 'Australia' }, flag: '🇦🇺',
  fee: 'Free first test', when: 'Any time before the test', captcha: false,
  title: { en: 'Wren Start Page: Set Up OC & Selective Practice in 3 Minutes' },
  shortTitle: { en: 'Wren start page' },   // Shorts headline / title
  videoTitle: { en: 'OC & Selective Practice Setup {year} | Wren Start Page in 3 Minutes, First Reading Test Free | Wren Practice Room' },
  liveLocale: 'en-AU',

  url: { mock: SITE, live: SITE },
  selectors: { mock: SELECTORS, live: { ...SELECTORS } },

  strings: {
    en: { easyPill: '👀 Just copy the screen', mistakeTitle: '⚠ Common mistake', pause: '⏸ Do this, then press play', pauseSub: '' },
  },

  steps: [
    // ---------- INTRO (ticket) ----------
    { type: 'card', hold: 4500, card: {
      en: { id: 'intro', speech: 'Your child is sitting the OC or Selective test, and you want practice that fits the week without a fight? This is Wren\'s three-minute start page, from the first child to the first free Reading test. Wren is an independent practice site, not affiliated with the NSW Department of Education, and its questions are Wren\'s own, not official papers. I will use a sample family, Alex Sample and child Sam, and stop where parents usually hesitate.',
            route, title: 'Wren start page:\n**practice set up in 3 minutes**', subtitle: 'Independent practice site · not affiliated with the NSW Department of Education · first test free',
            meta: [{ k: 'TIME', v: '3 min' }, { k: 'COST', v: 'First test free' }, { k: 'FOR', v: 'Year 4 OC · Year 6 Selective' }, { k: 'YEAR', v: '2026' }], stamp: 'WREN\nPRACTICE\nROOM', flag: '🇦🇺',
            rightTitle: 'Get started · 7 screens', rightText: 'Need: child\'s first name · test year\nNo card needed for the free test', brand: BRAND },
    }},

    // ---------- 1 · CHILDREN ----------
    { type: 'manual', field: 'heading', hl: 'stepLabel', tipHold: 2800, text: {
      en: { label: 'Screen 1 of 7', speech: { tip: 'Screen one of seven. Who is sitting a test? Each child gets their own practice tests, practice list and parent page. Everything here can be changed later in Parents, so do not overthink it.' },
            tip: '**7 screens**, about 3 minutes. Everything can be changed later in Parents' },
    }},
    { type: 'type', field: 'childName', value: S.child, hl: 'kidCard', text: {
      en: { label: 'First name', speech: { tip: 'Type your child\'s first name. I am typing Sam, our sample child.', mistake: 'Parents sometimes type the surname or a nickname here. Use the first name your child knows, because it appears on their screen and in your weekly report.' },
            tip: 'The **first name** your child uses', mistake: 'First name only — it shows on the **child\'s screen** and in your **weekly report**.', bad: 'surname or nickname', good: 'the first name' },
    }},
    { type: 'click', field: 'yearY6', hl: 'yearChips', text: {
      en: { label: 'Which year in the test year', speech: { tip: 'Now the year. Year 4 for the Opportunity Class test, Year 6 for the Selective test, or younger, starting early. Sam is sitting Selective, so Year 6.', mistake: 'Read the label carefully. It asks which year your child will be in when the test is held, not which year they are in today. A Year 5 child sitting Selective next year picks Year 6.' },
            tip: '**Year 4 · OC** or **Year 6 · Selective** (or younger, starting early)', mistake: 'The year **in the test year**, not this year\'s class.', bad: 'this year\'s class', good: 'the year in the test year' },
    }},
    { type: 'manual', field: 'quick', hl: 'addKid', tipHold: 3000, text: {
      en: { label: 'Quick start (we go the long way)', speech: { tip: 'Two more buttons here. Add another child, if you have more than one sitting. And Quick start, which uses the recommended settings, a Saturday practice test, twenty minutes on school days, emails in English, and jumps straight to the summary. I will go the long way so you see every screen.' },
            tip: '**Quick start** = Saturday test · 20 min school days · English emails → summary. We go the long way' },
    }},
    { type: 'click', field: 'n1', noPause: true, text: {
      en: { label: 'Continue', speech: { tip: 'Continue.' }, tip: '**Continue**' },
    }},

    // ---------- 2 · OUTSIDE TESTS AND THE TEST DAY ----------
    { type: 'click', field: 'extNone', hl: 'extFreq', text: {
      en: { label: 'Outside mock tests', speech: { tip: 'Screen two. How often does your child sit outside mock tests, at a coaching college or school? If it is every week, Wren adds only one short section on its test day, so the week stays light. Most families choose none, and then Wren is the mock test, two sections, a full round every two weeks.' },
            tip: 'Weekly outside tests → **1 section** on Wren\'s test day. None → **2 sections**, a full round every 2 weeks' },
    }},
    { type: 'click', field: 'daySat', hl: 'dayChoices', text: {
      en: { label: 'Wren\'s practice-test day', speech: { tip: 'Pick the practice test day. Saturday morning is recommended, like the real test, and the check-up quiz then lands on Friday.', mistake: 'If Saturday is sport or coaching, do not force it. Choose Sunday, or a weekday after school, and pick the day in the chips that appear.' },
            tip: '**Saturday** recommended (like the real test); check-up quiz on Friday', mistake: 'Saturday sport or coaching? Choose **Sunday** or **a weekday** instead.', bad: 'a clashing Saturday', good: 'Sunday or a weekday after school' },
    }},
    { type: 'click', field: 'n2', noPause: true, text: {
      en: { label: 'Continue', speech: { tip: 'Continue.' }, tip: '**Continue**' },
    }},

    // ---------- 3 · RECENT RESULTS ----------
    { type: 'click', field: 'resNone', hl: 'results', text: {
      en: { label: 'Recent mock-test results', speech: { tip: 'Screen three. Any recent mock-test results? You can send a score sheet by email and a teacher types the scores in by question type. They are shown to you as a reference only. I choose no outside results, so Wren starts from its own first practice test.' },
            tip: 'Outside results are **reference only**; Wren decides what to practise from its own tests' },
    }},
    { type: 'click', field: 'n3', noPause: true, text: {
      en: { label: 'Continue', speech: { tip: 'Continue.' }, tip: '**Continue**' },
    }},

    // ---------- 4 · GOAL ----------
    { type: 'click', field: 'goalConf', hl: 'goal', text: {
      en: { label: 'What are you aiming for', speech: { tip: 'Screen four, the goal. An OC class or a selective school, confidence with the test format, or not sure yet. I pick confidence with the format.', mistake: 'This is not a prediction. Wren does not predict placement results. The goal only sets the tone of your parent page and emails, so choose what is true for your family, not what sounds ambitious.' },
            tip: 'Sets the **tone** of the parent page and emails', mistake: 'Wren **does not predict placement results**. The goal is for you, not a forecast.', bad: 'treat it as a forecast', good: 'what is true for your family' },
    }},
    { type: 'click', field: 'n4', noPause: true, text: {
      en: { label: 'Continue', speech: { tip: 'Continue.' }, tip: '**Continue**' },
    }},

    // ---------- 5 · DAYS AND MINUTES ----------
    { type: 'click', field: 'cap20', hl: 'cap', text: {
      en: { label: 'Daily practice limit', speech: { tip: 'Screen five, days and minutes. The daily limit is fifteen or twenty minutes. Twenty is recommended. Practice stops at the limit, and what does not fit moves to the next day. The practice test papers on test day do not count against it.' },
            tip: '**15 or 20 minutes** a day. Practice stops at the limit; the rest moves to the next day' },
    }},
    { type: 'click', field: 'presetSchool', hl: 'presets', text: {
      en: { label: 'Which days', speech: { tip: 'Then the days. School days, every day, weekends only, or custom, where you type the minutes for each day in the week row below. I take school days.' },
            tip: '**School days** · every day · weekends only · **Custom** (type minutes per day)' },
    }},
    { type: 'click', field: 'remindAfterSchool', hl: 'remind', text: {
      en: { label: 'Remind at', speech: { tip: 'Reminders. After school at four, after dinner at seven, in the morning at seven, or none.' },
            tip: 'After school 4 pm · after dinner 7 pm · morning 7 am · none' },
    }},
    { type: 'click', field: 'holSame', hl: 'holidays', text: {
      en: { label: 'School holidays', speech: { tip: 'School holidays. Same rhythm, more in the holidays, or pause. More in the holidays adds a second practice test day midweek, and the daily limit stays the same.' },
            tip: 'Same rhythm · **More in the holidays** (second test day midweek, same daily limit) · Pause' },
    }},
    { type: 'click', field: 'n5', noPause: true, text: {
      en: { label: 'Continue', speech: { tip: 'Continue.' }, tip: '**Continue**' },
    }},

    // ---------- 6 · EMAIL LANGUAGE ----------
    { type: 'click', field: 'langEn', hl: 'lang', text: {
      en: { label: 'Language for your emails', speech: { tip: 'Screen six. Which language for the weekday note and the Sunday report, English or Korean. Only the emails to you change. Your child\'s screens stay in English, like the real test.' },
            tip: 'English or Korean **for the parent emails only**. The child\'s screens stay in English' },
    }},
    { type: 'click', field: 'n6', noPause: true, text: {
      en: { label: 'Continue', speech: { tip: 'Continue.' }, tip: '**Continue**' },
    }},

    // ---------- 7 · THE PLAN ----------
    { type: 'manual', field: 'summary', tipHold: 3200, text: {
      en: { label: 'Here is the plan', speech: { tip: 'Screen seven, the plan. For Sam: test day Saturdays, two sections, a round every two weeks. Between tests, the practice list, up to twenty minutes on school days. Friday, the check-up quiz. And the first test is free. Below it, how it works: every miss is grouped by question type, and a type counts as learned when it is right on three different days.' },
            tip: '**Test day** · **Between** (practice list) · **Check-up quiz** · **First test: free**' },
    }},
    { type: 'manual', field: 'firstPaper', tipHold: 2800, text: {
      en: { label: 'When is the first test', speech: { tip: 'When should the first free practice test appear? This Saturday, recommended, on the Today screen that morning, or right now, if you want to hand the device over straight away.' },
            tip: 'First free test **this test day** (recommended) or **right now**' },
    }},
    { type: 'type', field: 'email', value: S.email, text: {
      en: { label: 'Parent email (optional)', speech: { tip: 'Parent email. It is optional, but this is where the parent page, the weekly report and your sign-in link go. I am typing a sample address.', mistake: 'Skipping the email is allowed, but then you have no weekly report and no sign-in link to get back to your parent page from another device. If you want the Sunday report, put an address in.' },
            tip: 'Optional — **parent page, weekly report, sign-in link** go here', mistake: 'No email = **no weekly report** and no sign-in link from another device.', bad: 'leave it empty and expect the report', good: 'an address you read on Sundays' },
    }},
    { type: 'stop', field: 'done', tipHold: 3200, text: {
      en: { label: 'Done', speech: { tip: 'Last step. Press Done, and the Today screen opens with the first free test waiting for test day. I will not press it here, because this is a sample family. No card is needed for the free test.' },
            tip: 'Press **Done** → Today screen. Not pressed in this video (sample family). **No card needed**' },
    }},

    // ---------- OUTRO (ticket) ----------
    { type: 'card', hold: 5000, card: {
      en: { id: 'outro', speech: 'That is the whole start page. To recap. Pick the year in the test year, not this year\'s class. Choose a test day that does not clash with sport or coaching. The goal is not a forecast. And put in an email if you want the Sunday report. Remember, Wren is independent, not affiliated with the NSW Department of Education, and its questions are Wren\'s own, not official papers. Tell us your child\'s year and test in the comments, and subscribe for the next walkthrough.',
            route, title: 'Done. **Remember these four**', subtitle: 'Year in the test year · a test day that fits · the goal is not a forecast · email for the Sunday report',
            meta: [{ k: 'COST', v: 'First test free' }, { k: 'TIME', v: '3 min' }, { k: 'CHANGE', v: 'Any time in Parents' }], stamp: 'ALL\nSET', flag: '🇦🇺',
            rightTitle: 'Please note', rightText: 'Independent practice site · not affiliated with the NSW Department of Education\nWren\'s own questions, not official papers', next: ['🇦🇺 Reading practice test 1, explained', '🔔 Subscribe for the next walkthrough'], brand: BRAND },
    }},
  ],
};
