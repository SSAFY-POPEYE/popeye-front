# T-06 날짜·시각을 브라우저 달력 입력으로 바꾸기 계획

- 작성일: 2026-12-18
- 상태: 완료. `dev`로 PR #16을 올림 (12-19, 합치기 전)
- 브랜치: `claude/magical-hypatia-g1xbuu` (T-12 커밋 `f6d5c56` 위에 이어서)
- 관련 문서: `docs/test-feedback.md` T-06, `docs/02-screens.md` FN-01·FN-13·FN-15, `docs/06-open-questions.md` F-15·F-60·F-76, `docs/05-design.md` 3·4절
- 계획 문서: 승인 직후 `docs/plans/2026-12-18-T-06-date-inputs.md`로 저장 (화면 세 개의 입력 방식을 바꾸는 기능 작업)

## Context

서산의 12-17 후기 T-06: "날짜 선택이나 시간 선택을 직접 텍스트로 입력하는것은 오류를 발생시킬 우려가 있음. 달력을 띄우던가 다른 방법이 좋을 것 같음". 지금 날짜·시각은 모두 `type="text"`에 "YYYY.MM.DD", "HH:MM" 모양 안내만 있다. T-10(1004년 시작일)도 이 입력에서 나왔다.

서산이 정한 것 (12-18, 이번 대화):

| 질문 | 정한 것 |
| --- | --- |
| 입력 방식 | 브라우저 기본 입력 (`type="date"`, `type="time"`). 패키지를 쓰지 않는다 |
| 날짜+시각 칸 | 날짜 칸과 시각 칸 둘로 나눈다 (예약 오픈 시각) |
| 범위 | 글자로 입력하는 날짜·시각을 모두 바꾼다 |

글자로 입력하는 곳 (`src` 검색, 3화면 9칸):

| 화면 | 칸 |
| --- | --- |
| 회원가입 (FN-01) | 생년월일 |
| 팝업 등록 (FN-13) | 운영 시작일, 운영 종료일, 예약 오픈 시각, 시간대 행의 날짜·시작·종료 |
| 리포트 만들기 (FN-15) | 시작 시각, 끝 시각 |

"날짜와 시각" 칸(예약 오픈 시각, 리포트 시작·끝 시각)은 모두 날짜 칸 + 시각 칸으로 나눈다 (서산이 예약 오픈 시각에 고른 방식을 리포트에도 똑같이).

## 설계

입력 칸

- `src/shared/ui/TextField.vue`: `type`에 `date`, `time`을 더하고 `min`, `max` prop을 더한다. 날짜·시각 칸은 placeholder를 쓰지 않는다 (브라우저가 무시함).
- 새 `src/shared/ui/DateTimeField.vue`: 라벨 하나 아래에 날짜(`type="date"`)와 시각(`type="time"`) 두 칸, 오류·도움말 한 줄. 값(`v-model`)은 지금처럼 문자열 하나 `"2026-12-26 10:00"`(날짜와 시각을 공백 하나로 이음)이라 폼 모양, 서버 `fieldErrors`의 칸 이름(`bookingOpensAt`, `from`, `to`), 오류 표시, 첫 틀린 칸 초점, 나가기 경고(`hasInput`)를 바꾸지 않아도 된다. 날짜 칸 id는 받은 `id` 그대로(초점이 여기로 감), 시각 칸은 `${id}-time`. 두 칸에 각각 `aria-label`("… 날짜", "… 시각")을 둔다. 날짜 칸의 `min`/`max`를 받는다.
- 시간대 행(`HostTimeSlotRows.vue`): 날짜 칸 `type="date"`, 시작·종료 `type="time"`, 정원은 그대로. 날짜 칸 `min`/`max`는 부모가 넘긴다. 좁은 화면에서 날짜 칸이 잘리면 열 비율을 고친다(화면 확인 뒤).

고를 수 있는 범위 (`min`/`max`, 달력에서 고를 수 없게 할 뿐이고 최종 검사는 지금 검사 함수가 한다). 오늘은 서버 시각의 한국 날짜(`kstDate(serverNow)`, `useServerNow`):

