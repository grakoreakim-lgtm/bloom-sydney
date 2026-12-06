// UK ETA — steps for the REAL site, mapped 2026-12-06 with upload/explore-live-uk.js (see forms/uk-eta-live-map.md).
// GOV.UK /eta/apply → Start now → apply-for-an-eta.homeoffice.gov.uk: "easiest on the app" → "I cannot apply on the
// UK ETA app" → "Continue application online" → How to apply → Continue → email → Continue → "Check your email" (code).
// The recording STOPS at the security-code box: the fictional address (example.com) cannot receive the code, and every
// later step needs a real passport photo, a face scan and a face photo — never faked, never uploaded.
// Fee: the narration names what the official page showed on 2026-12-06 (checked date is spoken) and points at the
// real line on screen. Re-check www.gov.uk/eta/apply before each recording and update FEE_CHECKED if it changed.

// The date is the recording day; the fee step carries expectText so the recording fails QA (→ private upload) if GOV.UK no longer shows this amount.
const _d = new Date();
const FEE_CHECKED = { ko: `${_d.getFullYear()}년 ${_d.getMonth() + 1}월 ${_d.getDate()}일`, en: _d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), amount: '£20' };

// selectors on the real pages (overlay accepts "css@@n", "a || b" (box around all), "btn:Text")
const G = '#guide-contents .gem-c-govspeak';
const C = '#main-content .govuk-grid-column-two-thirds';
const live = {
  // www.gov.uk/eta/apply
  fee: `${G} > p:nth-of-type(1)`,
  faster: `${G} > p:nth-of-type(2)`,
  need: `${G} > p:nth-of-type(3) || ${G} > p:nth-of-type(4)`,
  // steps with a "mistake" card point at ONE short line (and two-line warnings skip bad/good): the card opens below the box and must fit the 576 px frame
  appOrWeb: '#applying-for-someone-else + p + p',
  after: '#after-you-apply || #after-you-apply ~ p@@2',
  linked: '#after-you-apply ~ p@@5',
  lasts: '#how-long-it-lasts || #how-long-it-lasts + p',
  start: 'a.govuk-button--start',
  // apply-for-an-eta.homeoffice.gov.uk
  cookies: 'btn:Reject analytics cookies',
  cookieBanner: '.govuk-cookie-banner',
  hideCookies: 'btn:Hide cookie message',
  appPage: '#main-content h1 || #main-content .govuk-grid-column-one-half > p:nth-of-type(2)',
  cannotApp: 'a[href$="/help-downloading"]',
  onlineIf: `${C} > h2:nth-of-type(2) || ${C} > ul:nth-of-type(2)`,
  continueOnline: 'a[href$="/how-to-apply"]',
  howList: '#main-content ol.govuk-list--number',
  beforeApply: `${C} > p:nth-of-type(2)`,
  howContinue: 'btn:Continue',
  email: '#enter-email-address-value',
  emailContinue: '#enter-email-address',
  code: '#check-your-email-value',
};

const T = (ko, en) => ({ ko, en });
const BRAND = { ko: '▶ 따라하면 끝 · 입국신고서·비자', en: '▶ Copy My Screen · Arrival Cards & Visas' };

