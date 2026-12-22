# upload/ — 하루치 자동 제작·업로드

```
run-day.js     캘린더의 하루 → 녹화 → TTS → 합성 → 썸네일 → 메타데이터 → 예약 업로드
narration.js   서식 정의에서 대본을 뽑아 Google Cloud TTS로 클립 생성(해시 캐시)
mux.js         큐 타임라인 위치에 클립을 얹어 오디오 트랙 생성(ffmpeg)
thumbnail.js   1280×720 썸네일(국기·서식명·"무료 5분"·브랜드)
metadata.js    제목·설명(공식 링크→제휴 고지→제휴 링크→비용→챕터)·태그·예약 시각
auth.js        채널별 1회 OAuth → secrets/token-<채널>.json
upload.js      YouTube Data API v3 업로드(비공개+publishAt), 썸네일 설정
config.example.json → config.json 으로 복사해서 채움
channel.md     채널 소개문·배너·고정 댓글·제휴 신청 소개문
```

## 최초 1회 (사용자 PC, 약 30분)

1. `cd youtube-forms && npm install` (googleapis). Playwright 브라우저: `npx playwright install chromium`
2. Google Cloud 콘솔 → 프로젝트 → **YouTube Data API v3**, **Cloud Text-to-Speech API** 사용 설정
3. OAuth 클라이언트(데스크톱 앱) 생성 → JSON을 `upload/secrets/client_secret.json`으로 저장
4. TTS용 API 키 생성 → 환경변수 `GOOGLE_TTS_API_KEY` 로 설정 (파일에 쓰지 않음)
5. 채널마다 로그인 승인: `node upload/auth.js ko`, `node upload/auth.js en` (브라우저가 열림 → 허용)
6. `upload/config.example.json` → `upload/config.json` 복사, 제휴 링크·공개 시각 채우기
7. 테스트: `node upload/run-day.js --date 2027-01-23 --row 5 --dry` (업로드만 생략, TTS는 실제 호출)

## 매일

```bash
node upload/run-day.js                 # 오늘 날짜의 캘린더 행 전부
node upload/run-day.js --date 2027-02-01
```
Windows 작업 스케줄러 / macOS launchd / cron 에 아침 6시로 등록하면 그날 영상이 비공개로 올라가고
`publishHours` 에 적힌 시각에 자동 공개됩니다. 결과는 `out/days/<날짜>/log.json`.

## 알아둘 것

- 실수 TOP5·주간 뉴스 행은 아직 자동화되지 않아 "skipped" 로 기록됩니다. 쇼츠는 본편과 함께 만들어집니다.
- **서식 정의가 있어야 합니다.** `forms/<id>.js` 를 만들고 `config.json → formMap` 에 `"캘린더의 서식/주제": "<id>"` 를 추가하세요. 없는 행은 건너뜁니다.
- **실제 사이트 녹화**는 `config.json → target: "live"`. 선택자를 먼저 확인하고, 스크립트는 절대 제출하지 않습니다.
- **API 할당량**: 업로드 1건 ≈ 1,600 단위, 기본 10,000/일 → 하루 6개가 상한. 썸네일 설정 50 단위. 5개/일 계획에는 맞지만 재업로드가 겹치면 모자랄 수 있으니 할당량 증설을 신청해 두세요.
- **앱 심사 전**에는 API 업로드 영상이 비공개로 잠길 수 있습니다. 첫 주는 업로드 후 YouTube Studio에서 상태를 확인하세요.
- `secrets/` 와 `config.json` 은 git 에 올라가지 않습니다(.gitignore).
- 더 자연스러운 음성이 필요하면 `narration.js → synthesize()` 만 바꿔 ElevenLabs 등으로 교체할 수 있습니다. 나머지 파이프라인은 그대로입니다.

## 업로드 수 규칙 (`config.ci.json`)

