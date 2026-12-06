// Vietnam e-Visa — steps for the REAL site (evisa.gov.vn), mapped 2026-12-06 with upload/explore-live-vn.js.
// Home → "Apply now" → instructions note (2 ticks) → Next → the one-page application form (step 1 of 3:
// Fill out → Review → Payment). The form needs a portrait photo and a passport data-page image before its Next works;
// we never upload either (no real or fabricated images), so the video fills every other field with the fictional
// sample traveller and stops pointing at Next. Never Submit/Pay, no CAPTCHA, no account. See forms/vn-evisa-live-map.md.
// Dates are computed at recording time (entry 30 days ahead), so the date pickers always accept them.

const pad = (n) => String(n).padStart(2, '0');
const day = (offset) => { const d = new Date(Date.now() + offset * 864e5); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const ENTRY = 30, STAY = 14, VALID_TO = ENTRY + STAY + 2;   // two spare days after the planned exit

// selectors on the real page (overlay accepts "css@@n", "a || b", "btn:Text"; :has() works in Chromium)
const item = (id) => `.ant-form-item:has(#${id})`;
const sel = (id) => `.ant-select:has(#${id})`;
const pick = (id) => `.ant-picker:has(#${id})`;
const live = {
  applyNow: 'btn:Apply now',
  note1: '.modal.is-active .ant-checkbox-wrapper@@0',
  note2: '.modal.is-active .ant-checkbox-wrapper@@1',
  noteNext: 'btn:Next',                                       // on the home page the note's Next is the only "Next"
  photo: item('basic_anhMat'), photoRules: '.bg-evisa-xanh50',                 // the blue photo-rules box
  passportImage: item('basic_anhHoChieu'), passportChoose: 'label[for="basic_anhHoChieu"] > div:last-of-type',   // its "Choose file"

  surname: '#basic_ttcnHo',
  givenName: '#basic_ttcnDemVaTen',
  dob: '#basic_ttcnNgayThangNamSinhStr', dobBox: pick('basic_ttcnNgayThangNamSinhStr'),
  sex: '#basic_ttcnGioiTinh', sexBox: sel('basic_ttcnGioiTinh'),
  nationality: '#basic_ttcnMaQt', nationalityBox: sel('basic_ttcnMaQt'),
  email: '#basic_ttcnEmail',
  religion: '#basic_ttcnTonGiao',
  placeOfBirth: '#basic_ttcnNoiSinh',
  confirmEmail: '#basic_ttcnConfirmEmail',
  yesNo1: '.pt-5.border-b@@0 || .pt-5.border-b@@2',          // other passports / multiple nationalities / violations
  entryType: '#basic_nddnTtDeNghi', single: '#basic_nddnTtDeNghi label@@0',
  validFrom: '#basic_nddnTtdtTuNgayStr', validFromBox: pick('basic_nddnTtdtTuNgayStr'),
  validTo: '#basic_nddnTtdtDenNgayStr', validToBox: pick('basic_nddnTtdtDenNgayStr'),
  passport: '#basic_hcSo',
  authority: '#basic_hcNoiCap',
  passportType: '#basic_hcLoai', passportTypeBox: sel('basic_hcLoai'),
  issueDate: '#basic_hcNgayCapStr', issueDateBox: pick('basic_hcNgayCapStr'),
  expiry: '#basic_hcGiaTriDenStr', expiryBox: pick('basic_hcGiaTriDenStr'),
  homeAddress: '#basic_ttllDcThuongTru',
  contactAddress: '#basic_ttllDcLienHe',
  phone: '#basic_ttllSdt',
  emName: '#basic_ttllLlHoTen',
  emAddress: '#basic_ttllLlNoiOHienTai',
  emPhone: '#basic_ttllLlSdt',
  emRelation: '#basic_ttllLlQuanHe',
  occupation: `${item('basic_nnNgheNghiep')} || ${item('basic_nnSdt')}`,
  purpose: '#basic_ttcdMucDich', purposeBox: sel('basic_ttcdMucDich'),
  entryDate: '#basic_ttcdThoiGianNcStr', entryDateBox: pick('basic_ttcdThoiGianNcStr'),
  stay: '#basic_ttcdSoNgayTamTru',
  vnAddress: '#basic_ttcdDcTamTru', vnAddressBox: sel('basic_ttcdDcTamTru'),
  province: '#basic_ttcdTinhTp', provinceBox: sel('basic_ttcdTinhTp'),
  ward: '#basic_ttcdPhuongXa', wardBox: sel('basic_ttcdPhuongXa'),
  gateIn: '#basic_ttcdNcCuaKhau', gateInBox: sel('basic_ttcdNcCuaKhau'),
  gateOut: '#basic_ttcdXcCuaKhau', gateOutBox: sel('basic_ttcdXcCuaKhau'),
  residence: '.ant-checkbox-wrapper:has(#basic_ttcdCqTcCamDoan)',
  yesNo2: '.pt-5.border-b@@3 || .pt-5.border-b@@4',          // been to Viet Nam in the last year / relatives in Viet Nam
  optional: `${item('basic_kpbhDuTinh')} || ${item('basic_kpbhNguoiDamBao')}`,
  declare: 'form.ant-form > div > label.ant-checkbox-wrapper',
  next: '.steps-content .flex.justify-center.mt-5 > button:last-child',
};

const T = (ko, en) => ({ ko, en });
const DATE = ['Enter', 'Escape'];   // typed date pickers commit on Enter

const steps = (route) => [
  { type: 'card', hold: 4500, card: {
    ko: { id: 'intro', hook: '베트남 전자비자 신청서, 공식 사이트 실제 화면 그대로 따라 하면 한 번에 채울 수 있어요.', speech: '베트남에 무비자 기간보다 오래 머물거나, 여러 번 드나드실 거면 전자비자가 필요해요. 오늘은 베트남 이민국 공식 사이트의 실제 화면으로 신청서를 처음부터 끝까지 같이 채워 볼게요. 저희는 공식 기관이 아니라, 공식 사이트 쓰는 법을 보여 드리는 안내 채널이에요.',
          route, title: '베트남 e-Visa,\n**실제 화면 따라 하면 끝**', subtitle: '이민국 공식 사이트 실제 화면',
          meta: [{ k: '소요', v: '15분' }, { k: '비용', v: '$25 / $50' }, { k: '기준', v: '26.12.6 공식' }, { k: '화면', v: '실제 사이트' }], stamp: '따라\n하면\n끝', flag: '🇻🇳',
          rightTitle: 'e-Visa', rightText: '준비물: 여권 · 얼굴 사진(4x6) · 여권 사진면 이미지\n이메일 · 숙소 주소 · 공식 주소 evisa.gov.vn', brand: '▶ 따라하면 끝 · 입국신고서·비자' },
    en: { id: 'intro', hook: 'Fill in your Vietnam e-Visa application on the real official site, screen by screen.', speech: 'Staying in Vietnam longer than a visa-free visit allows, or going in and out more than once? You need an e-Visa. Today we fill in the application on the real Vietnam Immigration Department website, from start to finish. We are not affiliated with the government; we just show you how to use the official site.',
          route, title: 'Vietnam e-Visa,\n**the real site, step by step**', subtitle: 'The official immigration site',
          meta: [{ k: 'TIME', v: '15 min' }, { k: 'FEE', v: '$25 / $50' }, { k: 'AS OF', v: '6 Dec 2026' }, { k: 'SCREEN', v: 'Real site' }], stamp: 'COPY\nMY\nSCREEN', flag: '🇻🇳',
          rightTitle: 'e-Visa', rightText: 'Need: passport · 4x6 photo · passport page image\nemail · address in Vietnam · official site evisa.gov.vn', brand: '▶ Copy My Screen · Arrival Cards & Visas' },
  }},

  // ---------- HOME + INSTRUCTIONS NOTE ----------
  { type: 'manual', field: 'applyNow', tipHold: 2600, text: T(
    { label: '공식 사이트', speech: { tip: '베트남 이민국 공식 사이트 첫 화면이에요. 주소창이 이비자 점 거브 점 브이엔인지 먼저 보세요.', mistake: '검색하면 비슷한 이름의 대행 사이트가 먼저 나와요. 끝이 거브 점 브이엔인 정부 사이트가 공식이에요. 수수료는 이 사이트 첫 화면에 나와 있어요. 이천이십육년 십이월 기준으로 단수 이십오 달러, 복수 오십 달러였어요. 그보다 훨씬 비싸면 대행이에요.' },
      tip: '주소창 **evisa.gov.vn** 확인', mistake: '공식은 끝이 **.gov.vn**. 수수료는 첫 화면에 표시 (2026.12 기준 단수 USD 25 · 복수 USD 50).', bad: 'vietnam-evisa-○○○.com (대행)', good: 'evisa.gov.vn' },
    { label: 'Official site', speech: { tip: 'This is the Vietnam Immigration Department site. Check the address bar says e visa dot gov dot v n.', mistake: 'Search results are full of look-alike agency sites. The government site ends in gov dot v n. The fee is shown on its home page; in December twenty twenty six it was twenty five dollars single entry, fifty multiple. Much more than that means an agency.' },
      tip: 'Check the address: **evisa.gov.vn**', mistake: 'The official site ends in **.gov.vn**. Fee is on its home page (Dec 2026: USD 25 single · USD 50 multiple).', bad: 'vietnam-evisa-something.com', good: 'evisa.gov.vn' }) },
  { type: 'click', field: 'applyNow', noPause: true, text: T(
    { label: '신청 시작', speech: { tip: '어플라이 나우를 눌러요.' }, tip: '**Apply now**' },
    { label: 'Start', speech: { tip: 'Press apply now.' }, tip: '**Apply now**' }) },
  { type: 'check', field: 'note1', noPause: true, tipHold: 2600, text: T(
    { label: '안내문 확인', speech: { tip: '안내문이 떠요. 모든 내용은 영어로, 사실대로 써야 하고, 전자비자로는 정부가 정한 국경 출입국 지점으로만 드나들 수 있다는 내용이에요. 아래 첫 번째 칸, 베트남 법을 지키겠다는 데 체크해요.' },
      tip: '**영어로 · 사실대로** 작성. 첫 번째 칸 체크' },
    { label: 'Instructions', speech: { tip: 'An instructions note pops up. Answer everything in English and truthfully, and an e-Visa only works at the border gates the government lists. Tick the first box, about following Vietnamese law.' },
      tip: 'Answer **in English, truthfully**. Tick the first box' }) },
  { type: 'check', field: 'note2', noPause: true, text: T(
    { label: '안내문 확인', speech: { tip: '두 번째 칸, 안내문을 읽었다는 데도 체크해요.' }, tip: '두 번째 칸도 **체크**' },
    { label: 'Instructions', speech: { tip: 'Tick the second box too: you have read the instructions.' }, tip: 'Tick the **second box** too' }) },
  { type: 'next', field: 'noteNext', waitUrl: '/e-visa/foreigners', text: T(
    { label: '다음', speech: { tip: '두 칸 다 체크해야 넥스트가 눌려요. 넥스트.' }, tip: '두 칸 체크해야 **Next** 활성' },
    { label: 'Next', speech: { tip: 'Next only works once both boxes are ticked. Next.' }, tip: '**Next** unlocks after both ticks' }) },

  // ---------- PHOTOS (never uploaded on camera) ----------
  { type: 'manual', field: 'photo', hl: 'photoRules', tipHold: 3200, text: T(
    { label: '얼굴 사진', speech: { tip: '신청서 맨 위는 사진 두 장이에요. 첫 번째는 얼굴 사진이에요. 화면 안내대로 최근에 찍은 사 곱하기 육 센티 사진, 제이피지 파일, 이 메가 미만이에요. 정면, 모자와 안경 없이, 흰 배경으로요. 여기서부터는 본인 사진을 올리면 돼요. 영상에서는 올리지 않을게요.', mistake: '비스듬한 셀카, 안경 쓴 사진, 배경이 복잡한 사진은 다시 내라고 할 수 있어요. 파일이 이 메가를 넘으면 안 올라가요.' },
      tip: '최근 **4x6cm**, jpg, **2MB 미만**, 정면·흰 배경·모자/안경 없이', mistake: '셀카·안경·복잡한 배경은 **반려** 사유. 2MB 넘으면 안 올라가요.', bad: '안경 쓴 셀카', good: '흰 배경 정면 사진' },
    { label: 'Portrait photo', speech: { tip: 'The form starts with two images. First, your portrait. The page asks for a recent four by six centimetre photo, jpg, under two megabytes: straight face, no hat, no glasses, white background. From here, you upload your own photo. I will not upload one on camera.', mistake: 'Tilted selfies, glasses or busy backgrounds can get it sent back, and files over two megabytes will not upload.' },
      tip: 'Recent **4x6 cm**, jpg, **under 2 MB**, straight face, white background', mistake: 'Selfies, glasses or busy backgrounds get **rejected**. Over 2 MB will not upload.', bad: 'selfie with glasses', good: 'straight, plain white background' }) },
  { type: 'manual', field: 'passportImage', hl: 'passportChoose', tipHold: 3200, text: T(
    { label: '여권 사진면', speech: { tip: '두 번째는 여권 사진이 있는 면이에요. 한 면만, 선명하게, 모서리가 잘리지 않게 올리라고 되어 있어요. 이것도 본인 여권으로 올리시면 돼요.', mistake: '아래쪽 꺾쇠가 있는 두 줄이 잘리거나 빛 반사가 있으면 안 돼요. 네 모서리가 다 나오게 찍으세요.' },
      tip: '여권 **사진면 1장**, 선명하게, 모서리 잘림 없이', mistake: '아래 **두 줄(<<<)** 잘림·빛 반사 주의.', bad: '아래 줄 잘림 · 반사', good: '네 모서리 다 보이게' },
    { label: 'Passport data page', speech: { tip: 'Second, your passport data page. Just that one page, clear, with no corners cut off. Upload your own here too.', mistake: 'Do not crop the two lines with the arrows at the bottom, and avoid glare. All four corners visible.' },
      tip: '**One data page**, clear, no corners cut', mistake: 'Keep the **bottom lines (<<<)**, no glare.', bad: 'cut-off bottom lines, glare', good: 'all four corners visible' }) },

  // ---------- 1. PERSONAL INFORMATION ----------
  { type: 'card', hold: 2600, card: {
    ko: { id: 'personal', speech: '이제 개인 정보예요. 여권을 펴 놓고 한 칸씩 그대로 옮기세요.', route, title: '1. 개인 정보', subtitle: '여권을 펴 놓고 한 칸씩 그대로', flag: '🛂', rightTitle: '1 / 6', rightText: '성 · 이름 · 생년월일 · 성별 · 국적\n이메일 · 종교 · 출생지' },
    en: { id: 'personal', speech: 'Now your personal information. Keep your passport open and copy it box by box.', route, title: '1. Personal information', subtitle: 'Copy it from your passport, box by box', flag: '🛂', rightTitle: '1 / 6', rightText: 'Surname · given name · birth date · sex\nnationality · email · religion · birthplace' },
  }},
  { type: 'type', field: 'surname', value: 'HONG', text: T(
    { label: '성 (Surname)', speech: { tip: '서네임, 성이에요. 홍길동이면 홍. 화면 안내처럼, 여권 아래 기계판독 줄에 찍힌 철자 그대로 쓰세요.', mistake: '성이랑 이름 칸을 바꿔 쓰는 분이 정말 많아요. 서네임이 성, 바로 옆 칸이 이름이에요. 한 글자만 달라도 공항에서 문제가 될 수 있어요.' },
      tip: 'Surname = **성**. 여권 아래 줄 철자 그대로', mistake: '성·이름 칸을 **바꿔 쓰는** 실수가 가장 흔합니다.', bad: 'Surname: GILDONG', good: 'Surname: HONG' },
    { label: 'Surname', speech: { tip: 'Surname, your family name. As the page says, copy the spelling from the machine-readable line of your passport.', mistake: 'Swapping surname and given name is the most common slip. One letter off can cause trouble at the airport.' },
      tip: 'Surname = **family name**, as in the passport', mistake: 'Swapping surname and given name is the most common slip.', bad: 'Surname: GILDONG', good: 'Surname: HONG' }) },
  { type: 'type', field: 'givenName', value: 'GILDONG', noPause: true, text: T(
    { label: '이름 (Given name)', speech: { tip: '옆 칸은 이름이에요. 길동. 여권에 붙어 있으면 붙여서, 띄어져 있으면 띄워서요.' }, tip: '이름. 붙임·띄움까지 **여권 그대로**' },
    { label: 'Middle and given name', speech: { tip: 'Next box, your given names, with the same spaces as in the passport.' }, tip: 'Given names, **exactly as printed**' }) },
  { type: 'type', field: 'dob', hl: 'dobBox', value: '15/05/1990', press: DATE, text: T(
    { label: '생년월일', speech: { tip: '생년월일은 일, 월, 년 순서예요. 달력이 뜨는데, 그냥 숫자를 쳐도 돼요.', mistake: '한국식으로 년도부터 쓰면 틀려요. 오월 십오일이면 십오, 영오, 천구백구십.' },
      tip: '**일 / 월 / 년** (DD/MM/YYYY)', mistake: '한국식 **년도 먼저**는 틀립니다.', bad: '1990/05/15', good: '15/05/1990' },
    { label: 'Date of birth', speech: { tip: 'Date of birth: day, month, year. A calendar opens, but you can just type it.', mistake: 'Day comes first. If you are used to month first, double-check.' },
      tip: '**Day / month / year**', mistake: 'Day first, not month first.', bad: '05/15/1990', good: '15/05/1990' }) },
  { type: 'pick', field: 'sex', hl: 'sexBox', value: 'Male', pick: '^Male$', noPause: true, text: T(
    { label: '성별', speech: { tip: '성별은 여권대로 골라요.' }, tip: '여권에 적힌 대로' },
    { label: 'Sex', speech: { tip: 'Sex, as in your passport.' }, tip: 'As in your passport' }) },
  { type: 'pick', field: 'nationality', hl: 'nationalityBox', search: 'KOREA', pick: '^Korea \\(South\\)', text: T(
    { label: '국적', speech: { tip: '국적이에요. 코리아까지 치면 두 개가 떠요. 한국 여권이면 코리아 사우스를 고르세요.', mistake: '바로 아래 코리아 데모크라틱 피플스 리퍼블릭은 북한이에요. 사우스인지 꼭 보고 고르세요.' },
      tip: 'KOREA 입력 → **Korea (South)**', mistake: '아래 **Democratic Peoples Republic**은 북한입니다.', bad: 'Korea Democratic Peoples Republic of', good: 'Korea (South)' },
    { label: 'Nationality', speech: { tip: 'Nationality. Type a few letters and pick the country on your passport.', mistake: 'Watch look-alike entries. For Korea, North Korea is listed right under South Korea.' },
      tip: 'Type, then pick **your passport country**', mistake: 'Look-alikes: North Korea sits right under Korea (South).', bad: 'Korea Democratic Peoples Republic of', good: 'Korea (South)' }) },
  { type: 'type', field: 'email', value: 'sample.traveller@example.com', text: T(
    { label: '이메일', speech: { tip: '이메일이에요. 결과가 이 메일로 와요. 옆의 계정 만들기 체크가 켜져 있으면, 이 메일로 계정 안내 메일도 온다고 화면에 나와요.', mistake: '오타가 나면 결과 메일을 못 받아요. 지금 바로 열어볼 수 있는 메일로, 철자를 한 번 더 보세요.' },
      tip: '결과가 오는 메일. **바로 열 수 있는 메일**로', mistake: '오타 나면 **결과 메일을 못 받아요**.', bad: 'gmial.com', good: 'gmail.com' },
    { label: 'Email', speech: { tip: 'Your email. The result comes here. With the create-account box ticked, the page says an account email goes here too.', mistake: 'One typo and you miss the result. Use an inbox you can open now, and check the spelling.' },
      tip: 'The result arrives here', mistake: 'A typo means **no result email**.', bad: 'gmial.com', good: 'gmail.com' }) },
  { type: 'type', field: 'religion', value: 'NONE', text: T(
    { label: '종교', speech: { tip: '종교 칸이에요. 필수라서 비워 두면 안 돼요. 없으면 논, 영어로 없다고 쓰세요.', mistake: '종교를 묻는 게 낯설어서 그냥 넘어가는 분이 많은데, 빨간 별이 있는 필수 칸이에요. 영어로 쓰세요.' },
      tip: '필수 칸. 없으면 **NONE**', mistake: '빨간 별 = **필수**. 비우면 다음으로 안 넘어갑니다.', bad: '(빈칸)', good: 'NONE' },
    { label: 'Religion', speech: { tip: 'Religion. It is required, so do not leave it blank. If you have none, write none.', mistake: 'People skip it because it feels unusual, but the red star means required. Write it in English.' },
      tip: 'Required. None? Write **NONE**', mistake: 'Red star = **required**.', bad: '(blank)', good: 'NONE' }) },
  { type: 'type', field: 'placeOfBirth', value: 'SEOUL', noPause: true, text: T(
    { label: '출생지', speech: { tip: '태어난 곳이에요. 도시 이름을 영어로. 이것도 필수 칸이에요.' }, tip: '태어난 **도시**, 영어로 (필수)' },
    { label: 'Place of birth', speech: { tip: 'Where you were born, the city in English. Also required.' }, tip: 'Your **birth city** (required)' }) },
  { type: 'type', field: 'confirmEmail', value: 'sample.traveller@example.com', noPause: true, text: T(
    { label: '이메일 확인', speech: { tip: '이메일을 한 번 더 똑같이 쳐요. 복사해서 붙이지 말고 직접 치면 오타를 잡을 수 있어요.' }, tip: '같은 메일 **한 번 더**' },
    { label: 'Re-enter email', speech: { tip: 'Type the same email again. Typing it rather than pasting catches typos.' }, tip: 'The same email **again**' }) },
  { type: 'manual', field: 'yesNo1', tipHold: 2600, text: T(
    { label: '예/아니요 질문', speech: { tip: '아래 질문 세 개는 다른 여권으로 베트남에 들어온 적, 이중국적, 베트남 법 위반 여부예요. 기본이 노로 되어 있어요.', mistake: '해당되면 꼭 예스로 바꾸고 사실대로 적으세요. 안내문에 나왔듯이 사실과 다르면 거절될 수 있어요.' },
      tip: '기본값 **No**. 해당되면 Yes', mistake: '이중국적 등 해당되면 **사실대로 Yes**. 거짓이면 거절될 수 있어요.', bad: '해당되는데 No', good: '사실대로' },
    { label: 'Yes / no questions', speech: { tip: 'Three questions: other passports used to enter Vietnam, multiple nationalities, and violations of Vietnamese law. They default to no.', mistake: 'If one applies, switch it to yes and answer truthfully. The note said dishonest answers get applications denied.' },
      tip: 'Default **No**. Yes if it applies', mistake: 'If it applies, **answer yes**. Dishonest answers get denied.', bad: 'No when it applies', good: 'truthful' }) },

  // ---------- 2. REQUESTED INFORMATION + 3. PASSPORT ----------
  { type: 'card', hold: 2600, card: {
    ko: { id: 'requested', speech: '이제 비자 종류랑 기간, 그리고 여권 정보예요. 항공권 날짜를 옆에 켜 두세요.', route, title: '2. 비자 종류 · 3. 여권', subtitle: '항공권 날짜와 여권을 옆에 두고', flag: '📅', rightTitle: '2 / 6', rightText: '단수 / 복수 · 유효 시작일 · 종료일\n여권번호 · 종류 · 발급일 · 만료일' },
    en: { id: 'requested', speech: 'Now the visa type and dates, then your passport. Keep your flight booking open.', route, title: '2. Visa request · 3. Passport', subtitle: 'Flight dates and passport next to you', flag: '📅', rightTitle: '2 / 6', rightText: 'Single / multiple · valid from · to\nnumber · type · issue · expiry' },
  }},
  { type: 'click', field: 'single', hl: 'entryType', tipHold: 2600, text: T(
    { label: '단수 / 복수', speech: { tip: '한 번 들어갔다 나오면 단수, 여러 번 드나들면 복수예요. 오늘은 단수로 할게요.', mistake: '캄보디아나 라오스에 갔다가 베트남으로 다시 들어올 계획이면, 단수로는 다시 못 들어와요. 그럴 땐 복수를 고르세요. 복수가 수수료가 더 비싸요.' },
      tip: '한 번 입국 **Single**, 여러 번 **Multiple**', mistake: '중간에 나갔다가 **다시 들어오면 Multiple**.', bad: '재입국 계획인데 Single', good: '재입국 = Multiple' },
    { label: 'Single / multiple', speech: { tip: 'Single entry for one trip in and out, multiple entry to go in and out more than once. Single here.', mistake: 'If you will hop over to Cambodia or Laos and come back, a single entry visa will not let you back in. Pick multiple entry, which costs more.' },
      tip: 'One entry **Single**, re-entry **Multiple**', mistake: 'Leaving and **coming back** needs Multiple.', bad: 'single entry, then re-entry', good: 're-entry = multiple' }) },
  { type: 'type', field: 'validFrom', hl: 'validFromBox', value: () => day(ENTRY), press: DATE, text: T(
    { label: '유효 시작일', speech: { tip: '비자가 시작되는 날이에요. 보통 베트남에 도착하는 날로 적어요.', mistake: '시작일이 도착일보다 늦으면 그날 입국할 수 없어요. 도착일과 같거나 더 빨라야 해요.' },
      tip: '보통 **도착하는 날**', mistake: '시작일이 도착일보다 **늦으면 입국 불가**.', bad: '도착 다음 날부터', good: '도착일부터' },
    { label: 'Valid from', speech: { tip: 'The first day of the visa, usually the day you land.', mistake: 'If it starts after your arrival day, you cannot enter that day.' },
      tip: 'Usually **the day you land**', mistake: 'Starting **after arrival** means no entry that day.', bad: 'starts the day after landing', good: 'starts on landing day' }) },
  { type: 'type', field: 'validTo', hl: 'validToBox', value: () => day(VALID_TO), press: DATE, text: T(
    { label: '유효 종료일', speech: { tip: '비자가 끝나는 날이에요. 전자비자는 최대 구십 일이에요.', mistake: '출국 날짜에 딱 맞추지 말고, 비행기가 밀릴 수 있으니 하루 이틀 여유를 두세요.' },
      tip: '최대 **90일**', mistake: '출국일에 딱 맞추지 말고 **하루 이틀 여유**.', bad: '출국일 = 종료일', good: '출국일 + 여유' },
    { label: 'To', speech: { tip: 'The last day of the visa. An e-Visa lasts up to ninety days.', mistake: 'Do not end it on your exact flight day. Leave a day or two spare.' },
      tip: '**Up to 90 days**', mistake: 'Leave **a day or two spare**.', bad: 'ends on flight day', good: 'flight day + spare' }) },
  { type: 'type', field: 'passport', value: 'M12345678', text: T(
    { label: '여권번호', speech: { tip: '여권번호예요. 띄어쓰기 없이요.', mistake: '숫자 영이랑 영문 오, 숫자 일이랑 영문 아이가 헷갈려요. 여기가 틀리면 비자가 나와도 문제가 될 수 있어요. 한 글자씩 확인하세요.' },
      tip: '**띄어쓰기 없이**', mistake: '0과 O, 1과 I 주의.', bad: 'MI2345678', good: 'M12345678' },
    { label: 'Passport number', speech: { tip: 'Passport number, no spaces.', mistake: 'Zero and O, one and I are easy to mix up. Check each character.' },
      tip: '**No spaces**', mistake: 'Watch 0 vs O, 1 vs I.', bad: 'MI2345678', good: 'M12345678' }) },
  { type: 'type', field: 'authority', value: 'MINISTRY OF FOREIGN AFFAIRS', noPause: true, text: T(
    { label: '발급 기관', speech: { tip: '발급 기관은 선택 칸이에요. 쓰신다면 여권에 적힌 그대로. 한국 여권은 미니스트리 오브 포린 어페어스예요.' }, tip: '선택 칸. 여권의 **Authority** 그대로' },
    { label: 'Issuing authority', speech: { tip: 'Issuing authority is optional. If you fill it, copy the authority from your passport.' }, tip: 'Optional. Copy the passport **Authority**' }) },
  { type: 'pick', field: 'passportType', hl: 'passportTypeBox', value: 'Ordinary passport', pick: '^Ordinary passport', noPause: true, text: T(
    { label: '여권 종류', speech: { tip: '여권 종류는 일반 여권, 오디너리 패스포트.' }, tip: '일반 여권 **Ordinary passport**' },
    { label: 'Passport type', speech: { tip: 'Type: ordinary passport for most people.' }, tip: '**Ordinary passport**' }) },
  { type: 'type', field: 'issueDate', hl: 'issueDateBox', value: '01/01/2022', press: DATE, noPause: true, text: T(
    { label: '발급일', speech: { tip: '여권 발급일이에요. 역시 일, 월, 년.' }, tip: '발급일 **일/월/년**' },
    { label: 'Date of issue', speech: { tip: 'Date of issue, day, month, year.' }, tip: 'Issue date, **day/month/year**' }) },
  { type: 'type', field: 'expiry', hl: 'expiryBox', value: '31/12/2031', press: DATE, text: T(
    { label: '여권 만료일', speech: { tip: '여권 만료일이에요. 발급일 바로 옆 칸이라 헷갈리지 마세요.', mistake: '전자비자는 이 여권에 연결돼요. 여행 전에 여권을 새로 받으면 다시 신청해야 할 수 있어요. 유효기간이 넉넉히 남았는지 먼저 보세요.' },
      tip: '발급일 말고 **만료일**', mistake: '여권을 새로 받으면 **다시 신청**해야 할 수 있어요.', bad: '만료 임박 여권', good: '유효기간 넉넉한 여권' },
    { label: 'Expiry date', speech: { tip: 'Passport expiry date, right next to the issue date. Do not mix them up.', mistake: 'The e-Visa is tied to this passport. Get a new passport before the trip and you may need to apply again.' },
      tip: 'The **expiry** date', mistake: 'New passport = you may need to **apply again**.', bad: 'passport about to expire', good: 'plenty of validity left' }) },

  // ---------- 4. CONTACT + 5. OCCUPATION ----------
  { type: 'card', hold: 2600, card: {
    ko: { id: 'contact', speech: '이제 연락처예요. 집 주소와 전화번호, 그리고 비상 연락처까지 전부 필수예요.', route, title: '4. 연락처', subtitle: '집 주소 · 전화 · 비상 연락처 (전부 필수)', flag: '📞', rightTitle: '3 / 6', rightText: '집 주소 · 연락 주소 · 전화번호\n비상 연락처 이름 · 주소 · 전화 · 관계' },
    en: { id: 'contact', speech: 'Now contact information. Home address, phone, and an emergency contact, all required.', route, title: '4. Contact information', subtitle: 'Address · phone · emergency contact (all required)', flag: '📞', rightTitle: '3 / 6', rightText: 'Home address · contact address · phone\nemergency name · address · phone · relation' },
  }},
  { type: 'type', field: 'homeAddress', value: '123 SAMPLE-RO, JONGNO-GU, SEOUL', text: T(
    { label: '집 주소', speech: { tip: '지금 사는 집 주소를 영어로 써요.', mistake: '한글로 쓰면 안 돼요. 안내문대로 모두 영어로요. 영문 주소는 도로명 주소 영문 변환으로 찾으면 쉬워요.' },
      tip: '집 주소를 **영어로**', mistake: '한글 주소는 안 됩니다. 영문 변환해서 쓰세요.', bad: '서울 종로구 …', good: '123 SAMPLE-RO, JONGNO-GU, SEOUL' },
    { label: 'Permanent address', speech: { tip: 'Your home address, in English.', mistake: 'Everything must be in English, including the address.' },
      tip: 'Home address **in English**', mistake: 'English only.', bad: 'local script', good: 'English address' }) },
  { type: 'type', field: 'contactAddress', value: '123 SAMPLE-RO, JONGNO-GU, SEOUL', noPause: true, text: T(
    { label: '연락 주소', speech: { tip: '연락 주소는 집이랑 같으면 똑같이 쓰면 돼요.' }, tip: '집과 같으면 **같은 주소**' },
    { label: 'Contact address', speech: { tip: 'Contact address: the same, if it is your home.' }, tip: '**Same** if it is your home' }) },
  { type: 'type', field: 'phone', value: '821012345678', noPause: true, text: T(
    { label: '전화번호', speech: { tip: '전화번호는 국가번호 팔십이를 앞에 붙이고, 맨 앞 영은 빼고 쓰면 확실해요.' }, tip: '**82** + 맨 앞 0 빼고' },
    { label: 'Telephone', speech: { tip: 'Phone number. Adding your country code makes it clear.' }, tip: 'With your **country code**' }) },
  { type: 'type', field: 'emName', value: 'HONG GILSOON', text: T(
    { label: '비상 연락처', speech: { tip: '비상 연락처예요. 같이 여행 가지 않는 가족이나 지인 이름을 영어로 써요.', mistake: '같이 베트남에 가는 사람을 쓰면 비상시에 연락이 안 돼요. 한국에 남아 있는 사람으로 쓰세요.' },
      tip: '같이 **안 가는** 가족·지인', mistake: '동행자는 비상 연락처로 의미가 없어요.', bad: '같이 가는 일행', good: '한국에 있는 가족' },
    { label: 'Emergency contact', speech: { tip: 'Emergency contact: someone who is not travelling with you, name in English.', mistake: 'Not someone on the same trip. Pick someone staying at home.' },
      tip: 'Someone **not travelling** with you', mistake: 'A travel companion is no use in an emergency.', bad: 'your travel companion', good: 'family at home' }) },
  { type: 'type', field: 'emAddress', value: '123 SAMPLE-RO, JONGNO-GU, SEOUL', noPause: true, text: T(
    { label: '비상 연락처 주소', speech: { tip: '그 사람이 사는 주소예요.' }, tip: '그 사람의 **주소**' },
    { label: 'Their address', speech: { tip: 'Where that person lives.' }, tip: 'Their **address**' }) },
  { type: 'type', field: 'emPhone', value: '821087654321', noPause: true, text: T(
    { label: '비상 연락처 전화', speech: { tip: '그 사람 전화번호.' }, tip: '그 사람의 **전화번호**' },
    { label: 'Their phone', speech: { tip: 'Their phone number.' }, tip: 'Their **phone**' }) },
  { type: 'type', field: 'emRelation', value: 'SISTER', text: T(
    { label: '관계', speech: { tip: '나와의 관계예요. 언니나 누나는 시스터, 어머니는 마더, 이렇게 영어로요.' }, tip: '관계를 **영어로** (SISTER, MOTHER…)' },
    { label: 'Relationship', speech: { tip: 'How they are related to you, in English: sister, mother, friend.' }, tip: 'In **English**: SISTER, MOTHER…' }) },
  { type: 'manual', field: 'occupation', tipHold: 2600, text: T(
    { label: '5. 직업 (선택)', speech: { tip: '다섯 번째 직업 칸은 빨간 별이 없는 선택 항목이에요. 비워도 다음으로 넘어가요. 쓰신다면 영어로요.' }, tip: '빨간 별 없음 = **선택**. 비워도 됩니다' },
    { label: '5. Occupation (optional)', speech: { tip: 'Section five, occupation, has no red stars, so it is optional. You can leave it blank.' }, tip: 'No red star = **optional**' }) },

  // ---------- 6. TRIP ----------
  { type: 'card', hold: 2600, card: {
    ko: { id: 'trip', speech: '이제 여행 정보예요. 항공권이랑 숙소 예약 확인서를 옆에 켜 두세요.', route, title: '6. 여행 정보', subtitle: '항공권 · 숙소 예약 확인서를 옆에 두고', flag: '✈️', rightTitle: '4 / 6', rightText: '목적 · 입국일 · 체류 일수\n숙소 주소 · 시/성 · 동 · 입국/출국 공항' },
    en: { id: 'trip', speech: 'Now the trip. Keep your flight and hotel bookings open.', route, title: '6. Information about the trip', subtitle: 'Flight and hotel bookings next to you', flag: '✈️', rightTitle: '4 / 6', rightText: 'Purpose · entry date · length of stay\naddress · province · ward · entry/exit gate' },
  }},
  { type: 'pick', field: 'purpose', hl: 'purposeBox', value: 'Tourist', pick: '^Tourist', text: T(
    { label: '입국 목적', speech: { tip: '여행이면 투어리스트를 골라요.', mistake: '관광 비자로 일을 하면 안 돼요. 출장이나 취업이면 목적을 사실대로 고르세요.' },
      tip: '여행 = **Tourist**', mistake: '출장·취업이면 **사실대로** 고르세요.', bad: '출장인데 Tourist', good: '실제 목적 그대로' },
    { label: 'Purpose of entry', speech: { tip: 'For a holiday, pick tourist.', mistake: 'You cannot work on a tourist visa. For business or work, pick the real purpose.' },
      tip: 'Holiday = **Tourist**', mistake: 'Business or work? **Pick the real purpose**.', bad: 'Tourist for a work trip', good: 'the real purpose' }) },
  { type: 'type', field: 'entryDate', hl: 'entryDateBox', value: () => day(ENTRY), press: DATE, text: T(
    { label: '입국 예정일', speech: { tip: '베트남에 도착하는 날이에요. 위에서 쓴 비자 시작일과 맞추세요.', mistake: '밤 비행기는 도착이 다음 날일 수 있어요. 출발일이 아니라 베트남 현지 도착 날짜예요.' },
      tip: '베트남 **도착** 날짜', mistake: '밤 비행기는 **도착이 다음 날**일 수 있어요.', bad: '한국 출발일', good: '베트남 도착일' },
    { label: 'Intended date of entry', speech: { tip: 'The day you arrive in Vietnam. Match the visa start date above.', mistake: 'Overnight flights can land the next day. Use the local arrival date.' },
      tip: 'Your **arrival** date', mistake: 'Overnight flights **land the next day**.', bad: 'departure date', good: 'arrival date in Vietnam' }) },
  { type: 'type', field: 'stay', value: String(STAY), noPause: true, text: T(
    { label: '체류 일수', speech: { tip: '베트남에 머무는 날 수예요. 숫자만 써요.' }, tip: '머무는 **날 수**, 숫자만' },
    { label: 'Length of stay', speech: { tip: 'How many days you will stay, as a number.' }, tip: 'Number of **days**' }) },
  { type: 'type', field: 'vnAddress', hl: 'vnAddressBox', value: '123 EXAMPLE STREET, HAI CHAU', press: 'Tab', text: T(
    { label: '베트남 숙소 주소', speech: { tip: '베트남에서 묵는 곳 주소예요. 예약 확인서의 영문 주소에서 번지랑 거리 이름을 써요. 시랑 동은 바로 옆 칸에서 골라요.', mistake: '호텔 이름만 쓰면 부족할 수 있어요. 번지랑 거리까지 쓰세요.' },
      tip: '예약서의 **번지 · 거리** (영문)', mistake: '호텔 이름만 말고 **번지·거리까지**.', bad: 'SAMPLE HOTEL', good: '123 EXAMPLE STREET, HAI CHAU' },
    { label: 'Address in Viet Nam', speech: { tip: 'Where you stay in Vietnam: the street number and street from your booking. Province and ward come in the next boxes.', mistake: 'A hotel name alone may not be enough. Add the number and street.' },
      tip: 'Number and street **from your booking**', mistake: 'Not just the hotel name.', bad: 'SAMPLE HOTEL', good: '123 EXAMPLE STREET, HAI CHAU' }) },
  { type: 'pick', field: 'province', hl: 'provinceBox', search: 'DA NANG', pick: '^DA NANG', text: T(
    { label: '시 / 성', speech: { tip: '숙소가 있는 시나 성이에요. 다낭이면 다낭 시티.', mistake: '베트남은 이천이십오년에 행정구역이 합쳐져서 목록이 서른네 개뿐이에요. 호이안은 이제 다낭 시티 안에 있어요. 예약서의 옛 지명이 목록에 없으면 이렇게 합쳐진 이름을 고르세요.' },
      tip: '다낭 = **DA NANG City**', mistake: '2025년 행정구역 통합 → 목록 **34곳**. 호이안도 이제 **DA NANG City** 안.', bad: '옛 지명 찾기', good: '통합된 새 이름' },
    { label: 'Province / city', speech: { tip: 'The province or city of your stay. Da Nang city here.', mistake: 'Vietnam merged its provinces, so the list has only thirty four. Hoi An is now inside Da Nang city. If an old name is missing, pick the merged one.' },
      tip: 'Da Nang = **DA NANG City**', mistake: 'Merged provinces: **34** left. Hoi An is now in **DA NANG City**.', bad: 'old province name', good: 'merged new name' }) },
  { type: 'pick', field: 'ward', hl: 'wardBox', search: 'HAI CHAU', pick: '^HAI CHAU WARD', noPause: true, text: T(
    { label: '동 / 면', speech: { tip: '시를 고르면 그 안의 동, 면 목록이 나와요. 이름 일부를 치면 찾기 쉬워요.' }, tip: '이름 일부를 쳐서 **검색**' },
    { label: 'Ward / commune', speech: { tip: 'Once the city is set, its wards and communes appear. Type part of the name to find it.' }, tip: 'Type part of the name' }) },
  { type: 'pick', field: 'gateIn', hl: 'gateInBox', search: 'DA NANG', pick: '^Da Nang International Airport', text: T(
    { label: '입국 지점', speech: { tip: '베트남에 처음 내리는 공항이에요. 다낭이면 다낭 인터내셔널 에어포트.', mistake: '목록에 같은 도시 이름으로 항구랑 공항이 같이 나와요. 비행기면 에어포트를 고르세요. 공식 안내대로 전자비자는 이 목록에 있는 지점으로만 드나들 수 있어요.' },
      tip: '처음 **내리는 공항**', mistake: '같은 이름의 **Seaport**(항구)와 헷갈리지 마세요.', bad: 'Da Nang Seaport', good: 'Da Nang International Airport' },
    { label: 'Border gate of entry', speech: { tip: 'The airport where you first land in Vietnam.', mistake: 'The list has seaports with the same city names. Flying? Pick the airport. An e-Visa only works at the gates on this list.' },
      tip: 'Where you **first land**', mistake: 'Do not pick the **Seaport** with the same name.', bad: 'Da Nang Seaport', good: 'Da Nang International Airport' }) },
  { type: 'pick', field: 'gateOut', hl: 'gateOutBox', search: 'DA NANG', pick: '^Da Nang International Airport', noPause: true, text: T(
    { label: '출국 지점', speech: { tip: '나가는 공항도 골라요. 같은 공항으로 나가면 똑같이.' }, tip: '나가는 공항 (필수)' },
    { label: 'Border gate of exit', speech: { tip: 'And the airport you leave from. The same one, if you fly home from there.' }, tip: 'Exit airport (required)' }) },
  { type: 'check', field: 'residence', noPause: true, text: T(
    { label: '거주 신고 약속', speech: { tip: '베트남 법에 따라 체류 신고를 하겠다는 약속이에요. 체크해요. 호텔에 묵으면 보통 호텔이 여권을 보고 처리해요.' }, tip: '체류 신고 약속 **체크**' },
    { label: 'Temporary residence', speech: { tip: 'A promise to declare your stay as Vietnamese law requires. Tick it.' }, tip: '**Tick** the commitment' }) },
  { type: 'manual', field: 'yesNo2', tipHold: 2600, text: T(
    { label: '예/아니요 질문', speech: { tip: '아래 질문들도 기본이 노예요. 베트남에서 연락할 기관이나 사람, 최근 일 년 안에 베트남 방문, 베트남에 사는 친척이에요. 해당되면 예스로 바꾸고 칸을 채우세요.' }, tip: '기본 **No**. 해당되면 Yes + 내용' },
    { label: 'More yes / no', speech: { tip: 'These default to no as well: a contact in Vietnam, a visit in the last year, relatives living there. If one applies, switch to yes and fill it in.' }, tip: 'Default **No**. Yes if it applies' }) },
  { type: 'manual', field: 'optional', tipHold: 2400, text: T(
    { label: '7·8. 선택 항목', speech: { tip: '일곱 번째는 같은 여권에 함께 올라간 열네 살 미만 아이가 있을 때만, 여덟 번째 여행 경비와 보험은 선택 항목이에요.' }, tip: '7 동반 아동 · 8 경비/보험 = **해당 시·선택**' },
    { label: '7 · 8. Optional', speech: { tip: 'Section seven is only for children under fourteen on the same passport, and section eight, expenses and insurance, is optional.' }, tip: '7 children · 8 expenses = **if any / optional**' }) },

  // ---------- DECLARATION + STOP ----------
  { type: 'check', field: 'declare', tipHold: 2600, text: T(
    { label: '서약', speech: { tip: '마지막 서약이에요. 입력한 내용이 사실이고, 거절돼도 수수료는 돌려받지 못한다는 걸 안다는 내용이에요. 체크해야 넥스트가 눌려요.', mistake: '체크하기 전에 위로 올라가서 이름, 생년월일, 여권번호를 한 번 더 보세요. 거절되면 수수료는 환불되지 않는다고 공식 사이트에 나와 있어요.' },
      tip: '체크해야 **Next 활성**', mistake: '체크 전에 이름·생일·여권번호 **한 번 더**. 거절돼도 **환불 없음**.', bad: '확인 없이 체크', good: '한 번 더 보고 체크' },
    { label: 'Declaration', speech: { tip: 'The final declaration: your answers are true, and the fee is not refunded if the visa is denied. Next only works once it is ticked.', mistake: 'Before ticking, scroll up and re-check your name, birth date and passport number. The official site says the fee is not refunded if the application is denied.' },
      tip: 'Ticking it **unlocks Next**', mistake: 'Re-check name, birth date, passport no. **No refund** if denied.', bad: 'ticking without checking', good: 'check once more, then tick' }) },
  { type: 'stop', field: 'next', tipHold: 3400, text: T(
    { label: '다음 → 확인 → 결제', speech: { tip: '신청서가 다 채워졌어요. 이 넥스트를 누르면 2단계 신청서 확인, 그다음 3단계 결제로 넘어가요. 그런데 맨 위 사진 두 장을 올려야만 넘어가요. 영상에서는 사진을 올리지 않으니까 오늘은 여기서 멈출게요. 여기서부터는 본인 사진과 여권 사진면을 올리고 넥스트를 누르시면 돼요.', mistake: '사진을 빼먹으면 넥스트를 눌러도 사진을 넣으라는 빨간 글씨가 뜨고 안 넘어가요. 결제 화면에서는 금액을 꼭 보세요. 공식 사이트 첫 화면에 나온 금액보다 훨씬 비싸면 공식 사이트가 아니에요.' },
      tip: '사진 2장 올린 뒤 **Next** → 확인 → 결제', mistake: '사진이 없으면 **Next에서 멈춥니다**. 결제 금액은 공식 첫 화면 금액과 비교.', bad: '사진 없이 Next', good: '사진 2장 → Next' },
    { label: 'Next → review → payment', speech: { tip: 'The form is filled in. Next takes you to step two, review, then step three, payment. But it only moves on once the two images at the top are uploaded. I am not uploading photos on camera, so I stop here. From here, upload your own photo and passport page, then press next.', mistake: 'Without the photos, next just shows red messages asking for them. On the payment page, check the amount against the fee on the official home page. Much more means you are not on the official site.' },
      tip: 'Upload both images, then **Next** → review → pay', mistake: 'No photos = **Next stops you**. Compare the amount with the official home page.', bad: 'Next without photos', good: 'two images, then Next' }) },

  // ---------- OUTRO ----------
  { type: 'card', hold: 5000, card: {
    ko: { id: 'outro', speech: '여기까지가 신청서 작성이에요. 사진 두 장을 올리고 넥스트를 누르면 확인 화면과 결제가 나와요. 결제는 꼭 공식 사이트, 이비자 점 거브 점 브이엔에서만 하세요. 결과는 이메일이나 공식 사이트 조회 메뉴에서 받을 수 있어요. 승인되면 전자비자를 출력하거나 휴대폰에 저장해 두세요. 설명란에 공식 링크 있습니다.',
          route, title: '끝. **사진 올리고, 결제는 공식 사이트에서만**', subtitle: '공식: evisa.gov.vn · 결과는 이메일 또는 사이트 조회(Search)',
          meta: [{ k: '설명란 1줄', v: '공식 사이트' }, { k: '설명란 2줄', v: 'eSIM' }, { k: '설명란 3줄', v: '공항 이동' }], stamp: '신청서\n작성\n완료', flag: '🇻🇳',
          rightTitle: '다음 영상', rightText: '', next: ['📱 해외 eSIM 5분 개통', '🚕 공항에서 시내까지 그랩', '🔔 서식 바뀌면 최신판 알림'], brand: '▶ 따라하면 끝 · 입국신고서·비자' },
    en: { id: 'outro', speech: 'That is the whole application form. Upload your two images, press next, and you get the review and payment pages. Pay only on the official site, e visa dot gov dot v n. The result comes by email, or you can look it up on the site. Once approved, print the e-Visa or keep it on your phone. The official link is in the description.',
          route, title: 'Done. **Upload, then pay on the official site only**', subtitle: 'Official: evisa.gov.vn · result by email or the site\'s Search page',
          meta: [{ k: 'LINE 1', v: 'Official site' }, { k: 'LINE 2', v: 'eSIM' }, { k: 'LINE 3', v: 'Transfer' }], stamp: 'FORM\nFILLED\nIN', flag: '🇻🇳',
          rightTitle: 'Up next', rightText: '', next: ['📱 Travel eSIM in 5 min', '🚕 Airport to city with Grab', '🔔 Subscribe for updates'], brand: '▶ Copy My Screen' },
  }},
];

module.exports = { live, steps };