const steps = (route) => [
  { type: 'card', hold: 4500, card: {
    ko: { id: 'intro', hook: '영국 ETA, 대행 사이트 말고 영국 정부 공식 사이트 실제 화면으로 신청 길을 그대로 보여드릴게요.',
          speech: '영국 가시죠? 한국 여권도 이제 영국에 가려면 이티에이라는 전자여행허가가 있어야 해요. 오늘은 영국 정부 공식 사이트, 거브 점 유케이의 실제 화면 그대로 보여드릴게요. 참고로 저희는 영국 정부나 공식 기관이 아닌 개인 안내 채널이에요. 웹 신청은 이메일 확인 코드 화면까지 실제로 보여드리고, 그 뒤 여권·얼굴 사진 단계는 순서로 정리해 드릴게요.',
          route, title: '영국 ETA,\n**공식 사이트 신청 길 안내**', subtitle: 'GOV.UK 실제 화면 · 이메일 코드 화면까지',
          meta: [{ k: '유효', v: '2년' }, { k: '화면', v: '실제' }, { k: '기준', v: '2026.12' }], stamp: '실제\n화면', flag: '🇬🇧',
          rightTitle: 'UK ETA', rightText: '준비물: 여권 · 이메일 · 얼굴 사진 · 결제 카드\n공식 신청은 GOV.UK 또는 공식 UK ETA 앱\n이 채널은 영국 정부와 무관한 개인 안내 채널', brand: BRAND.ko },
    en: { id: 'intro', hook: 'The UK ETA on the real, official GOV.UK site, screen by screen, with no agency fees.',
          speech: 'Flying to the UK without a visa? You now need an ETA, an electronic travel authorisation. Today I use the real official GOV.UK service. This channel is not affiliated with the UK government. On the website I can show you every screen up to the email security code, and then I will walk you through the passport and photo steps that follow.',
          route, title: 'UK ETA,\n**the official route, real site**', subtitle: 'Real GOV.UK screens, up to the email code',
          meta: [{ k: 'VALID', v: '2 years' }, { k: 'SCREEN', v: 'Real' }, { k: 'AS OF', v: '2026.12' }], stamp: 'REAL\nSITE', flag: '🇬🇧',
          rightTitle: 'UK ETA', rightText: 'Need: passport · email · face photo · card\nApply only on GOV.UK or the official UK ETA app\nThis channel is not affiliated with the UK government', brand: BRAND.en },
  }},

  // ---------- GOV.UK guide page (www.gov.uk/eta/apply) ----------
  { type: 'manual', field: 'fee', tipHold: 3000, expectText: FEE_CHECKED.amount, text: T(
    { label: '공식 비용', speech: { tip: `여기가 영국 정부 공식 안내 페이지, 거브 점 유케이예요. 첫 줄에 비용이 나와요. 제가 확인한 ${FEE_CHECKED.ko}에는 한 사람에 이십 파운드였고, 신청하고 나면 환불이 안 돼요. 신청하실 때 이 줄의 금액을 꼭 다시 보세요.` },
      tip: `첫 줄 금액이 공식 비용 (${FEE_CHECKED.ko} 확인: 1인 **${FEE_CHECKED.amount}**) · 환불 불가` },
    { label: 'Official fee', speech: { tip: `This is the official GOV.UK guide. The first line shows the fee. When I checked on ${FEE_CHECKED.en}, it was twenty pounds per person, with no refund once you apply. Check this line again on the day you apply.` },
      tip: `The first line is the official fee (on ${FEE_CHECKED.en}: **${FEE_CHECKED.amount}** per person) · no refund` }) },
  { type: 'manual', field: 'faster', tipHold: 2200, text: T(
    { label: '대행 사이트 주의', speech: { tip: '바로 아래 줄도 보세요.', mistake: '다른 웹사이트나 앱으로 신청해도 결과가 빨라지지 않는다고 적혀 있어요. 검색하면 더 비싸게 받는 대행 사이트가 먼저 뜨니까, 주소가 거브 점 유케이인지 확인하세요.' },
      tip: '바로 아래 줄', mistake: '다른 사이트·앱으로 해도 **빨라지지 않습니다**. 주소가 gov.uk인지 확인', bad: 'uk-eta-○○○.com (대행)', good: 'www.gov.uk/eta' },
    { label: 'Look-alike sites', speech: { tip: 'Read the next line too.', mistake: 'Applying through another website or app does not get you a faster decision. Agency sites that charge more often come first in search results, so check that the address is gov dot uk.' },
      tip: 'The next line', mistake: 'Other sites or apps are **not faster**. Check the address is gov.uk', bad: 'uk-eta-something.com', good: 'www.gov.uk/eta' }) },
  { type: 'manual', field: 'need', tipHold: 3000, text: T(
    { label: '준비물', speech: { tip: '준비물이에요. 여행 때 들고 갈 그 여권, 이메일 주소, 그리고 신용카드나 체크카드, 애플페이나 구글페이. 신청하면서 얼굴 사진도 찍거나 올려야 해요.' },
      tip: '**여행 갈 여권** · 이메일 · 카드/Apple Pay/Google Pay · 얼굴 사진' },
    { label: 'What you need', speech: { tip: 'What you need: the passport you will travel with, an email address, and a credit or debit card, Apple Pay or Google Pay. You will also take or upload a photo of your face.' },
      tip: 'The **passport you travel with** · email · card / Apple Pay / Google Pay · face photo' }) },
  { type: 'manual', field: 'appOrWeb', tipHold: 3000, text: T(
    { label: '앱 vs 웹', speech: { tip: '신청 방법은 두 가지예요. 공식 유케이 이티에이 앱, 아니면 웹사이트. 앱은 휴대폰 카메라로 여권이랑 얼굴을 스캔해요.', mistake: '가족 것을 대신 신청할 때 많이 막혀요. 앱으로 대신하려면 그 사람이 옆에 있어야 하고, 같이 있지 않으면 웹으로 신청해야 해요. 그리고 아기까지 한 사람에 하나씩 따로 필요해요.' },
      tip: '공식 **UK ETA 앱** 또는 **웹** 두 가지', mistake: '앱으로 대신 신청은 **본인이 옆에 있을 때만**. 아니면 웹. 아기도 1인 1건.' },
    { label: 'App or website', speech: { tip: 'There are two ways to apply: the official UK ETA app, or the website. The app uses your phone camera to scan the passport and your face.', mistake: 'Applying for family trips people up. On the app, the other person must be with you. If they are not, apply for them on the website. Every traveller needs their own ETA, babies included.' },
      tip: 'The official **UK ETA app** or the **website**', mistake: 'For someone else on the app, they **must be with you**. Otherwise use the website. One ETA per person, babies too.' }) },
  { type: 'manual', field: 'after', tipHold: 3000, text: T(
    { label: '결과는 이메일로', speech: { tip: '신청하면 보통 하루 안에 이메일로 결과가 오는데, 최대 삼 영업일까지 걸릴 수 있어요. 메일에 열여섯 자리 이티에이 번호가 있고, 승인 메일을 받은 다음에 출발해야 해요.' },
      tip: '보통 **하루 안**, 최대 **3영업일** · 16자리 ETA 번호 · 승인 메일 받고 출발' },
    { label: 'Decision by email', speech: { tip: 'You usually get a decision by email within a day, but it can take up to three working days. The email has your sixteen digit ETA reference. Wait for that email before you travel.' },
      tip: 'Usually **within a day**, up to **3 working days** · 16-digit reference · wait for it' }) },
  { type: 'manual', field: 'linked', tipHold: 2200, text: T(
    { label: '여권에 연결', speech: { tip: '공항에서는 여권만 보여주면 돼요.', mistake: '이티에이는 신청한 그 여권에 연결되거든요. 그러니까 신청한 여권을 꼭 들고 가세요. 내용을 바꿔야 하면 새로 신청해야 하고, 환불은 안 돼요.' },
      tip: '공항에서는 **여권만**', mistake: 'ETA는 **신청한 여권**에 연결. 그 여권으로 출국. 수정 = 재신청.' },
    { label: 'Linked to your passport', speech: { tip: 'At the airport you only show your passport.', mistake: 'That is because the ETA is linked to the passport you applied with. Travel with that same passport. Need to change something? You apply again, with no refund.' },
      tip: 'At the airport, **just your passport**', mistake: 'The ETA is linked to **the passport you applied with**. Changes = a new application.' }) },
  { type: 'manual', field: 'lasts', tipHold: 2600, text: T(
    { label: '유효기간', speech: { tip: '한 번 받으면 이 년 동안, 아니면 여권 만료일 중 빠른 날까지 써요. 그 사이에는 몇 번이든 영국에 갈 수 있고, 한 번에 최대 여섯 달까지 머물 수 있어요.' },
      tip: '**2년** 또는 **여권 만료일** 중 빠른 날까지 · 여러 번 입국' },
    { label: 'How long it lasts', speech: { tip: 'An ETA lasts two years, or until your passport expires, whichever is sooner. You can travel to the UK as many times as you want in that time, for up to six months each visit.' },
      tip: '**2 years** or **until the passport expires**, whichever is sooner' }) },
  { type: 'next', field: 'start', waitUrl: '/easier-on-the-app', text: T(
    { label: 'Start now', speech: { tip: '이제 초록색 스타트 나우를 눌러서 실제 신청 사이트로 들어가 볼게요.' }, tip: '**Start now** → 공식 신청 사이트' },
    { label: 'Start now', speech: { tip: 'Now press the green Start now button to open the real application service.' }, tip: '**Start now** → the official service' }) },

  // ---------- apply-for-an-eta.homeoffice.gov.uk ----------
  { type: 'click', field: 'cookies', hl: 'cookieBanner', noPause: true, text: T(
    { label: '쿠키 안내', speech: { tip: '쿠키 안내가 뜨면 거부를 눌러도 신청에는 지장 없어요.' }, tip: '거부(Reject)해도 **신청에 지장 없음**' },
    { label: 'Cookies', speech: { tip: 'If a cookie message appears, rejecting analytics cookies is fine.' }, tip: 'Rejecting is **fine**' }) },
  { type: 'click', field: 'hideCookies', noPause: true, text: T({ label: '쿠키 안내 닫기' }, { label: 'Hide cookie message' }) },
  { type: 'manual', field: 'appPage', tipHold: 3000, text: T(
    { label: '앱 권유 화면', speech: { tip: '첫 화면부터 앱을 권해요. 앱으로 하면 더 빨리 끝내고, 결과도 더 빨리 나올 가능성이 높다고 적혀 있어요. 앱으로 하실 분은 이 화면의 큐알 코드로 받으시면 돼요.' },
      tip: '공식 사이트도 **앱을 먼저 권합니다**' },
    { label: 'App first', speech: { tip: 'The very first screen recommends the app. It says you are more likely to finish quicker and get a faster decision. If you want the app, scan this QR code.' },
      tip: 'Even the official site **recommends the app first**' }) },
  { type: 'next', field: 'cannotApp', waitUrl: '/help-downloading', text: T(
    { label: '웹으로 계속', speech: { tip: '웹으로 하려는데 계속 버튼이 없어서 많이 헤매요. 버튼 말고, 맨 아래 작은 파란 링크, 아이 캔낫 어플라이 온 더 유케이 이티에이 앱을 누르세요.' }, tip: '버튼 없음 → 맨 아래 **작은 링크** "I cannot apply on the UK ETA app."' },
    { label: 'Use the website', speech: { tip: 'People get stuck here looking for a Continue button. There is none. Press the small blue link at the bottom: I cannot apply on the UK ETA app.' }, tip: 'No button → the **small link** "I cannot apply on the UK ETA app."' }) },
  { type: 'manual', field: 'onlineIf', tipHold: 2600, text: T(
    { label: '웹으로 신청하는 경우', speech: { tip: '웹 신청은 이런 경우예요. 휴대폰에 앱을 받을 수 없을 때, 그리고 대신 신청하는 사람이 옆에 없을 때.' },
      tip: '앱 설치 불가 · **대신 신청할 사람이 옆에 없을 때**' },
    { label: 'When to use the website', speech: { tip: 'Apply online if you cannot download the app, or if the person you are applying for is not with you.' },
      tip: 'No app on your phone · **the person is not with you**' }) },
  { type: 'next', field: 'continueOnline', waitUrl: '/how-to-apply', text: T(
    { label: '온라인 신청 계속', speech: { tip: '맨 아래 컨티뉴 애플리케이션 온라인을 눌러요.' }, tip: '**Continue application online**' },
    { label: 'Continue online', speech: { tip: 'Press Continue application online at the bottom.' }, tip: '**Continue application online**' }) },
  { type: 'manual', field: 'howList', tipHold: 3200, text: T(
    { label: '신청 순서 5단계', speech: { tip: '웹 신청 순서예요. 여권 사진면 사진, 카메라가 있으면 얼굴 스캔, 얼굴 사진, 본인에 대한 질문, 그리고 결제. 만 아홉 살 이하 아이는 얼굴 스캔을 안 해요. 오늘 실제 화면은 이 앞의 이메일 확인 코드까지만 보여드려요. 여권과 얼굴은 진짜만 쓸 수 있어서, 그 뒤는 끝에서 순서로 정리해 드릴게요.' },
      tip: '여권 사진 → 얼굴 스캔 → 얼굴 사진 → 질문 → **결제**' },
    { label: 'Five steps', speech: { tip: 'The online steps: a photo of your passport, a face scan if your device has a camera, a photo of your face, some questions about you, and payment. Children aged nine and under are not asked to scan their face. Today the real screens go up to the email code. Passports and faces have to be real, so I will sum up the rest at the end.' },
      tip: 'Passport photo → face scan → face photo → questions → **pay**' }) },
  { type: 'manual', field: 'beforeApply', tipHold: 2200, text: T(
    { label: '한 번에 끝내기', speech: { tip: '시작 전에 이 부분도 보세요.', mistake: '중간 저장이 안 돼요. 이십 분 동안 아무것도 안 하면 시간이 끝나서 입력한 게 다 지워져요. 여권, 얼굴 사진, 카드를 먼저 옆에 준비하고 시작하세요.' },
      tip: '시작 전 **필독**', mistake: '**중간 저장 불가**, 20분 동안 입력이 없으면 처음부터.', bad: '준비 없이 시작', good: '여권·사진·카드 먼저 준비' },
    { label: 'Do it in one go', speech: { tip: 'Read this before you start.', mistake: 'You cannot save your progress. If you do nothing for twenty minutes, the service times out and your answers are deleted. Have your passport, face photo and card ready first.' },
      tip: 'Read **before you start**', mistake: '**No saving**; 20 minutes idle = start again.', bad: 'starting unprepared', good: 'passport, photo, card ready' }) },
  { type: 'next', field: 'howContinue', waitUrl: '/enter-email-address', text: T(
    { label: 'Continue', speech: { tip: '준비됐으면 컨티뉴.' }, tip: '**Continue**' },
    { label: 'Continue', speech: { tip: 'Ready? Press continue.' }, tip: '**Continue**' }) },
  { type: 'type', field: 'email', value: 'sample.traveller@example.com', text: T(
    { label: '이메일', speech: { tip: '결과를 받을 이메일이에요. 여기로 보안 코드가 바로 가니까, 지금 바로 열어볼 수 있는 메일로 쓰세요.', mistake: '오타가 나면 코드도, 승인 메일도 못 받아요. 한 글자씩 확인하세요. 영상은 예시 주소라 실제 메일은 오지 않아요.' },
      tip: '코드·결과가 옵니다. **지금 열 수 있는 메일**', mistake: '오타 = 코드·승인 메일 **못 받음**', bad: 'name@gmial.com', good: 'name@gmail.com' },
    { label: 'Email', speech: { tip: 'The email for your decision. A security code goes here straight away, so use an inbox you can open right now.', mistake: 'A typo means no code and no decision email. Check every character. This is a sample address, so no real email arrives.' },
      tip: 'Code and decision come here. Use an inbox you can **open now**', mistake: 'A typo = **no code, no decision**', bad: 'name@gmial.com', good: 'name@gmail.com' }) },
  { type: 'next', field: 'emailContinue', waitUrl: '/check-your-email', text: T(
    { label: 'Continue', speech: { tip: '컨티뉴를 누르면 이 주소로 여섯 자리 코드가 가요.' }, tip: '**Continue** → 6자리 코드 발송' },
    { label: 'Continue', speech: { tip: 'Press continue and a six digit code is sent to that address.' }, tip: '**Continue** → a 6-digit code is sent' }) },
  { type: 'stop', field: 'code', tipHold: 3200, text: T(
    { label: '보안 코드', speech: { tip: '메일로 온 여섯 자리 코드를 여기에 넣어요. 십 분 안에 넣어야 하고, 안 오면 스팸함을 확인하세요.', mistake: '예시 주소라 코드가 오지 않아서, 실제 화면은 여기까지예요. 코드를 넣으면 여권 사진, 얼굴 스캔, 얼굴 사진 단계가 나오는데, 실제 여권과 얼굴이 필요해서 영상으로 찍지 않아요.' },
      tip: '**6자리 코드** · **10분** 안에 · 안 오면 스팸함', mistake: '실제 화면은 **여기까지** (예시 주소라 코드 없음)' },
    { label: 'Security code', speech: { tip: 'Type the six digit code from your email here. Use it within ten minutes, and check your spam folder if it is not there.', mistake: 'This sample address cannot receive the code, so the real screens stop here. Next come the passport photo, the face scan and the face photo, which need a real passport and a real face, so I do not film them.' },
      tip: '**6-digit code** · within **10 minutes** · check spam', mistake: 'The real screens **stop here** (sample address, no code)' }) },

  // ---------- after the code (not filmed) ----------
  { type: 'card', hold: 6000, card: {
    ko: { id: 'rest', speech: '코드 다음은 이 순서예요. 여권 사진면을 찍거나 올리고, 카메라가 있으면 얼굴을 스캔하고, 얼굴 사진을 올려요. 얼굴 사진은 디지털 사진 규칙에 맞아야 하고, 안 맞으면 늦어지거나 거절될 수 있어요. 그 다음 본인에 대한 질문에 사실대로 답하고, 결제하면 신청이 끝나요. 결제 화면 금액이 공식 안내 페이지 금액과 같은지 꼭 보세요.',
          route, title: '코드 다음 단계', subtitle: '여권·얼굴은 실제만 쓸 수 있어 영상에서는 순서만 안내합니다', flag: '🛂', rightTitle: '남은 순서',
          rightText: '① 여권 사진면 촬영·업로드\n② 얼굴 스캔 (카메라 있을 때)\n③ 얼굴 사진 (사진 규칙 준수)\n④ 본인 질문, 사실대로\n⑤ 결제 (공식 금액 확인)', brand: BRAND.ko },
    en: { id: 'rest', speech: 'After the code, the steps are: take or upload a photo of your passport, scan your face if your device has a camera, and add a photo of your face. The face photo must follow the digital photo rules, or the application can be delayed or rejected. Then answer the questions about yourself truthfully, and pay. Check that the amount matches the official guide page.',
          route, title: 'After the code', subtitle: 'Passports and faces must be real, so these steps are described, not filmed', flag: '🛂', rightTitle: 'Still to do',
          rightText: '① Passport photo page\n② Face scan (if you have a camera)\n③ Face photo (follow the rules)\n④ Questions, truthfully\n⑤ Pay (check the official amount)', brand: BRAND.en },
  }},
  { type: 'card', hold: 5000, card: {
    ko: { id: 'outro', speech: '끝났어요. 신청은 꼭 거브 점 유케이나 공식 유케이 이티에이 앱에서만 하세요. 승인 메일을 받으면 이 년 동안, 여권이 만료되기 전까지 여러 번 쓸 수 있어요. 설명란 첫 줄에 공식 링크 있습니다.',
          route, title: '끝. **신청은 GOV.UK에서만**', subtitle: '공식: gov.uk/eta · 비용은 공식 페이지 확인 · 유효 2년(여권 만료 시 함께 종료)',
          meta: [{ k: '설명란 1줄', v: '공식 사이트' }, { k: '설명란 2줄', v: 'eSIM' }, { k: '설명란 3줄', v: '공항 이동' }], stamp: '공식\n사이트\n에서만', flag: '🇬🇧',
          rightTitle: '다음 영상', rightText: '', next: ['📱 해외여행 eSIM 5분 개통', '🇺🇸 미국 ESTA 신청', '🔔 서식 바뀌면 최신판 알림'], brand: BRAND.ko },
    en: { id: 'outro', speech: 'Done. Apply only on gov dot uk or the official UK ETA app. Once approved, your ETA works for two years, or until your passport expires. The official link is the first line of the description.',
          route, title: 'Done. **Apply on GOV.UK only**', subtitle: 'Official: gov.uk/eta · check the fee on the official page · valid 2 years (or until passport expiry)',
          meta: [{ k: 'LINE 1', v: 'Official site' }, { k: 'LINE 2', v: 'eSIM' }, { k: 'LINE 3', v: 'Transfer' }], stamp: 'GOV.UK\nONLY', flag: '🇬🇧',
          rightTitle: 'Up next', rightText: '', next: ['📱 Travel eSIM in 5 min', '🇺🇸 US ESTA step by step', '🔔 Subscribe for updates'], brand: BRAND.en },
  }},
];

// before the intro card: dismiss the GOV.UK cookie banner (Playwright selectors, run by lib/recorder.js start())
const livePre = [
  { click: 'button:has-text("Reject additional cookies")' },
  { click: 'button:has-text("Hide cookie message")' },
];

module.exports = { live, steps, livePre, FEE_CHECKED };