- `tutorialRules`: 따라하기 본편을 줄이는 규칙(대표님 결정, `ops/OWNER-RULES.md` 6b).
  `skipLangs`(hi·es·id·ja 줄은 만들지 않음, 다른 언어는 자동 더빙으로), `perLang`(언어별 하루 본편 수, ko 1·en 1),
  `enForms`(영어 채널은 이 양식만: tdac·mdac·sgac·vjw·esta). 빠진 줄은 로그에 `tutorialRules: N row(s) left out`.
- `uploadsPerDay`: 하루 업로드 총수(본편+쇼츠+회화). 회화 편은 따라하기가 쓰고 남은 수만큼만 올리고, 올릴 수 없는 쇼츠는 만들지도 않습니다.
- `pauseTutorials`: 싱크 교체가 끝날 때까지 따라하기 제작을 멈춤. 끝나면 지우고 `uploadsPerDay`를 6으로.

## 회화·만화 편 (`phrases.js`)

- 파일: `phrases/<id>.json`(대사·상황·팁), 그림 `phrases/art/<id>/cast.jpg, p1.jpg …`. 형식과 그림 규칙은 `phrases/COMIC.md`.
- 모든 칸 그림이 있으면 자동으로 만화 화면(말풍선·맞혀 보기·끝의 기억 테스트)으로 만들고, 없으면 카드 화면입니다.
- **한국어판 / 영어판**: `lang`(기본 ko, 영어판은 `"lang": "en"`, `channel: "en"`). 영어판은 `<id>-en.json`이고
  `comic.artFrom`으로 한국어판 그림을 그대로 씁니다. `pron`은 로마자, `ko` 칸에 영어 뜻(키 이름은 엔진 때문에 그대로).
- **그림 만들기**: `comic-art` 워크플로(`node upload/comic-art.js phrases/<id>.json`). 결과는 `art-output` 브랜치에 올라가고,
  검수(`ops/roles/reviewer.md` 1b)를 통과한 칸만 main의 `phrases/art/<id>/`에 넣습니다. 고칠 칸만 `only: 3,5`로 다시 그립니다.
  `--styles`(그림체 비교), `--page`(한 장 그리기), `--model`은 시험용입니다 — 기본은 고급 모델로 한 칸씩(COMIC.md).
- **매일 대기열**: `config.ci.json → phraseQueue` 순서대로 밤마다 1편(`phrases.js --next`). 다 만든 편은 `plan/produced.json`.
  만화 편은 검수된 그림이 커밋될 때까지 기다립니다(`PHRASES waiting for art`) — 카드판으로 잘못 나가지 않게.
- 수동 실행: `phrases` 워크플로. `shorts`(쇼츠도 만들기), `new_copy`(같은 제목이 이미 있어도 올리기 — 다시 그린 판 등).
- **퀴즈 쇼츠(무료)**: 밤마다 회화 편 다음에 `phrases.js --quiz-next --max 2`가 남은 업로드 수 안에서 퀴즈 쇼츠를 1~2개 올립니다.
  본편이 이미 올라가 있고 그림이 다 있는 만화 편에서, 아직 쇼츠가 없는 문장을 고릅니다(새 그림 없음). 손으로 올린 본편은 `comicMains`에 적습니다.
- **재생목록**: `playlists`의 `"phrases:<id>"` 줄 순서대로 시리즈 재생목록을 만듭니다(`maintain`).
- 쇼츠 → 본편 연결은 `plan/shorts.json`. `replace.js`로 본편을 교체하면 옛 본편을 가리키던 쇼츠도 새 본편으로 고쳐집니다.

## 카테고리 재생목록 + 제목 번호 (2026-12-23, follow-done-ops OWNER-RULES §71)

- 규칙: `plan/series.json`(채널별 카테고리·재생목록 이름·제목 틀). 실행: `organize` 워크플로 → `upload/organize.js`. 기본은 **미리보기**(아무것도 안 바꿈, 계획표만).
- `apply`를 켜면 한 번에 `max_writes`건(기본 100건 = 5,000 단위)만 바꾸고 멈춥니다. 다음 날 다시 돌리면 이어서 합니다. 이미 올라간 영상은 다시 올리지 않고 재생목록에 넣고 제목·설명란 한 줄만 바꿉니다.
- 번호는 제목 안에 들어가고, 다음 실행 때 제목에서 다시 읽습니다(따로 저장 파일 없음). 단어 만화는 장부의 과 번호.
- 새 단어 만화는 `config.ci.json → seriesTitles: true`일 때 처음부터 번호 붙은 제목으로 올라가고 새 이름 재생목록에 들어갑니다(첫 `apply`와 같이 켭니다).

