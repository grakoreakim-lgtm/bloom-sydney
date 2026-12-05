# HANDOFF: 만화 영단어 시리즈 → 유튜브 자동 영상 생성

작성일: 2026-12-05
원본 기획 문서: 만화 영단어 시리즈 마스터 프롬프트 v2 (https://claude.ai/artifact/T9HcoZa1mptgPqoEb4yc7z)

이 파일은 "Youtube 입국 신고서 영상 전략" 작업방에서 영상 자동 생성 파이프라인에 붙이기 위한 인수인계 문서다. 이미지와 대본은 다른 쪽에서 만들어 구글 드라이브에 올라오고, 이 작업방은 드라이브에서 읽어 영상을 만들고 업로드한다. 목표는 시청자를 **MockPrep**으로 보내는 것이고, 다른 광고 링크도 설정 파일로 추가할 수 있게 한다.

---

## 1. 전체 흐름

| 단계 | 담당 | 결과물 |
| --- | --- | --- |
| 1 | Claude (기획방) | 유닛별 대본 JSON (`{코드}_U{nn}.json`) |
| 2 | 구글 Gemini | 2×2 그리드 시트 16:9 2K (`{코드}_U{nn}_S{n}.png`) |
| 3 | VS Code 작업방 | 시트를 4등분해 1920×1080 컷 (`panels/`), TTS 음원 (`audio/`) |
| 4 | **이 작업방** | 드라이브에서 JSON, panels, audio를 읽어 영상 조립 (TTS 호출 없음) |
| 5 | **이 작업방** | 유튜브 업로드 (제목, 설명, 챕터, 고정 댓글, 썸네일, 링크) |

## 2. 시리즈 코드와 규모

| 코드 | 시리즈 | 레벨 | 유닛 | 총 어휘 |
| --- | --- | --- | --- | --- |
| JR | 일반회화 주니어 | A1~B1 | 40 | 481 |
| AD | 일반회화 성인 | A2~C1 | 40 | 596 |
| TC | TOEIC | B1~C1 | 50 | 800 |
| IE | IELTS | B2~C1 | 50 | 800 |
| TF | TOEFL | C1 | 60 | 959 |
| 합계 | | | 240 | 3,636 |

유닛마다 단어 수는 ±2, 컷 수는 6~12로 유동적이다. 코드는 항상 JSON의 길이를 기준으로 처리하고 개수를 하드코딩하지 않는다.

## 2-1. 드라이브 위치 (계정: mecacademy.adm@gmail.com)

| 폴더 | Drive ID |
| --- | --- |
| 만화영단어 (최상위) | 1C-VEf8l0FQXC8qqa4hFcBmuURAEk_RcC |
| 00_캐릭터 | 1zPrtTZHrMI0B11al45tMcaT8qwuoVWKY |
| 01_Gemini_작업파일 | 1nVpbGWHDaDnaIxOpdBk785dul1ZqYj3G |
| JR_주니어 | 1oLYOyy84KRms_V-yCPLHcXxIiEXBWRDG |
| AD_성인 | 1QTIKwC5hUjDqxMN8y8tIdqo8wLqkxGZE |
| TC_TOEIC | 1tBb8L9CA7CrtOSW4bX3g9OSDkmpWxes9 |
| IE_IELTS | 1e4rzl08s5eEhot1j3qV2Bly6bz_nbOq7 |
| TF_TOEFL | 1oe56ZGS6q8wLe1lox8xSMveqZdaVJU8j |

유닛 폴더(U01 등)와 그 안의 sheets / panels / output은 아직 없을 수 있다. 없으면 이 작업방 코드가 만들어도 된다.

## 2-2. 시트 → 컷 자르기 (VS Code 작업방에서 처리, 참고용)

구글 Gemini가 만드는 이미지는 컷 하나가 아니라 **2×2 그리드 시트(16:9, 약 2700×1500px)**다. 영상에 쓰기 전에 잘라야 한다.

| 항목 | 규칙 |
| --- | --- |
| 입력 | `sheets/{코드}_U{nn}_S1.png`, `_S2`, `_S3` (유닛당 2~3장) |
| 분할 | 가로세로 반으로 4등분. 가운데 흰 여백(가로폭의 약 1%)은 버린다 |
| 칸 순서 | 왼쪽 위 → 오른쪽 위 → 왼쪽 아래 → 오른쪽 아래, 시트 번호 순으로 이어서 1, 2, 3 … |
| 이름 | JSON `panels` 개수(n)까지는 `P01`~`P{n}`, 남는 칸은 차례로 `OPEN`, `END`, `THUMB` |
| 크기 | 1920×1080으로 확대 (Lanczos) |
| 저장 | `panels/{코드}_U{nn}_{이름}.png` |

시트 수: 컷 6~8개 → 2장, 9~12개 → 3장. 각 컷 이미지의 위쪽 30%는 말풍선 자리로 비어 있다.

## 3. 드라이브 폴더 구조 (입력)

```
만화영단어/
  00_캐릭터/
  JR_주니어/
    U01/
      sheets/      JR_U01_S1.png, JR_U01_S2.png
      panels/      JR_U01_P01.png ... JR_U01_P08.png, JR_U01_OPEN.png, JR_U01_END.png, (JR_U01_THUMB.png)
      JR_U01.json
  AD_성인/  TC_TOEIC/  IE_IELTS/  TF_TOEFL/
```

- 렌더링 대상 판단: `panels/`에 `P01`~`P{n}`, `audio/`에 JSON이 가리키는 음원이 모두 있고 JSON이 있으면 준비 완료.
- 음원은 VS Code 작업방이 만들어 둔다. 이 작업방은 TTS를 호출하지 않는다. JSON의 `words[].audio`, `panels[].audio`, `panels[].audio_slow`, `panels[].audio_sec`를 그대로 쓴다.
- `OPEN`, `END`, `THUMB`은 있을 때만 쓴다. 없으면 OPEN은 P01, END는 마지막 컷, THUMB은 P01로 대체.
- 출력 영상은 `만화영단어/{시리즈}/U{nn}/output/` 에 저장하는 것을 제안.

## 4. 유닛 JSON 스키마

```json
{
  "series": "JR",
  "unit": 8,
  "title_ko": "새 학기 첫날과 자기소개",
  "title_en": "First Day of School",
  "level": "A2",
  "characters": [
    { "id": "J1", "name": "Hajun", "voice": "en-US child male, bright" }
  ],
  "words": [
    { "word": "nervous", "pos": "adj.", "meaning_ko": "긴장한, 초조한", "collocation": "feel nervous about", "panel": 1 }
  ],
  "panels": [
    {
      "panel": 1,
      "image": "JR_U08_P01.png",
      "speaker": "J1",
      "speaker_position": "center",
      "target_words": ["nervous"],
      "step1": "새 학교라니… 너무 nervous해!",
      "step2": "새 학교라니… 너무 ( n______ )해!",
      "step3": "A new school… I'm so nervous!"
    }
  ]
}
```

대사가 2개인 컷은 `speaker`, `step1`~`step3`이 배열로 온다. 두 형태 모두 처리할 것.

## 5. 영상 구성 (한 영상 안에서 반복 학습 완결)

| 순서 | 구간 | 화면 | 소리 | 시간 |
| --- | --- | --- | --- | --- |
| 1 | 오프닝 | OPEN 이미지 + 유닛 제목·레벨 | 배경음 | 3초 |
| 2 | Round 1 뉘앙스 유추 | 컷 + step1 말풍선 (영단어 강조색) | 영단어만 원어민 TTS 1회 | 컷당 5~6초 |
| 3 | 뜻 확인 | 단어 카드 (word, pos, meaning_ko, 해당 컷 썸네일) | 단어 TTS 2회 | 단어당 3초 |
| 4 | Round 2 빈칸 인출 | 컷 + step2, 카운트다운 3초 후 정답 채움 | 정답 공개 때 단어 TTS | 컷당 7~8초 |
| 5 | Round 3 영어 체화 | 컷 + step3 | 캐릭터 TTS로 대사, 이어서 따라 말하기 무음 | 대사 길이×2+1초 |
| 6 | 마무리 리콜 | 자막 없는 컷 2초 후 단어 등장 | 단어 TTS 1회 | 단어당 3초 |
| 7 | 엔딩 + CTA | END 이미지 + 단어 목록 + MockPrep 안내 | 배경음 | 8~10초 |

- 말풍선: 각 컷 상단 30% 빈 공간에 얹고, 꼬리는 `speaker_position` 방향.
- 강조색: Step 1 영단어, Step 2 빈칸 모두 노랑 #FFD400.
- 한국어 음성은 쓰지 않는다.
- 컷마다 Ken Burns 줌 약 5%, 짧은 페이드 전환.
- 출력: 1920×1080, 30fps, H.264.
- 예상 길이: 10컷, 14단어 기준 약 5~6분.

## 6. 유튜브 업로드 메타데이터 (자동 생성)

- **제목**: `[{시리즈명} {레벨}] {title_en} | 만화로 외우는 영단어 {n}개 | Unit {nn}`
- **챕터**: 5장 구간 시작 시간으로 자동 생성 (00:00 오프닝 / Round 1 / 뜻 확인 / Round 2 / Round 3 / 리콜).
- **설명란**: 첫 줄에 MockPrep 링크, 그 아래 단어 목록(word – 뜻), 챕터, 기타 링크 순서.
- **고정 댓글**: MockPrep 링크와 한 줄 안내.
- **썸네일**: THUMB이 있으면 THUMB, 없으면 P01 + 큰 글씨 제목.
- **재생목록**: 시리즈별 1개 (JR, AD, TC, IE, TF).

## 7. 링크·광고 슬롯 설정 (확장 가능하게)

링크를 코드에 박지 말고 설정 파일 하나로 관리한다. 시리즈별로 다른 링크를 붙이고, 새 광고는 항목만 추가하면 되게 한다.

```json
{
  "slots": {
    "description_top": "설명란 첫 줄",
    "pinned_comment": "고정 댓글",
    "end_card": "엔딩 화면 CTA",
    "mid_banner": "Round 2 끝난 뒤 5초 하단 배너"
  },
  "links": [
    {
      "id": "mockprep_main",
      "label": "실전 모의고사 무료 체험 MockPrep",
      "url": "https://<MockPrep 주소>/?utm_source=youtube&utm_medium=video&utm_campaign={series}_U{unit}",
      "series": ["TC", "IE", "TF", "AD"],
      "slots": ["description_top", "pinned_comment", "end_card"],
      "priority": 1,
      "active": true
    },
    {
      "id": "mockprep_junior",
      "label": "우리 아이 영어 레벨 테스트",
      "url": "https://<MockPrep 주니어 주소>/?utm_source=youtube&utm_campaign=JR_U{unit}",
      "series": ["JR"],
      "slots": ["description_top", "end_card"],
      "priority": 1,
      "active": true
    },
    {
      "id": "mec_academy",
      "label": "말레이시아 MEC 어학원 영어캠프",
      "url": "https://studymec.com/?utm_source=youtube&utm_campaign={series}_U{unit}",
      "series": ["JR", "AD", "IE"],
      "slots": ["description_top", "mid_banner"],
      "priority": 2,
      "active": true
    }
  ]
}
```

규칙
- `active: false`로 끄고 켤 수 있다.
- 같은 슬롯에 여러 링크가 걸리면 `priority` 순으로 나열하고, `end_card`와 `mid_banner`는 1순위 하나만 쓴다.
- 모든 링크에 UTM을 붙여 MockPrep 유입을 시리즈·유닛별로 추적한다.
- 추가 후보: 교재/워크북 PDF 판매, 카카오톡 채널, 시험별 제휴 링크, 멤버십.

## 8. 이 작업방에서 할 일 체크리스트

- [ ] 드라이브 폴더 감시 또는 일괄 스캔 → 준비 완료 유닛 목록 만들기
- [ ] JSON 로더 (단일·배열 대사 처리, 개수 검증)
- [ ] 말풍선·자막 렌더러 (상단 30% 영역, 강조색)
- [ ] 음원 파일 연결 (JSON의 audio 경로, 길이에 맞춰 구간 시간 계산)
- [ ] 7개 구간 타임라인 조립 + 챕터 시간 기록
- [ ] 링크 설정 파일 읽어 설명란·고정 댓글·엔딩 CTA 생성
- [ ] 유튜브 업로드 (예약 공개, 재생목록 추가)
- [ ] 처리 완료 유닛 기록해 중복 업로드 방지

## 9. 아직 정해지지 않은 것

- MockPrep 실제 URL, 랜딩 페이지 (시험별 분리 여부)
- 업로드 주기 (하루 몇 편, 시리즈 순환 순서)
- 쇼츠 별도 제작 여부 (9:16 시트를 따로 만들어야 함)
