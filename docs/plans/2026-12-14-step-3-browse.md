# step-3 둘러보기 계획 (FN-03 팝업 목록, FN-04 팝업 상세)

- 작성일: 2026-12-14
- 상태: 진행 중
- 브랜치: `feat-popup` (`dev`에서 분기. 로컬 `dev`는 원격 `b728fd5`(PR #4 합친 뒤)로 빨리 감기한 다음 분기)
- 관련 문서: `docs/02-screens.md` FN-03·FN-04, 4절 / `docs/03-api.md` API-03·04·05·06 / `docs/04-resilience.md` 1·5·10·12절 / `docs/05-design.md` 3·4절 / `docs/06-open-questions.md` A-10, C-6, C-9 / 시안 Main, ListEmpty, ListFailed, PopupDetail, PopupDetailOpen, PopupDetailGuest, PopupDetailReserved, NotFound

## 배경

2단계(회원)는 PR #3, 함수 정리는 PR #4로 `dev`에 합쳐졌다. 07-plan 순서상 다음은 API-01·02 실제 연결이지만, 이 Mac에는 백엔드 저장소와 Docker가 없어 지금은 할 수 없다. 그래서 3단계 둘러보기를 먼저 한다. 연결은 서산이 로컬 백엔드를 준비한 뒤 따로 한다.

끝났다는 기준 (07-plan): 서버 시각 기준으로 버튼이 켜진다. 탭에서 돌아오면 즉시 맞춰진다.

## 범위

하는 것:
- FN-03 팝업 목록: 카드 격자(상태, 이름, 장소, 운영 기간, 예약 예정이면 오픈 시각), 20개씩 페이지 나누기(`?page=N`), 빈 목록, 불러오지 못함과 다시 시도.
- FN-04 팝업 상세: 소개, 장소, 운영 기간, 예약 오픈, 최대 동반 인원, 방문 시간대(날짜 버튼 + 시간 칩). 오른쪽 상자의 버튼 4가지 상태(오픈 전 / 오픈 뒤 로그인 안 함 / 오픈 뒤 로그인함 / 이미 예약함), "미리 로그인해 두세요", 남은 시간, 404, 불러오지 못함.
- 서버 시각으로 1초마다 다시 계산하고, 탭으로 돌아오면 바로 다시 계산한다. 상세에 들어올 때 서버 시각을 한 번 더 맞춘다 (04 5절).
- 로그인한 사용자는 상세를 받은 뒤 API-06을 한 번 불러 "이미 예약함"을 안다 (C-9 임시 기준).
- 공통 컴포넌트와 MSW 예시·시나리오.

하지 않는 것:
- **"줄 서기"를 누른 뒤의 동작(API-07)은 4단계(FN-05).** 3단계에서는 버튼과 상태만 그리고 click 처리기를 두지 않는다. 시안 PopupDetailIssuing, PopupDetailFailing도 4단계.
- 실제 서버 연결 (`mockedApis` 변경 없음).
- 오픈 순간에 자동으로 보내는 요청. 버튼만 켜진다 (오픈 순간 요청이 몰리지 않게).
- "이미 예약함"에서 방문 시간 문장("12.20(일) 13:00–14:00에 방문해요", 시안 PopupDetailReserved). API-13을 한 번 더 불러야 해서 뺀다.
- 새 테스트 (요청받지 않음). `kst.js` 표시 변환은 테스트하기 좋은 순수 함수라, 원하시면 추가한다.

## 바꿀 파일

| 파일 | 새로 / 수정 | 무엇을 |
| --- | --- | --- |
| `docs/plans/2026-12-14-step-3-browse.md` | 새로 | 이 계획 |
| `src/shared/config.js` | 수정 | `CLOCK_TICK_MS = 1_000` (남은 시간을 다시 계산하는 간격) |
| `src/shared/time/kst.js` | 새로 | 기기 시간대와 상관없는 한국 시각 표시: `kstDate`, `formatMonthDay`("12.20(일)"), `formatPeriod`("12.20(일) – 12.23(수)"), `formatTime`("14:00"), `formatDateTime`("12.15(화) 14:00"), `formatTimeRange`("13:00–14:00"), `formatCountdown`(ms → "00:14:36", 24시간 이상이면 "6일 23:59:59") |
| `src/shared/time/useServerNow.js` | 새로 | `serverClock.now()`를 `CLOCK_TICK_MS`마다, 그리고 `visibilitychange`로 돌아오는 순간 다시 읽는 ref. 화면을 떠나면 멈춤 |
| `src/features/auth/signupForm.js` | 수정 | `kstDate`를 `shared/time/kst.js`에서 가져와 다시 내보낸다 (같은 계산이 두 곳에 생기지 않게. SignupPage는 그대로) |
| `src/shared/ui/AppIcon.vue` | 수정 | `location`, `calendar`, `clock`, `users`, `ticket`, `search`, `chevron-left`, `chevron-right` (시안의 선 아이콘) |
| `src/shared/ui/StatusBadge.vue` | 새로 | 28px 높이 알약 표시. `tone`: `neutral`(track 바탕 text), `primary`(primary-soft 바탕 primary-text), `muted`(track 바탕 text-muted) |
| `src/shared/ui/EmptyState.vue` | 새로 | 동그라미 아이콘 + 제목(22px 700) + 설명 + 행동 슬롯. LoadFailed와 같은 틀 (시안 ListEmpty, NotFound) |
| `src/shared/ui/ButtonLink.vue` | 새로 | 버튼 모양의 `RouterLink` (`primary`, `secondary`, `block`, `icon`). "로그인하고 줄 서기", "내 예약 보기", "팝업 목록으로" |
| `src/shared/ui/PageNav.vue` | 새로 | 페이지 이동 (시안 Main 아래): 이전·번호·다음, 44px 정사각, 지금 페이지는 `text` 바탕 흰 글자 + `aria-current`. 번호는 지금 페이지 주변 5개까지 |
| `src/features/popup/popupStatus.js` | 새로 | `POPUP_STATUS` 표(라벨 "예약 예정"/"예약 중"/"매진", 톤), `isBookingOpen(bookingOpensAt, nowMs)`, `displayStatus(popup, nowMs)`(UPCOMING이어도 서버 시각이 오픈을 지났으면 "예약 중"), 모르는 status는 표시하지 않음 |
| `src/features/popup/popupQueries.js` | 새로 | `usePopupList(page)` `['popups', page]` (이전 페이지 값을 보여 둔 채 다음 페이지 조회), `usePopupDetail(popupId)` `['popup', popupId]`, `useMyStatusOnDetail(popupId, enabled)` `['me', popupId]`. 성공 `code`가 `POPUP_LIST`/`POPUP_DETAIL`이 아니면 실패로 다룬다 (04 12절). 상세의 두 조회는 `refetchOnWindowFocus: false` (오픈 직전 탭 전환으로 요청이 몰리지 않게) |
| `src/features/popup/PopupCard.vue` | 새로 | 시안 Main의 카드 (상태, 이름 20px, 장소·기간 아이콘 줄, 예약 예정이면 "12.15(화) 14:00 오픈", 오른쪽 화살표). 카드 전체가 `RouterLink` |
| `src/features/popup/PopupListPage.vue` | 수정 | 제목 "팝업", 설명 "예약 오픈이 빠른 순서로 보여드려요."(시안), 격자, PageNav, 빈 목록, 불러오지 못함 |
| `src/features/popup/PopupVisitSlots.vue` | 새로 | 방문 시간대: 한국 날짜로 묶은 날짜 버튼(`aria-pressed`) + 시간 칩 + "남은 자리는 예약 화면에서 볼 수 있어요." |
| `src/features/popup/PopupBookingPanel.vue` | 새로 | 오른쪽 상자. 상태 4가지 (아래) |
| `src/features/popup/PopupDetailPage.vue` | 수정 | "팝업 목록" 뒤로 가기 링크, 왼쪽 정보, 오른쪽 상자, 404, 불러오지 못함 |
| `src/mocks/fixtures/responses.js` | 수정 | 팝업 5개(예약 중 1, 매진 1, 예약 예정 3)의 목록 항목과 상세 (`POPUP_DETAILS`). 501은 그대로 첫 예시이고 시간대를 사흘에 걸쳐 늘린다. `SUCCESS['API-03'/'API-04']`는 이 값에서 만든다 |
| `src/mocks/handlers.js` | 수정 | API-03은 `page`·`size`로 잘라 돌려준다. API-04는 `popupId`로 찾고 없으면 404 `POPUP_NOT_FOUND`. `mockServerTime(addMs)`로 "지금부터 몇 초 뒤"를 만들 수 있게 |
| `src/mocks/scenarios.js` | 수정 | 둘러보기 시나리오 4개 (아래) |
| `docs/06-open-questions.md` | 수정 | F에 이번에 정한 것 |
| `docs/05-design.md` | 수정 | 3절 컴포넌트 표에 `StatusBadge`, `ButtonLink`, `PageNav` 추가 (`Pagination` 이름을 `PageNav`로) |

다시 쓰는 것: `serverClock.now()`·`sync()` (`shared/time/serverClock.js`), `getPopups`·`getPopup`·`getServerTime`·`getMyStatus` (`shared/api/endpoints.js`), `MY_STATUS.RESERVATION_CONFIRMED.location` (`shared/api/myStatus.js`, 내 예약 위치), `resolveError` (`shared/api/errors.js`), `loginLocation` (`shared/auth/redirect.js`), `useAuthStore` (`shared/auth/authStore.js`), `LoadFailed`, `NoticeBand`, `BaseButton`, `PAGE_SIZE`.

### 오른쪽 상자 (PopupBookingPanel)

판단 순서: 이미 예약함 → 오픈 전 → 오픈 뒤. 오픈 여부는 `serverClock.now() >= bookingOpensAt`로만 정한다. 캐시된 `status`(매진 포함)로 버튼을 끄지 않는다.

| 상태 | 보이는 것 (시안) |
| --- | --- |
| 이미 예약함 (API-06 `RESERVATION_CONFIRMED`) | "내 예약" / "이미 예약한 팝업이에요" / 보조 버튼 링크 "내 예약 보기" → 예약 완료 화면(`reservationId`) |
| 오픈 전 | "예약 오픈까지" / 남은 시간 52px / "12.15(화) 14:00에 열려요. 남은 시간은 서버 시각으로 계산해요." / 꺼진 버튼 "14:00에 열려요". 로그인 안 했으면 정보 띠 "미리 로그인해 두세요" / "오픈하면 바로 줄을 설 수 있어요."와 보조 링크 "로그인"(돌아올 곳 = 지금 경로) |
| 오픈 뒤, 로그인 안 함 | "예약이 열렸어요" / "받은 순서대로 번호표를 드려요" / "차례가 오면 예약 화면에 들어가요. 5분 안에 시간대를 골라 예약해 주세요." / 주 링크 "로그인하고 줄 서기" / "로그인하면 이 화면으로 돌아와요." |
| 오픈 뒤, 로그인함 | 같은 문구 / 주 버튼 "줄 서기"(번호표 아이콘) / "번호표는 한 사람에 한 장이에요." (누르는 동작은 4단계) |

- API-06은 로그인했고 상세를 받은 뒤에만 부른다 (없는 팝업에는 부르지 않는다). 실패하거나 응답 전이면 "줄 서기" 쪽으로 그린다 (흐름 조회라 vue-query가 알아서 다시 조회한다). 401이면 기존 로그인 만료 흐름을 탄다.
- 남은 시간이 0이 되면 새로고침 없이 오픈 뒤 상태로 바뀐다. 이때 요청은 보내지 않는다.

### 실패 처리

- 상세 404 `POPUP_NOT_FOUND`: EmptyState(돋보기) "찾을 수 없는 팝업이에요" + 주 링크 "팝업 목록으로" (시안 NotFound).
- 상세의 그 밖 실패(503, 시간 초과, 끊김, 모르는 code)이고 보여줄 내용이 없을 때: LoadFailed "팝업 정보를 불러오지 못했어요" + 다시 시도.
- 목록 실패이고 보여줄 내용이 없을 때: LoadFailed "목록을 불러오지 못했어요" + 다시 시도 (시안 ListFailed). 빈 목록: EmptyState(달력) "지금 예약할 수 있는 팝업이 없어요" (시안 ListEmpty).
- 이미 보여주던 내용이 있으면 다시 조회가 실패해도 지우지 않는다 (규칙 3).
- 화면 조회(API-03·04)는 자동 재시도하지 않는다 (04 1절, 기존 `shouldRetryQuery`).

### MSW 시나리오 (`?mock=이름`)

| 이름 | 동작 |
| --- | --- |
| `list-empty` | API-03이 빈 목록 |
| `many-popups` | API-03이 팝업 45개를 20개씩 나눠 준다 (3페이지). 그 팝업의 상세도 답한다 |
| `opening-soon` | 서버 시각이 기기보다 3분 빠르고, 팝업 501이 서버 시각으로 30초 뒤 열린다. 기기 시계를 쓰면 3분 30초가 남은 것으로 보인다 |
| `my-reserved` | API-06이 `RESERVATION_CONFIRMED` |

없는 팝업은 `/popups/999`, 실패는 기존 `busy`·`timeout`·`network-down`으로 본다.

## 구현 순서

- [ ] 1. 로컬 `dev`를 `origin/dev`로 빨리 감기, `feat-popup` 만들기, 이 계획을 `docs/plans/2026-12-14-step-3-browse.md`로 저장
- [ ] 2. `config.js`, `kst.js`, `useServerNow.js`, `signupForm.js`의 `kstDate`
- [ ] 3. `AppIcon` 아이콘, `StatusBadge`, `EmptyState`, `ButtonLink`, `PageNav`
- [ ] 4. MSW 예시, 핸들러, 시나리오
- [ ] 5. 팝업 목록 (`popupStatus.js`, `popupQueries.js`의 목록 부분, `PopupCard`, `PopupListPage`)
- [ ] 6. 팝업 상세 (`popupQueries.js`의 상세 부분, `PopupVisitSlots`, `PopupBookingPanel`, `PopupDetailPage`)
- [ ] 7. 검증 (아래), 06 F와 05-design 기록, 계획 문서 상태 갱신

## 커밋 단위

각 커밋은 따로 허락받는다. 본문 마지막 줄은 `Refs:`다.

1. `docs: 3단계 둘러보기 계획`
2. `feat(shared): 서버 시각 기준 남은 시간과 한국 시각 표시` (Refs: FN-04)
3. `feat(shared): 상태 표시, 빈 화면, 링크 버튼, 페이지 이동` (Refs: FN-03, FN-04)
4. `feat(mocks): 팝업 예시와 둘러보기 시나리오` (Refs: FN-03, FN-04)
5. `feat(popup): 팝업 목록` (Refs: FN-03)
6. `feat(popup): 팝업 상세와 오픈 버튼` (Refs: FN-04)
7. `docs: 3단계에서 정한 것 기록`

## 확인 방법

- 명령: `npm run lint`, `npm run test`(기존 60개 통과), `npm run build`. gzip을 2단계 값(JS 55.28 kB, CSS 3.62 kB)과 비교하고, 목록·상세 조각 크기를 적는다. 빌드 결과에 MSW 코드가 없는지 본다.
- 브라우저 (내장 브라우저, 서산이 띄운 5173 개발 서버. 끄지 않는다). 먼저 MSW 서비스 워커가 등록되는지 본다. 12-14처럼 실패하면 페이지의 `fetch`를 확인하는 동안만 바꿔 확인하고, 시나리오 핸들러는 `msw/node` 임시 테스트로 확인한 뒤 지운다 (둘 다 커밋하지 않음).
  1. 목록: 카드 5개가 오픈 시각 순서, 상태 표시 3가지, 예약 예정에만 "… 오픈". 카드를 누르면 상세로 간다.
  2. `many-popups`: 페이지 이동 3쪽, `?page=2`로 바로 들어와도 2쪽, 뒤로 가기로 1쪽. 다음 쪽을 받는 동안 보던 카드가 남는다.
  3. `list-empty`, `busy`·`timeout`·`network-down`: 빈 목록 문구, "목록을 불러오지 못했어요"와 다시 시도. 다시 시도를 누르면 잠기고 다시 조회한다.
  4. 상세(로그아웃): 오픈 전 상자, 남은 시간이 1초마다 줄어듦, "미리 로그인해 두세요"와 "로그인"(→ `/login?redirect=/popups/501`). 시간대 날짜 버튼을 바꾸면 칩이 바뀐다.
  5. `opening-soon`: 남은 시간이 3분 30초가 아니라 약 30초로 보이고, 0이 되면 새로고침 없이 "로그인하고 줄 서기"로 바뀐다. 이 순간 새 요청이 없다 (네트워크 목록). 로그인한 상태면 "줄 서기".
  6. 탭 복귀: 다른 탭을 열었다가 돌아오면 API-05를 다시 부르고 남은 시간이 바로 맞춰진다.
  7. `my-reserved`(로그인): "이미 예약한 팝업이에요"와 "내 예약 보기"(→ `/reservations/10001/complete`). 로그아웃 상태에서는 API-06을 부르지 않는다.
  8. `/popups/999`: "찾을 수 없는 팝업이에요"와 "팝업 목록으로". API-06을 부르지 않는다. 상세의 `busy`: "팝업 정보를 불러오지 못했어요"와 다시 시도.
  9. 기준선 수치: 상세를 열 때의 요청 수(API-04, 05, 로그인 시 06). 시안 Main, ListEmpty, ListFailed, PopupDetail, PopupDetailOpen, PopupDetailGuest, PopupDetailReserved, NotFound와 스크린샷으로 비교.
- 측정 못 할 수 있는 것: 실제 오프라인.

## 명세에 없어서 정한 것, 질문 (06 F에 기록)

1. 남은 시간이 24시간 이상이면 "6일 23:59:59"처럼 일을 붙인다. 시안은 24시간 안의 "00:14:36"만 있다.
2. 버튼 문구는 명세대로 "14:00에 열려요"(시각만). 날짜는 바로 위 문장 "12.15(화) 14:00에 열려요. …"(시안)에 있다.
3. 표시 상태: 서버가 `UPCOMING`을 줬어도 서버 시각이 오픈 시각을 지났으면 "예약 중"으로 보여준다 (목록과 상세 모두). 매진은 표시만 하고 버튼은 그대로다.
4. "내 예약 보기"는 시안의 마이페이지가 아니라 그 예약의 완료 화면으로 보낸다 (FN-05 "API-06으로 예약 ID 확인"과 `MY_STATUS` 표를 따름). 방문 시간 문장은 API-13 요청을 아끼려고 뺀다.
5. 상세의 API-04·06은 탭 복귀 때 다시 조회하지 않는다 (오픈 직전 요청 몰림 방지. C-9). 서버 시각만 다시 맞춘다.
6. 목록 페이지는 주소의 `?page=N`(1부터)으로 둔다. 숫자가 아니거나 1보다 작으면 1쪽. 범위를 넘으면 서버가 빈 목록을 주므로 빈 목록 문구가 나온다.
7. 문구 출처: "예약 오픈이 빠른 순서로 보여드려요.", 상자의 안내 문장들, "남은 자리는 예약 화면에서 볼 수 있어요.", "팝업 목록으로"는 시안. 명세에 없는 새 문구는 "팝업 정보를 불러오지 못했어요"뿐인데 이것도 명세(FN-04) 문구다. 새로 지은 문구는 없다.
8. 제목 크기는 시안을 따른다 (목록 32px, 상세 34px. 05-design의 h1 26px과 다름. 2단계 로그인 28px과 같은 방식).

## 변경 기록

(승인 뒤 달라진 점)