## 새 채널 wren · testhub (2026-12-04, `ops/OWNER-RULES.md` 11장)

- 같은 저장소·같은 Google Cloud 프로젝트. 채널 키 `wren`(영어, 호주 학부모, Wren 소개)·`testhub`(2026-12-05부터 영어, 동남아 영어 시험 수험생, 공개 이름 "Mockday — IELTS · TOEFL · TOEIC · PTE Practice" @mockdayprep; mockdayprep.com 출시 전에는 링크 없음 — `cta` 빈 값).
  토큰은 `YT_REFRESH_TOKEN_WREN`·`YT_REFRESH_TOKEN_TESTHUB`; 토큰 파일이 없으면 `run-day`·`phrases`·`maintain`·`comments`가 그 채널만 건너뜁니다("no token yet").
- 설정은 모두 채널 키로: `brands`·`channelTitles`·`channelSchedule`(매일 1편)·`channelIds`(check-tokens 결과로 채움)·`publishWindow`/`timezone`(채널 → 언어 → 기본 순으로 찾음)·
  `channelText`(설명란 맺음말·해시태그·태그·면책·카테고리 27)·`tts.voicesByChannel`(채널별 목소리)·`affiliate.default.<채널>.cta`(우리 제품 링크: 공식 사이트 줄 뒤에 "🎓 …" + "이 채널은 ○○를 만드는 사람들이 운영합니다", 수수료 고지 없음).
- 주제: `extraTopics`에 채널당 10개. `kind: "form"`은 `forms/<id>.js`가 생기면 `planChannels`가 만들고, `kind: "phrases"`는 `phraseQueue`에 넣고 `phrases.js --next --channel testhub`(daily-videos의 전용 단계)가 만듭니다. 정의 파일이 없는 주제는 자동으로 건너뜁니다.
- 영상에 넣는 문제는 Wren 무료 시험지·Mockday(옛 TestHub) 공개 샘플 문항만. 고정 댓글 문구는 `ops/pins/<채널>.md`.
- wren 카드편(2026-12-05): `phrases/wren-*.json`(timeline·reading-tasks·ts-01·vocab-01·format-2027)은 `phraseQueue`에 있고 `phrases.js --next --channel wren`(워크플로 패치의 "Wren episode" 단계)이 만듭니다. `--channel`로 돌 때는 `channelSchedule.<채널>`의 요일·하루 개수를 지키고, 그날 run-day가 만든 그 채널 영상도 셉니다.
  카드 JSON의 선택 키: `ui`(문구 바꾸기, 함수 문구는 `{n}`·`{short}` 틀), `cta`(영상별 `?src` 링크), `links`(가이드·공식 페이지 줄), `thumbYear`(썸네일 연도), `compactCards`(긴 설명 카드 글자 작게).
- 목소리(2026-12-04): 모든 채널이 무료 Google Cloud TTS Chirp 3 HD(ko Kore, en Leda, wren en-AU Leda). Gemini 목소리는 `tts._gemini_disabled_2026-12-04`에 보관만.

## 비용 줄이는 장치 (`ops/OWNER-RULES.md` 6c)

- **목소리 저장**: 같은 대사·같은 목소리는 `out/tts-cache`에 저장해 다시 쓰고, `daily-videos`가 이 폴더를 캐시로 이어 갑니다.
- **한도에서 바로 멈춤**: Gemini 목소리가 하루 한도·결제 상한에 닿으면 `narration.js`가 기다리지 않고 표시 파일
  (`out/gemini-exhausted-<날짜>`)을 남겨, 그날 남은 문장은 바로 예비 목소리(Kore)로 갑니다. 그림은 결제 상한 메시지를 받으면 즉시 멈춥니다.