| 칸 | min | max |
| --- | --- | --- |
| 운영 시작일 | 오늘 (T-10 임시 하한과 같음) | 없음 (C-11) |
| 운영 종료일 | 시작일(읽을 수 있으면) 아니면 오늘 | 없음 |
| 예약 오픈 날짜 | 오늘 | 없음 |
| 시간대 날짜 | 시작일 아니면 오늘 | 종료일(읽을 수 있으면) |
| 리포트 시작·끝 날짜 | 없음 | 오늘 |
| 생년월일 | 없음 | 어제 |

검사와 문구

- 브라우저 입력은 다 채우지 않으면 값이 `""`다. 그래서 "형식으로 입력해 주세요"는 맞지 않는다. 새 문구(확인 필요):
  - 날짜: "날짜를 입력해 주세요" (`hostPopupForm.js` `dateFormat`, 시간대 행)
  - 시각: "시각을 입력해 주세요" (`timeFormat`, 시간대 행)
  - 날짜와 시각: "날짜와 시각을 입력해 주세요" (`dateTimeFormat`, 예약 오픈 시각, 리포트 시작·끝)
  - 생년월일: "생년월일을 입력해 주세요" (`signupForm.js`)
- 파서는 그대로 쓴다. `parseDate`, `parseBirthDate`는 이미 `2026-12-26`을 받고, `parseDateTime`은 `"2026-12-26 10:00"`을 받는다. 서버로 보내는 본문은 바뀌지 않는다.
- 나머지 규칙(종료일 ≥ 시작일, 시작일 ≥ 오늘, 운영 기간 안, 겹침, 끝 > 시작, 지금보다 이른 끝 시각, 오늘보다 이전 생년월일 등)과 문구는 그대로.

## 범위

- 하지 않는 것: 달력 패키지, 날짜를 화면에 보여 주는 모양(`kst.js`), 운영 기간 상한(C-11), 새 테스트 (요청받았을 때만), 시안 수정

## 바꿀 파일

| 파일 | 새로 만듦 / 수정 | 무엇을 |
| --- | --- | --- |
| `src/shared/ui/TextField.vue` | 수정 | `type`에 `date`·`time`, `min`·`max` prop |
| `src/shared/ui/DateTimeField.vue` | 새로 만듦 | 날짜 칸 + 시각 칸, 값은 `"YYYY-MM-DD HH:MM"` |
| `src/features/host/HostPopupNewPage.vue` | 수정 | 시작·종료일 `type="date"`와 범위, 예약 오픈은 `DateTimeField`, 시간대 행에 날짜 범위 |
| `src/features/host/HostTimeSlotRows.vue` | 수정 | 칸 종류와 날짜 범위 prop, placeholder 제거 |
| `src/features/host/hostPopupForm.js` | 수정 | 문구 3개 |
| `src/features/admin/AdminReportCreateForm.vue` | 수정 | 시작·끝 시각을 `DateTimeField`로, 날짜 max 오늘 |
| `src/features/admin/adminReportForm.js` | 수정 | 문구 1개와 주석 |
| `src/features/auth/SignupPage.vue` | 수정 | 생년월일 `type="date"`, max 어제 |
| `src/features/auth/signupForm.js` | 수정 | 문구 1개 |
| `docs/05-design.md`, `docs/06-open-questions.md`(F-83), `docs/test-feedback.md`(T-06), 계획 문서 | 수정·새로 만듦 | 기록 |

## 구현 순서

- [x] 1. 계획 문서 저장
- [x] 2. `TextField`, `DateTimeField`
- [x] 3. 팝업 등록 (`HostPopupNewPage`, `HostTimeSlotRows`, `hostPopupForm`)
- [x] 4. 리포트 만들기 (`AdminReportCreateForm`, `adminReportForm`)
- [x] 5. 회원가입 (`SignupPage`, `signupForm`)
- [x] 6. `lint`, `test`, `build` + MSW 화면 확인
- [x] 7. 문서
- [x] 8. 커밋할 파일과 메시지를 보여 주고 허락받기 (푸시도 따로)

## 커밋 단위

