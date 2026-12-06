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

// Kept short on purpose (target ≈ 8 minutes): one step per group of boxes (`also`), pauses only where Koreans slip up.
const steps = (route) => [
  { type: 'card', hold: 4000, card: {
    ko: { id: 'intro', hook: '베트남 전자비자 신청서, 공식 사이트 실제 화면 그대로 따라 하면 끝나요.', speech: '오늘은 베트남 이민국 공식 사이트 실제 화면으로 신청서를 같이 채워 볼게요. 저희는 공식 기관이 아니라 사용법을 안내하는 채널이에요.',
          route, title: '베트남 e-Visa,\n**실제 화면 따라 하면 끝**', subtitle: '이민국 공식 사이트 실제 화면',
          meta: [{ k: '소요', v: '15분' }, { k: '비용', v: '$25 / $50' }, { k: '기준', v: '26.12.6 공식' }, { k: '화면', v: '실제 사이트' }], stamp: '따라\n하면\n끝', flag: '🇻🇳',
          rightTitle: 'e-Visa', rightText: '준비물: 여권 · 얼굴 사진(4x6) · 여권 사진면 이미지\n이메일 · 숙소 주소 · 공식 주소 evisa.gov.vn', brand: '▶ 따라하면 끝 · 입국신고서·비자' },
    en: { id: 'intro', hook: 'Fill in your Vietnam e-Visa application on the real official site, screen by screen.', speech: 'Today we fill in the application on the real Vietnam Immigration Department website. We are not affiliated with the government; we just show you how to use the official site.',
          route, title: 'Vietnam e-Visa,\n**the real site, step by step**', subtitle: 'The official immigration site',
          meta: [{ k: 'TIME', v: '15 min' }, { k: 'FEE', v: '$25 / $50' }, { k: 'AS OF', v: '6 Dec 2026' }, { k: 'SCREEN', v: 'Real site' }], stamp: 'COPY\nMY\nSCREEN', flag: '🇻🇳',
          rightTitle: 'e-Visa', rightText: 'Need: passport · 4x6 photo · passport page image\nemail · address in Vietnam · official site evisa.gov.vn', brand: '▶ Copy My Screen · Arrival Cards & Visas' },
  }},

  // ---------- HOME + NOTE ----------
  { type: 'click', field: 'applyNow', tipHold: 2200, text: T(
    { label: '공식 사이트 · 신청 시작', speech: { tip: '주소가 이비자 점 거브 점 브이엔인지 보고, 어플라이 나우.', mistake: '비슷한 대행 사이트가 많아요. 수수료는 이천이십육년 십이월 공식 기준 단수 이십오, 복수 오십 달러예요.' },
      tip: '**evisa.gov.vn** 확인 → **Apply now**', mistake: '대행 사이트 주의. 공식 수수료 (2026.12 기준) 단수 **USD 25** · 복수 **USD 50**.', bad: 'vietnam-evisa-○○○.com (대행)', good: 'evisa.gov.vn' },
    { label: 'Official site · start', speech: { tip: 'Check the address is e visa dot gov dot v n, then apply now.', mistake: 'Look-alike agency sites charge more. The official fee in December twenty twenty six: twenty five dollars single, fifty multiple.' },
      tip: 'Check **evisa.gov.vn** → **Apply now**', mistake: 'Beware agency sites. Official fee (Dec 2026): **USD 25** single · **USD 50** multiple.', bad: 'vietnam-evisa-something.com', good: 'evisa.gov.vn' }) },
  { type: 'check', field: 'note1', also: [{ field: 'note2', check: true }], noPause: true, text: T(
    { label: '안내문 확인', speech: { tip: '안내문이에요. 영어로, 사실대로 쓰라는 내용이에요. 두 칸 다 체크.' }, tip: '**영어로 · 사실대로**. 두 칸 체크' },
    { label: 'Instructions', speech: { tip: 'The instructions: answer in English, truthfully. Tick both boxes.' }, tip: '**In English, truthfully**. Tick both' }) },
  { type: 'next', field: 'noteNext', waitUrl: '/e-visa/foreigners', text: T(
    { label: '다음', speech: { tip: '넥스트.' }, tip: '**Next**' },
    { label: 'Next', speech: { tip: 'Next.' }, tip: '**Next**' }) },

  // ---------- PHOTOS (never uploaded on camera) ----------
  { type: 'manual', field: 'photo', hl: 'photoRules', tipHold: 3000, text: T(
    { label: '사진 두 장', speech: { tip: '맨 위는 얼굴 사진과 여권 사진면이에요. 여기는 본인 사진을 올리면 돼요. 영상에서는 올리지 않아요.', mistake: '얼굴 사진은 사 곱하기 육, 이 메가 미만, 흰 배경, 모자와 안경 없이. 여권은 모서리가 잘리면 안 돼요.' },
      tip: '얼굴 사진 + 여권 사진면 (영상에선 업로드 안 함)', mistake: '**4x6cm**, jpg, **2MB 미만**, 흰 배경·모자/안경 없이. 여권은 **모서리 잘림 없이**.', bad: '안경 쓴 셀카', good: '흰 배경 정면 사진' },
    { label: 'Two images', speech: { tip: 'First, a portrait and your passport data page. Upload your own here; I will not upload any on camera.', mistake: 'Portrait: four by six, under two megabytes, white background, no hat or glasses. Passport page: no corners cut off.' },
      tip: 'Portrait + passport page (not uploaded on camera)', mistake: '**4x6 cm**, jpg, **under 2 MB**, white background, no hat/glasses. Passport: **no corners cut**.', bad: 'selfie with glasses', good: 'straight, plain white background' }) },

  // ---------- 1. PERSONAL ----------
  { type: 'card', hold: 2000, card: {
    ko: { id: 'personal', speech: '개인 정보예요. 여권을 펴 놓으세요.', route, title: '1. 개인 정보', subtitle: '여권을 펴 놓고 그대로', flag: '🛂', rightTitle: '1 / 4', rightText: '이름 · 생년월일 · 성별 · 국적\n이메일 · 종교 · 출생지' },
    en: { id: 'personal', speech: 'Personal information. Keep your passport open.', route, title: '1. Personal information', subtitle: 'Copy it from your passport', flag: '🛂', rightTitle: '1 / 4', rightText: 'Name · birth date · sex · nationality\nemail · religion · birthplace' },
  }},
  { type: 'type', field: 'surname', value: 'HONG', also: [{ field: 'givenName', value: 'GILDONG' }], text: T(
    { label: '성 · 이름', speech: { tip: '왼쪽이 성, 오른쪽이 이름이에요. 홍, 길동.', mistake: '성과 이름 칸을 바꿔 쓰는 실수가 제일 많아요. 서네임이 성이에요. 철자는 여권 그대로.' },
      tip: 'Surname = **성**, Given name = **이름**', mistake: '성·이름 칸을 **바꿔 쓰는** 실수가 가장 흔합니다.', bad: 'Surname: GILDONG', good: 'Surname: HONG' },
    { label: 'Surname · given name', speech: { tip: 'Surname on the left, given names on the right.', mistake: 'Swapping the two boxes is the most common slip. Spell them exactly as in the passport.' },
      tip: 'Surname = **family name**, then given names', mistake: 'Swapping surname and given name is the most common slip.', bad: 'Surname: GILDONG', good: 'Surname: HONG' }) },
  { type: 'type', field: 'dob', hl: 'dobBox', value: '15/05/1990', press: DATE, noPause: true, text: T(
    { label: '생년월일', speech: { tip: '생년월일은 일, 월, 년 순서로 쳐요.' }, tip: '**일 / 월 / 년**' },
    { label: 'Date of birth', speech: { tip: 'Date of birth: day, month, year.' }, tip: '**Day / month / year**' }) },
  { type: 'pick', field: 'sex', hl: 'sexBox', value: 'Male', pick: '^Male$', noPause: true, text: T(
    { label: '성별', speech: { tip: '성별.' }, tip: '여권대로' },
    { label: 'Sex', speech: { tip: 'Sex.' }, tip: 'As in your passport' }) },
  { type: 'pick', field: 'nationality', hl: 'nationalityBox', search: 'KOREA', pick: '^Korea \\(South\\)', text: T(
    { label: '국적', speech: { tip: '국적은 코리아를 치고, 코리아 사우스.', mistake: '바로 아래 데모크라틱 피플스 리퍼블릭은 북한이에요.' },
      tip: 'KOREA 입력 → **Korea (South)**', mistake: '아래 **Democratic Peoples Republic**은 북한입니다.', bad: 'Korea Democratic Peoples Republic of', good: 'Korea (South)' },
    { label: 'Nationality', speech: { tip: 'Type a few letters and pick your passport country.', mistake: 'Watch look-alikes: North Korea sits right under South Korea.' },
      tip: 'Type, then pick **your passport country**', mistake: 'North Korea sits right under Korea (South).', bad: 'Korea Democratic Peoples Republic of', good: 'Korea (South)' }) },
  { type: 'type', field: 'email', value: 'sample.traveller@example.com', also: [{ field: 'confirmEmail', value: 'sample.traveller@example.com' }], noPause: true, text: T(
    { label: '이메일', speech: { tip: '결과 받을 이메일을 두 번 써요. 계정이 필요 없으면 옆 체크는 풀어도 돼요.' }, tip: '이메일 **두 번**. 계정 필요 없으면 체크 해제 가능' },
    { label: 'Email', speech: { tip: 'Your email, twice. Untick the box next to it if you do not want an account.' }, tip: 'Email **twice**. Untick the box if you want no account' }) },
  { type: 'type', field: 'religion', value: 'NONE', also: [{ field: 'placeOfBirth', value: 'SEOUL' }], noPause: true, text: T(
    { label: '종교 · 출생지', speech: { tip: '종교와 출생지는 필수예요. 종교가 없으면 논, 출생지는 도시를 영어로.' }, tip: '필수. 종교 없으면 **NONE**, 출생 **도시**' },
    { label: 'Religion · birthplace', speech: { tip: 'Religion and place of birth are required. None if you have none, and your birth city.' }, tip: 'Required: **NONE** if none, birth **city**' }) },
  { type: 'manual', field: 'yesNo1', tipHold: 2400, text: T(
    { label: '예/아니요 질문', speech: { tip: '이런 예, 아니요 질문은 아래에도 있어요. 기본이 노, 해당되면 사실대로 예스.' }, tip: '기본 **No**. 해당되면 사실대로 Yes' },
    { label: 'Yes / no questions', speech: { tip: 'There are more yes or no questions below. They default to no; answer yes truthfully if one applies.' }, tip: 'Default **No**. Yes, truthfully, if it applies' }) },

  // ---------- 2. VISA + 3. PASSPORT ----------
  { type: 'card', hold: 2000, card: {
    ko: { id: 'requested', speech: '비자 기간과 여권 정보예요.', route, title: '2. 비자 · 3. 여권', subtitle: '항공권 날짜와 여권을 옆에', flag: '📅', rightTitle: '2 / 4', rightText: '단수/복수 · 유효 기간\n여권번호 · 종류 · 발급일 · 만료일' },
    en: { id: 'requested', speech: 'Visa dates and your passport.', route, title: '2. Visa · 3. Passport', subtitle: 'Flight dates and passport next to you', flag: '📅', rightTitle: '2 / 4', rightText: 'Single/multiple · valid dates\nnumber · type · issue · expiry' },
  }},
  { type: 'click', field: 'single', hl: 'entryType', noPause: true, text: T(
    { label: '단수 / 복수', speech: { tip: '한 번 들어가면 단수, 나갔다 다시 들어오면 복수예요.' }, tip: '한 번 **Single** · 재입국 **Multiple**' },
    { label: 'Single / multiple', speech: { tip: 'Single for one entry; multiple if you leave and come back.' }, tip: 'One entry **Single** · re-entry **Multiple**' }) },
  { type: 'type', field: 'validFrom', hl: 'validFromBox', value: () => day(ENTRY), press: DATE, also: [{ field: 'validTo', value: () => day(VALID_TO), press: DATE }], noPause: true, text: T(
    { label: '비자 기간', speech: { tip: '시작일은 도착하는 날, 종료일은 최대 구십 일, 출국일보다 하루 이틀 여유 있게.' }, tip: '시작 = **도착일**, 종료 = 최대 90일 + 여유' },
    { label: 'Visa dates', speech: { tip: 'Start on the day you land; end up to ninety days later, with a day or two spare.' }, tip: 'From **arrival day**, to max 90 days + spare' }) },
  { type: 'type', field: 'passport', value: 'M12345678', noPause: true, text: T(
    { label: '여권번호', speech: { tip: '여권번호, 띄어쓰기 없이. 영과 오를 조심하세요.' }, tip: '**띄어쓰기 없이**, 0과 O 주의' },
    { label: 'Passport number', speech: { tip: 'Passport number, no spaces. Watch zero and O.' }, tip: '**No spaces**, 0 vs O' }) },
  { type: 'pick', field: 'passportType', hl: 'passportTypeBox', value: 'Ordinary passport', pick: '^Ordinary passport', noPause: true, text: T(
    { label: '여권 종류', speech: { tip: '일반 여권.' }, tip: '**Ordinary passport**' },
    { label: 'Passport type', speech: { tip: 'Ordinary passport.' }, tip: '**Ordinary passport**' }) },
  { type: 'type', field: 'issueDate', hl: 'issueDateBox', value: '01/01/2022', press: DATE, also: [{ field: 'expiry', value: '31/12/2031', press: DATE }], noPause: true, text: T(
    { label: '발급일 · 만료일', speech: { tip: '발급일, 그 옆이 만료일이에요. 순서 바꾸지 마세요.' }, tip: '왼쪽 **발급일**, 오른쪽 **만료일**' },
    { label: 'Issue · expiry', speech: { tip: 'Issue date, then the expiry date next to it. Do not swap them.' }, tip: '**Issue** left, **expiry** right' }) },

  // ---------- 4. CONTACT ----------
  { type: 'card', hold: 2000, card: {
    ko: { id: 'contact', speech: '연락처예요. 전부 필수, 모두 영어로요.', route, title: '4. 연락처', subtitle: '전부 필수 · 영어로', flag: '📞', rightTitle: '3 / 4', rightText: '집 주소 · 전화번호\n비상 연락처 (같이 안 가는 사람)' },
    en: { id: 'contact', speech: 'Contact details. All required, all in English.', route, title: '4. Contact information', subtitle: 'All required · in English', flag: '📞', rightTitle: '3 / 4', rightText: 'Home address · phone\nemergency contact (not travelling)' },
  }},
  { type: 'type', field: 'homeAddress', value: '123 SAMPLE-RO, JONGNO-GU, SEOUL', also: [{ field: 'contactAddress', value: '123 SAMPLE-RO, JONGNO-GU, SEOUL' }, { field: 'phone', value: '821012345678' }], noPause: true, text: T(
    { label: '집 주소 · 전화', speech: { tip: '집 주소를 영어로, 연락 주소도 같게. 전화는 팔십이를 붙이고 앞 영은 빼요.' }, tip: '주소 **영어로** · 전화 **82** + 0 빼고' },
    { label: 'Address · phone', speech: { tip: 'Home address in English, the same for contact, and your phone with the country code.' }, tip: 'Address **in English** · phone with **country code**' }) },
  { type: 'type', field: 'emName', value: 'HONG GILSOON', also: [{ field: 'emAddress', value: '123 SAMPLE-RO, JONGNO-GU, SEOUL' }, { field: 'emPhone', value: '821087654321' }, { field: 'emRelation', value: 'SISTER' }], noPause: true, text: T(
    { label: '비상 연락처', speech: { tip: '비상 연락처는 같이 안 가는 가족으로. 이름, 주소, 전화, 관계를 영어로.' }, tip: '같이 **안 가는** 가족 · 관계는 영어 (SISTER…)' },
    { label: 'Emergency contact', speech: { tip: 'Emergency contact: someone not on the trip. Name, address, phone and relationship, in English.' }, tip: 'Someone **not travelling** · relation in English' }) },

  // ---------- 6. TRIP ----------
  { type: 'card', hold: 2000, card: {
    ko: { id: 'trip', speech: '여행 정보예요. 직업 칸은 선택이라 넘어가요.', route, title: '6. 여행 정보', subtitle: '5번 직업은 선택 항목', flag: '✈️', rightTitle: '4 / 4', rightText: '목적 · 입국일 · 체류 일수\n숙소 주소 · 시 · 동 · 입국/출국 공항' },
    en: { id: 'trip', speech: 'The trip. Occupation above is optional, so we skip it.', route, title: '6. The trip', subtitle: 'Section 5, occupation, is optional', flag: '✈️', rightTitle: '4 / 4', rightText: 'Purpose · entry date · stay\naddress · province · ward · gates' },
  }},
  { type: 'pick', field: 'purpose', hl: 'purposeBox', value: 'Tourist', pick: '^Tourist', noPause: true, text: T(
    { label: '입국 목적', speech: { tip: '여행이면 투어리스트.' }, tip: '여행 = **Tourist**' },
    { label: 'Purpose', speech: { tip: 'Tourist for a holiday.' }, tip: 'Holiday = **Tourist**' }) },
  { type: 'type', field: 'entryDate', hl: 'entryDateBox', value: () => day(ENTRY), press: DATE, also: [{ field: 'stay', value: String(STAY) }], noPause: true, text: T(
    { label: '입국일 · 체류 일수', speech: { tip: '베트남 도착 날짜, 그리고 머무는 날 수.' }, tip: '현지 **도착일** · 머무는 **날 수**' },
    { label: 'Entry date · stay', speech: { tip: 'Your arrival date in Vietnam, and how many days you stay.' }, tip: 'Local **arrival date** · **days** of stay' }) },
  { type: 'type', field: 'vnAddress', hl: 'vnAddressBox', value: '123 EXAMPLE STREET, HAI CHAU', press: 'Tab', noPause: true, text: T(
    { label: '숙소 주소', speech: { tip: '숙소 주소는 예약서의 번지와 거리 이름으로.' }, tip: '예약서의 **번지 · 거리**' },
    { label: 'Address in Viet Nam', speech: { tip: 'Your stay: the number and street from the booking.' }, tip: '**Number and street** from the booking' }) },
  { type: 'pick', field: 'province', hl: 'provinceBox', search: 'DA NANG', pick: '^DA NANG', text: T(
    { label: '시 / 성', speech: { tip: '다낭이면 다낭 시티.', mistake: '행정구역이 합쳐져서 목록이 서른네 개예요. 호이안도 이제 다낭 시티 안이에요.' },
      tip: '다낭 = **DA NANG City**', mistake: '행정구역 통합 → 목록 **34곳**. 호이안도 이제 **DA NANG City** 안.', bad: '옛 지명 찾기', good: '통합된 새 이름' },
    { label: 'Province / city', speech: { tip: 'Da Nang city here.', mistake: 'Provinces were merged; only thirty four are left. Hoi An is now inside Da Nang city.' },
      tip: 'Da Nang = **DA NANG City**', mistake: 'Merged provinces: **34** left. Hoi An is now in **DA NANG City**.', bad: 'old province name', good: 'merged new name' }) },
  { type: 'pick', field: 'ward', hl: 'wardBox', search: 'HAI CHAU', pick: '^HAI CHAU WARD', noPause: true, text: T(
    { label: '동 / 면', speech: { tip: '동은 이름 일부를 쳐서 찾아요.' }, tip: '이름 일부로 **검색**' },
    { label: 'Ward', speech: { tip: 'Type part of the ward name.' }, tip: 'Type part of the name' }) },
  { type: 'pick', field: 'gateIn', hl: 'gateInBox', search: 'DA NANG', pick: '^Da Nang International Airport', text: T(
    { label: '입국 지점', speech: { tip: '처음 내리는 공항이에요.', mistake: '같은 이름의 항구, 씨포트가 같이 떠요. 비행기면 에어포트를 고르세요.' },
      tip: '처음 **내리는 공항**', mistake: '같은 이름의 **Seaport**(항구)와 헷갈리지 마세요.', bad: 'Da Nang Seaport', good: 'Da Nang International Airport' },
    { label: 'Entry gate', speech: { tip: 'The airport where you first land.', mistake: 'A seaport with the same name is listed too. Flying? Pick the airport.' },
      tip: 'Where you **first land**', mistake: 'Not the **Seaport** with the same name.', bad: 'Da Nang Seaport', good: 'Da Nang International Airport' }) },
  { type: 'pick', field: 'gateOut', hl: 'gateOutBox', search: 'DA NANG', pick: '^Da Nang International Airport', noPause: true, text: T(
    { label: '출국 지점', speech: { tip: '나가는 공항도요.' }, tip: '나가는 공항' },
    { label: 'Exit gate', speech: { tip: 'And the airport you leave from.' }, tip: 'Exit airport' }) },
  { type: 'check', field: 'residence', noPause: true, text: T(
    { label: '체류 신고 약속', speech: { tip: '체류 신고 약속에 체크.' }, tip: '**체크**' },
    { label: 'Temporary residence', speech: { tip: 'Tick the residence commitment.' }, tip: '**Tick**' }) },

  // ---------- DECLARATION + STOP ----------
  { type: 'check', field: 'declare', text: T(
    { label: '서약', speech: { tip: '마지막 서약에 체크해야 넥스트가 눌려요.', mistake: '체크 전에 이름과 여권번호를 다시 보세요. 거절되면 수수료는 환불되지 않아요.' },
      tip: '체크해야 **Next 활성**', mistake: '이름·여권번호 **한 번 더**. 거절돼도 **환불 없음**.', bad: '확인 없이 체크', good: '한 번 더 보고 체크' },
    { label: 'Declaration', speech: { tip: 'Tick the declaration to unlock next.', mistake: 'Re-check your name and passport number first. The fee is not refunded if you are refused.' },
      tip: 'Ticking it **unlocks Next**', mistake: 'Re-check name and passport no. **No refund** if refused.', bad: 'ticking without checking', good: 'check once more, then tick' }) },
  { type: 'stop', field: 'next', tipHold: 3000, text: T(
    { label: '다음 → 확인 → 결제', speech: { tip: '넥스트를 누르면 확인, 그다음 결제예요. 사진 두 장을 올려야 넘어가서, 영상은 여기서 멈춰요.', mistake: '여기서부터는 본인 사진과 여권 사진면을 올리고 넥스트를 누르면 돼요. 결제 금액은 공식 첫 화면 금액과 비교하세요.' },
      tip: '사진 2장 올린 뒤 **Next** → 확인 → 결제', mistake: '사진이 없으면 **Next에서 멈춥니다**. 결제 금액은 공식 첫 화면과 비교.', bad: '사진 없이 Next', good: '사진 2장 → Next' },
    { label: 'Next → review → payment', speech: { tip: 'Next leads to review, then payment. It needs the two images, so the video stops here.', mistake: 'From here, upload your own photo and passport page, then press next. Compare the amount with the official home page.' },
      tip: 'Upload both images, then **Next** → review → pay', mistake: 'No photos = **Next stops you**. Compare the amount with the official home page.', bad: 'Next without photos', good: 'two images, then Next' }) },

  // ---------- OUTRO ----------
  { type: 'card', hold: 4000, card: {
    ko: { id: 'outro', speech: '여기까지가 신청서예요. 결제는 꼭 공식 사이트에서만 하세요. 결과는 이메일이나 사이트 조회로 받아요. 설명란에 공식 링크 있습니다.',
          route, title: '끝. **사진 올리고, 결제는 공식 사이트에서만**', subtitle: '공식: evisa.gov.vn · 결과는 이메일 또는 사이트 조회(Search)',
          meta: [{ k: '설명란 1줄', v: '공식 사이트' }, { k: '설명란 2줄', v: 'eSIM' }, { k: '설명란 3줄', v: '공항 이동' }], stamp: '신청서\n작성\n완료', flag: '🇻🇳',
          rightTitle: '다음 영상', rightText: '', next: ['📱 해외 eSIM 5분 개통', '🚕 공항에서 시내까지 그랩', '🔔 서식 바뀌면 최신판 알림'], brand: '▶ 따라하면 끝 · 입국신고서·비자' },
    en: { id: 'outro', speech: 'That is the application form. Pay only on the official site. The result comes by email, or look it up on the site. The official link is in the description.',
          route, title: 'Done. **Upload, then pay on the official site only**', subtitle: 'Official: evisa.gov.vn · result by email or the site\'s Search page',
          meta: [{ k: 'LINE 1', v: 'Official site' }, { k: 'LINE 2', v: 'eSIM' }, { k: 'LINE 3', v: 'Transfer' }], stamp: 'FORM\nFILLED\nIN', flag: '🇻🇳',
          rightTitle: 'Up next', rightText: '', next: ['📱 Travel eSIM in 5 min', '🚕 Airport to city with Grab', '🔔 Subscribe for updates'], brand: '▶ Copy My Screen' },
  }},
];

module.exports = { live, steps };