- **그림 월 한도**: `comic-art.js`가 만든 그림 수를 `plan/image-usage.json`에 세고, `imageMonthlyCap`(200장)에 닿으면 멈춥니다.
- **빈 밤 건너뛰기**: `daily-videos`의 첫 단계가 만들 것이 없으면(따라하기 멈춤 + 대기열 끝) 설치·제작을 건너뜁니다.

## 쇼츠 → 돈 버는 긴 영상 (2026-12-06)

- `shortFunnel`: 쇼츠 id 앞부분(`jp-` 등)이 맞으면 설명란 첫 줄과 '관련 동영상'(`plan/shorts.json` 의 `main`)을 그 나라 입국 서식 긴 영상으로 보냅니다
  (회화 본편은 둘째 줄, `phraseMain`). 그 긴 영상이 아직 없으면 예전처럼 회화 본편. 이미 공개된 쇼츠는 바꾸지 않습니다(대표님 승인 필요).
- `affiliate.insurance.<lang>`: 여행자보험 링크(영어 채널 여행 서식 긴 영상만, eSIM 다음 줄). 비어 있으면 꺼짐. 한국어 채널은 보험업법 때문에 절대 넣지 않습니다.

## 홍보 영상 올리기·고치기 (`promo-upload` 워크플로)

- **mode=upload** (기본, 예전 그대로): 임시 릴리스(`tag`)의 `manifest.json` + mp4를 받아 채널마다 최대 3개 공개 업로드(`promo-upload.js`). 10:15–13:00 UTC 금지, 다 끝나면 릴리스 삭제. `dry`=시험.
- **mode=meta** (2026-12-06): 이미 올라간 영상의 제목·설명·태그·공개 범위만 바꿉니다(`promo-meta.js`). 업로드 없음 → 시간 제한 없음.
  - 입력: 같은 방식의 임시 릴리스에 `meta.json` 하나. 내용은 JSON 배열
    `[{ "channel": "wren"|"testhub", "youtubeId": "<11자>", "title"?, "description"?, "tags"?, "privacyStatus"?: "private"|"unlisted"|"public" }]`.
    빠진 칸은 지금 값 그대로(태그도 유지, `[]`면 비움). 카테고리·`defaultLanguage`·`defaultAudioLanguage`는 항상 유지.
  - 안전장치: 실행 전에 모든 항목을 검사(키·채널·id·길이·promo-upload와 같은 금지어)하고 하나라도 틀리면 아무것도 안 바꿉니다.
    토큰이 `channelIds.<채널>` 채널의 것인지, 영상의 `snippet.channelId`가 그 채널인지 확인하고 아니면 거부.
    공개 범위를 바꿀 때는 다른 status 값은 그대로 두고, 예약 공개(`publishAt`)는 지웁니다(비공개로 돌린 영상이 나중에 저절로 공개되지 않게).
  - `dry_run`(기본 true): 옛 값 → 새 값(제목, 설명 요약, 태그, 공개 범위)만 출력. `dry_run=false`(그리고 `dry=false`)일 때만 실제로 바꿉니다. 릴리스는 지우지 않습니다.
  - 실행 예:
    ```
    gh release create promo-meta-<날짜> meta.json -R grakoreakim-lgtm/bloom-sydney --prerelease --title promo-meta --notes "meta.json for promo-upload mode=meta"
    gh workflow run promo-upload.yml -R grakoreakim-lgtm/bloom-sydney -f mode=meta -f tag=promo-meta-<날짜>                     # 미리 보기
    gh workflow run promo-upload.yml -R grakoreakim-lgtm/bloom-sydney -f mode=meta -f tag=promo-meta-<날짜> -f dry_run=false    # 실제 변경
    gh release delete promo-meta-<날짜> -R grakoreakim-lgtm/bloom-sydney --cleanup-tag -y                                      # 끝나면
    ```
  - 시험: `node --test youtube-forms/upload/promo-meta.test.js` (YouTube 없이 가짜 클라이언트로).