1. `feat(shared): 날짜·시각 입력 칸 추가` — `TextField.vue`, `DateTimeField.vue`. `Refs: FN-01, FN-13, FN-15`
2. `feat(host): 팝업 등록 날짜·시각을 달력 입력으로 변경` — `HostPopupNewPage.vue`, `HostTimeSlotRows.vue`, `hostPopupForm.js`. `Refs: FN-13`
3. `feat(admin): 리포트 구간을 달력 입력으로 변경` — `AdminReportCreateForm.vue`, `adminReportForm.js`. `Refs: FN-15`
4. `feat(auth): 생년월일을 달력 입력으로 변경` — `SignupPage.vue`, `signupForm.js`. `Refs: FN-01`
5. `docs: 날짜·시각 입력 계획과 T-06 반영 기록` — 계획 문서, `05`, `06`, `test-feedback.md`. `Refs: FN-01, FN-13, FN-15`

## 확인 방법

- 명령: `npm run lint`, `npm run test`(기존 60개), `npm run build` (gzip 전후)
- MSW (Playwright, 데스크톱 1280×900과 휴대폰 iPhone 13):
  - 칸마다 `type`, `min`, `max`가 표와 같은지
  - 팝업 등록: 빈 칸·날짜만 채운 예약 오픈 → 새 문구, 바르게 채워 등록 → API-15 본문의 `operationStartDate`, `bookingOpensAt`(`+09:00`), `timeSlots[].startsAt`이 전과 같은 모양인지 (요청을 가로채 확인), 서버 `fieldErrors`의 `bookingOpensAt`이 날짜 칸 아래에 붙는지(`?mock=` 시나리오가 있으면), 나가기 경고가 그대로 동작하는지
  - 리포트 만들기: 날짜만 채움 → 새 문구, 바르게 채워 만들기 → ADMIN-02 본문
  - 회원가입: 빈 생년월일 → 새 문구, 오늘 날짜 → "오늘보다 이전 날짜를 입력해 주세요", 바르게 → API-01 본문 `birthDate`
  - 휴대폰 폭에서 시간대 행과 날짜+시각 칸이 잘리지 않는지 (스크린샷)
- 확인 못 하는 것: 브라우저가 띄우는 달력 창 자체(헤드리스에서 찍히지 않음), 실제 서버

### 확인 결과 (12-18)

- `lint` 통과, `test` 60개 통과 (새 테스트 없음), `build` 통과
- gzip (전 `f6d5c56` → 후): 처음 받는 JS 57.46 → 57.46 kB, CSS 5.32 → 5.33 kB, `HostPopupNewPage` 5.46 → 5.64 kB, `SignupPage` 3.46 → 3.48 kB, `AdminReportListPage` 4.38 → 4.42 kB
- MSW 화면 확인은 모두 기대대로였다 (`test-feedback.md` T-06)
- 한국어 표시 형식은 확인하지 못했다. 헤드리스 Chromium이 `locale`, `--lang=ko-KR`을 주어도 날짜를 "12/28/2026", 시각을 "01:00 PM"으로 그렸다

## 명세에 없어서 정한 것, 질문

- 입력 방식, 날짜+시각 나누기, 범위: 서산 결정. `06` F-83에 적는다 (F-60의 placeholder·형식 문구, F-76의 "YYYY.MM.DD HH:MM으로 받는다"를 대신함)
- 리포트 시작·끝 시각도 날짜 칸 + 시각 칸: 예약 오픈 시각의 결정을 따름 (Claude)
- 새 문구 4개, 칸별 `min`/`max`: Claude가 정함, 서산 확인 필요
- 달력 모양과 날짜 표시 형식(예: "2026. 12. 28.")은 브라우저와 기기 언어가 정한다

## 변경 기록

- 12-18: 영어 형식("10:00 AM")에서 시각 칸이 잘려 두 곳을 넓혔다 (계획의 "화면 확인 뒤 열 비율을 고친다"). `DateTimeField`는 한 칸이 160px보다 좁아지면 날짜와 시각을 위아래로 쌓는다. 시간대 행의 가로 넘김 최소 폭을 520px에서 680px로 넓혔다
