# step-5 예약 계획 (FN-08 예약하기, FN-09 예약 제한 시간)

- 작성일: 2026-12-14
- 상태: 완료. `dev`에 합쳐짐 (PR #7, `4c3406b`)
- 브랜치: `feat-reservation` (`dev`에서 분기. 로컬 `dev`는 원격 `e72870b`(PR #6 합친 뒤)로 빨리 감기해 둠)
- 관련 문서: `docs/02-screens.md` FN-08·09·11 / `docs/03-api.md` API-06·09~12, 2·4절 / `docs/04-resilience.md` 4·5·7·8·10·12·14절 / `docs/05-design.md` / `docs/06-open-questions.md` A-5, C-8, F-36~39 / 시안 Reserve, ReserveLastMinute, ReserveJustClosed, ReserveSubmitting, ReserveUnstable, ReserveSoldOut, ReserveExpired

## 배경

4단계(줄 서기·대기·입장)는 PR #6으로 `dev`에 합쳐졌다. 입장하면 빈 예약 화면으로 간다. 끝났다는 기준 (07-plan): 시간 초과 뒤에도 예약이 한 건만 생기고 완료 화면에 닿는다. 만료와 매진 안내가 나온다.

6단계(예약 완료, 마이페이지)는 같은 세션에 이어서 하되, 브랜치와 계획 문서를 따로 둔다 (`feat-my`, `feat-reservation` 끝에서 분기).

## 범위

하는 것:
- 예약 화면 전체: 남은 시간 상자, 날짜·시간대 고르기, 요약 카드, 예약 제출과 결과 확인, 방금 마감, 매진, 시간 만료 창, 장애 안내.
- 대기 화면이 입장(API-09) 응답을 `['me', popupId]` 캐시에 넣는다 (4단계 코드 한 줄).
- 가짜 서버의 입장 제한 시간, 시간대와 남은 자리, 예약(같은 키 같은 결과). 14절의 예약 시나리오.

하지 않는 것:
- 예약 완료 화면 (6단계). 예약에 성공하면 지금의 빈 완료 화면으로 간다.
- 새 테스트 (요청받지 않음. 07-plan 2절의 "예약 결과 확인", "남은 시간" 테스트는 요청받으면 따로 쓴다).
- 개선 후보 (규칙 16).

## 바꿀 파일

| 파일 | 새로 / 수정 | 무엇을 |
| --- | --- | --- |
| `docs/plans/2026-12-14-step-5-reservation.md` | 새로 | 이 계획 |
| `docs/plans/2026-12-14-step-4-queue.md` | 수정 | 상태 "완료 (커밋과 PR 전)" → "완료" |
| `src/shared/api/queryData.js` | 새로 | `dataWithCode`(`popupQueries.js`에서 옮김), `popupDetailQuery(popupId)` 조회 옵션 |
| `src/shared/ui/loadFailed.js` | 새로 | `useLoadFailed`(`popupQueries.js`에서 옮김. 6단계 화면도 씀) |
| `src/features/popup/popupQueries.js` | 수정 | 위 둘을 불러 씀. 동작은 같다 |
| `src/shared/ui/headerContext.js` | 수정 | `queryClient.fetchQuery(popupDetailQuery)`로 바꿔 예약 화면의 API-04와 요청 한 건을 나눠 쓴다 |
| `src/shared/time/kst.js` | 수정 | `formatDateButton`("12.20"·"일요일"), `formatVisit`("12.20(일) 13:00–14:00"), `formatMinutesSeconds`("04:32", 올림) |
| `src/shared/ui/ProgressBar.vue` | 수정 | `tone` 속성: 기본(대기) / `countdown` / `danger` (시안 Reserve, ReserveLastMinute) |
| `src/features/queue/useQueueFlow.js` | 수정 | API-09 `ENTRY_GRANTED`를 `['me', popupId]`에 넣는다 |
| `src/features/reservation/useReserveFlow.js` | 새로 | 예약 화면 흐름 (아래) |
| `src/features/reservation/useReserveSubmit.js` | 새로 | 예약 제출과 결과 확인 (아래) |
| `src/features/reservation/ReservePage.vue` | 수정 | 화면 조립 |
| `src/features/reservation/ReserveCountdown.vue`, `ReserveSlotPicker.vue`, `ReserveSummary.vue`, `ReserveExpiredDialog.vue` | 새로 | 남은 시간 상자, 날짜·시간대, 요약 카드, 만료 창 |
| `src/mocks/queueModel.js` | 수정 | 입장의 시작과 만료(`autoStartsAt`, 제한 시간, `ENTRY_EXPIRED`), API-07·09의 만료 처리, 예약 모형이 쓸 함수 내보내기, `seedEntry`, `setEntryLimitMs` |
| `src/mocks/reservationModel.js` | 새로 | API-10·11·12 (아래) |
| `src/mocks/handlers.js`, `src/mocks/scenarios.js` | 수정 | API-10·11·12를 모형으로, 5단계 시나리오 |
| `docs/06-open-questions.md`, `docs/05-design.md` | 수정 | F 기록, 진행 막대 모양과 예약 화면 조각 |

다시 쓰는 것: `getMyStatus`·`startEntry`·`getTimeSlots`·`reserve`·`getPopup` (`endpoints.js`), `retryUntilDone`·`isRetryableFor`·`retryDelayMs`·`waitForRetry` (`retryPolicy.js`), `resolveError`·`UNKNOWN_ERROR_MESSAGE` (`errors.js`), `resolveMyStatus` (`myStatus.js`), `useFailureNotice`·`FAILURE_STAGE` (`failureNotice.js`), `useEntryStore`, `useServerNow`, `usePopupHeader`, `BaseButton`(busy), `ButtonLink`, `NoticeBand`, `MY_STATUS_REUSE_MS`, `RESERVE_LIMIT_SEC`, `RESERVE_WARN_SEC`, `LOW_SEATS`.

### 예약 화면 흐름 (`useReserveFlow(popupId)`)

- 내 상태: 대기 화면과 같은 `useQuery(['me', popupId], API-06, staleTime: MY_STATUS_REUSE_MS)`. 대기 화면이 입장 응답을 이 캐시에 넣으므로 들어오자마자 API-06을 또 부르지 않는다 (04 7절). 새로고침, 주소 입력, 탭 복귀(5초 뒤)는 API-06을 부른다 (규칙 10, 04 10절).
  - `ENTRY_GRANTED`이고 `entry.entryToken`이 있으면 `entryStore.save` (새로고침 때도 토큰을 되찾는다).
  - 그 밖의 code는 `resolveMyStatus`의 화면으로 `replace`. 결과를 확인하는 중이면 미룬다. `ENTRY_EXPIRED`는 아래 만료 창.
  - 내 상태를 한 번도 받지 못했는데 다시 보내지 않는 실패(404 등)면 상세로. 다시 보내는 실패 중에는 F-38과 같은 "다시 연결하고 있어요" / "화면을 그대로 두세요." 띠.
- 시간대 (API-11): `useQuery(['time-slots', popupId])`, 입장 토큰이 있을 때만. 흐름 조회라 queryClient 기본값대로 다시 조회하고 받은 목록을 지우지 않는다. 30초 넘게 실패하면 FN-11 "연결이 불안정해요. 아직 예약되지 않았어요" (`FAILURE_STAGE.BEFORE_RESERVE`, 시안 ReserveUnstable).
  - 409 `POPUP_SOLD_OUT` → 매진 화면. 403 `ENTRY_EXPIRED`, `NOT_ENTERED` → API-06으로 다시 확인.
- 제한 시간 시작 (API-10): 시간대 목록이 처음 화면에 나온 직후(`nextTick`) 한 번 (C-8). 같은 결과를 주는 변경이라 실패하면 같은 요청을 다시 보낸다. 응답 전에는 "05:00"으로 멈춰 둔다. `autoStartsAt`(서버 시각)이 지났는데 `expiresAt`이 없으면 API-06을 한 번 다시 불러 `entry.expiresAt`을 받는다 (04 7절).
- 남은 시간: `useServerNow`로 `expiresAt - now`를 다시 계산하고 `mm:ss`로 올림한다. 막대는 남은 시간 / (`expiresAt - startedAt`). 60초 이하(`RESERVE_WARN_SEC`)면 빨간 상자와 "1분도 남지 않았어요. 시간이 끝나면 다시 줄을 서야 해요." (시안 ReserveLastMinute).
- 만료: 0초가 되거나 API-06이 `ENTRY_EXPIRED`면 예약 버튼을 잠그고 창 "예약 시간이 끝났어요" / "예약하려면 다시 줄을 서 주세요." / "확인" (팝업 상세로 `replace`, 시안 ReserveExpired). 0초에는 API-06을 한 번 불러 서버 판단을 받는다 (04 5절): `RESERVATION_CONFIRMED`면 완료 화면, `ENTRY_GRANTED`이고 `expiresAt`이 늦으면 창이 사라진다. 결과를 확인하는 중이면 창보다 확인 문구가 먼저다 (04 7절). 상세는 4단계의 만료 상자와 "다시 줄 서기"를 이미 보여준다.
- 매진 화면에서는 남은 시간 상자를 숨기고 만료 창을 띄우지 않는다 (시안 ReserveSoldOut).

### 예약 제출 (`useReserveSubmit`, 04 4절)

- 누르는 순간 잠그고 "예약하고 있어요". 같은 시간대의 미확정 제출이 없으면 `crypto.randomUUID()`로 키를 만들어 `{ key, slotId }`로 기억한다. 첫 요청은 바로 보낸다.

| 응답 | 처리 |
| --- | --- |
| 201·200 `RESERVATION_CONFIRMED` | `['me']`를 `RESERVATION_CONFIRMED`로 바꾸고 `entryStore.clear()`, 완료 화면으로 `replace` |
| 503 | 같은 키로 자동 재전송. 요약 카드에 "접속이 많아 다시 시도하고 있어요" / "화면을 그대로 두세요." |
| 500·502·504·시간 초과·끊김 | 결과 확인 루프. 요약 카드에 "예약 결과를 확인하고 있어요" / "다시 누르지 않아도 돼요." (시안 ReserveSubmitting) |
| 409 `REQUEST_IN_PROGRESS` | 다시 보내지 않고 결과 확인 루프 |
| 409 `SLOT_SOLD_OUT` | 오류 띠 "방금 마감된 시간대예요" / "남은 자리를 다시 불러왔어요. 다른 시간대를 골라 주세요." (시안 ReserveJustClosed). API-11 다시 조회, 고른 것과 키를 버리고 잠금을 푼다 |
| 409 `POPUP_SOLD_OUT` | 매진 화면 |
| 409 `ENTRY_NOT_STARTED` | API-10을 부른 뒤 같은 키로 다시 보낸다 |
| 403 `ENTRY_EXPIRED` | API-06으로 확정 예약부터 확인. 있으면 완료 화면, 없으면 만료 창 |
| 403 `NOT_ENTERED`, 표에 없는 4xx | API-06으로 다시 확인해 그 화면으로 (04 12절). 예약 화면에 남는 상태면 "처리하지 못했어요"와 잠금 풂 |
| 404 `TIME_SLOT_NOT_FOUND`, 409 `IDEMPOTENCY_KEY_REUSED` | "처리하지 못했어요", 시간대 다시 조회, 키를 버리고 잠금 풂 |

- 결과 확인 루프: 바퀴마다 `retryDelayMs` 간격. ① API-06 → `RESERVATION_CONFIRMED`면 완료 화면. 실패하거나 다른 code면 ② 같은 키, 같은 slotId로 API-12 → 성공이면 완료 화면, `REQUEST_IN_PROGRESS`면 다음 한 바퀴는 ①만, 마감·만료·`NOT_ENTERED`면 위 표, 5xx·시간 초과·끊김이면 다음 바퀴. 횟수 제한이 없고 화면을 떠나면 멈춘다. 새 키로 다시 보내지 않는다.
- 30초 넘게 이어지면 `FAILURE_STAGE.AFTER_RESERVE` 안내, 오프라인이면 "인터넷 연결을 확인해 주세요". 남은 시간은 그대로 흐른다 (늘리지 않음).

### 화면 (시안 Reserve 계열, 본문 최대 폭 1080px)

- 남은 시간 상자: `surface-sub` 바탕, "남은 예약 시간" + 40px 숫자 + "5분 안에 예약을 끝내 주세요. 시간이 끝나면 다시 줄을 서야 해요." + 6px 막대(`border` 바탕, `text` 막대). 60초 이하와 만료는 `danger` 색.
- 왼쪽: h1 "방문 시간대를 골라 주세요"(매진이면 "방문 시간대"), 날짜 버튼 84×60("12.20" / "일요일", `aria-pressed`), 시간대 격자(높이 76px 이상, "남은 자리 N", `LOW_SEATS` 이하면 `danger-text`, 마감은 `surface-sub`·취소선·"마감"·누를 수 없음, 고른 것은 2px `primary` 테두리·`primary-soft` 바탕·체크), "남은 자리는 예약 버튼을 누른 순간 줄어요. 고르는 동안에는 자리를 잡아 두지 않아요."
- 오른쪽 요약 카드: 팝업 이름과 장소(API-04. 상세에서 받은 캐시를 쓰고 없을 때만 한 번), "방문 시간대"(고르기 전 "시간대를 골라 주세요"), "동반 인원" "최대 N명까지 함께 올 수 있어요. 인원은 따로 고르지 않아요."(API-11의 `maxCompanions`), 진행 띠, "예약하기".
- 매진: "매진됐어요" / "모든 시간대가 마감돼 예약할 수 없어요." / "팝업 목록으로" (시안 ReserveSoldOut). 시간대는 모두 마감으로 보여준다.
- 만료 창: `role="alertdialog"`, `aria-modal="true"`, 열리면 "확인"에 초점.

### 가짜 서버 (`mocks/queueModel.js`, `mocks/reservationModel.js`)

- 입장: `autoStartsAt`은 입장 1분 뒤. API-10을 처음 받은 때와 `autoStartsAt` 중 빠른 쪽에서 시작하고, 제한 시간(기본 300초, 시나리오가 바꿈)이 지나면 `ENTRY_EXPIRED`. API-06의 `entry`에 `startedAt`, `expiresAt`, `remainingSeconds`가 실린다.
- API-07: `ENTRY_EXPIRED`면 `requeueFromTicketId`가 맞을 때 새 번호표, 없으면 403 `ENTRY_EXPIRED`. API-09: `ENTRY_EXPIRED`면 403 `ENTRY_EXPIRED`.
- API-10·11·12는 `X-Entry-Token`이 입장 토큰과 같아야 한다 (아니면 403 `NOT_ENTERED`). 만료면 403 `ENTRY_EXPIRED`.
- API-11: 팝업 상세(`POPUP_DETAILS`)의 시간대에 정해진 무늬로 남은 자리를 둔다 (마감, 적음, 넉넉함). 모두 0이면 409 `POPUP_SOLD_OUT`.
- API-12: 같은 키와 같은 slotId → 저장한 예약 200. 같은 키에 다른 slotId → 409 `IDEMPOTENCY_KEY_REUSED`. 이미 예약했으면 그 예약 200. 시작 전 409 `ENTRY_NOT_STARTED`, 고른 시간대 0이면 409 `SLOT_SOLD_OUT`(모두 0이면 `POPUP_SOLD_OUT`). 그 밖에는 자리를 하나 줄이고 201. 예약 상세(6단계 API-13·14)도 저장한다.
- 상태는 지금처럼 `sessionStorage`(`popeye.mock.queue`)에 둔다.

### MSW 시나리오 (`?mock=이름`, 5단계)

이름이 붙은 시나리오는 모두 팝업 502에 입장한 상태로 시작한다 (`seedEntry`). `?mock=off`로 초기화한다.

| 이름 | 동작 | 확인할 것 (14절) |
| --- | --- | --- |
| (없음) | 대기열 → 입장 → 예약 | 줄 서기 → 대기 → 입장 → 예약 → 완료 주소 |
| `entered` | 입장한 상태로 시작 | 예약 화면 바로 확인 |
| `slots-sold-out` | API-11 409 `POPUP_SOLD_OUT` | 매진 안내 |
| `slot-just-closed` | API-12 첫 요청에 그 시간대를 0으로 만들고 409 `SLOT_SOLD_OUT` | 문구, 시간대 갱신, 남은 시간 유지, 다음 제출은 새 키 |
| `reserve-timeout-saved` | API-12 첫 요청은 저장한 뒤 응답 없음 | 결과 확인 루프가 완료 화면으로, 예약 한 건 |
| `reserve-timeout-lost` | API-12 첫 요청은 저장 없이 응답 없음 | 같은 키로 다시 보내 성공 |
| `reserve-busy` | API-12가 503(HTML) 두 번 뒤 정상 | "접속이 많아 다시 시도하고 있어요", 같은 키 |
| `reserve-in-progress` | API-12 첫 요청이 저장하고 409 `REQUEST_IN_PROGRESS` | 다시 보내지 않고 API-06으로 완료 |
| `entry-not-started` | API-12 첫 요청 409 `ENTRY_NOT_STARTED` | API-10 뒤 같은 키로 다시 |
| `entry-start-busy` | API-10이 503 두 번 | "05:00"으로 멈췄다가 남은 시간 |
| `slots-down` | API-11이 40초 동안 503 | 30초 뒤 FN-11 안내, 회복 |
| `reserve-expires` | 제한 시간 10초 | 만료 창 → 상세의 만료 상자 → 다시 줄 서기 |

로그인 만료는 기존 `unauthorized`, 모든 API 장애는 기존 `busy`, `timeout`, `network-down`.

## 구현 순서

- [x] 1. `dev` 빨리 감기, `feat-reservation` 만들기, 이 계획 저장, 4단계 계획 상태 고침
- [x] 2. `queryData.js`, `loadFailed.js`, `popupQueries.js`, `headerContext.js` (옮기기만)
- [x] 3. `kst.js`, `ProgressBar.vue`
- [x] 4. 가짜 서버 모형, 핸들러, 시나리오
- [x] 5. `useQueueFlow.js` 캐시 한 줄
- [x] 6. `useReserveFlow.js`, `useReserveSubmit.js`, 화면 조각, `ReservePage.vue`
- [x] 7. 검증, 06 F와 05-design 기록, 계획 문서 상태 갱신

## 커밋 단위

각 커밋은 따로 허락받는다. 본문 마지막 줄은 `Refs:`다.

1. `docs: 5단계 예약 계획` (이 계획 + 4단계 계획 상태) (Refs: step-5)
2. `refactor(shared): 조회 응답 확인과 불러오기 실패 기억을 shared로` (Refs: FN-08)
3. `feat(shared): 예약 화면의 날짜·남은 시간 표시와 진행 막대 모양` (Refs: FN-08, FN-09)
4. `feat(mocks): 입장 제한 시간, 시간대, 예약 가짜 서버와 시나리오` (Refs: FN-08, FN-09)
5. `feat(queue): 입장 응답을 내 상태 캐시에 저장` (Refs: FN-07, FN-09)
6. `feat(reservation): 예약 화면과 결과 확인` (Refs: FN-08, FN-09)
7. `docs: 5단계에서 정한 것 기록` (Refs: step-5)

커밋하지 않은 `docs/sessions/2026-12-14-2338-step-3-4-browse-queue.md`는 따로 묻는다.

## 확인 방법

- 명령: `npm run lint`, `npm run test`(기존 60개), `npm run build`. gzip을 4단계(JS 56.63 kB, CSS 4.28 kB)와 비교하고 예약 화면 조각 크기를 적는다. 빌드에 MSW 코드가 없는지 본다.
- 가짜 예약 모형을 노드에서 직접 불러 확인: 같은 키 두 번 → 예약 한 건, 다른 slotId → `IDEMPOTENCY_KEY_REUSED`, 만료 뒤 `ENTRY_EXPIRED`, 매진.
- 브라우저: 내장 브라우저에서 서비스 워커가 또 등록되지 않으면 4단계처럼 페이지의 `fetch`를 확인하는 동안만 MSW `getResponse`로 바꾼다 (커밋하지 않음). 5173 개발 서버는 서산이 띄운 것이라 끄지 않는다.
  1. 정상 흐름: 입장 → 예약 화면, API-06 없음, API-11 1건 → 목록이 나온 뒤 API-10 1건, 남은 시간이 서버 기준으로 줄어듦. 시간대 고르기 → "예약하기"를 세 번 눌러도 API-12 1건, `Idempotency-Key`와 `X-Entry-Token`이 실림 → 완료 주소로 `replace`
  2. 위 시나리오 12줄 각각의 문구와 요청 (키가 같은지, 예약이 한 건인지)
  3. 다시 들어오기: 예약 화면에서 캐시를 지우고 다시 들어오면 API-06으로 같은 남은 시간 (기한이 늘지 않음). 로그아웃 상태 → 로그인 → 예약 화면. 입장하지 않고 예약 주소 → 맞는 화면
  4. 60초 이하 빨간 상자, 0초 만료 창 (결과 확인 중이면 확인 문구가 먼저)
  5. 시안 Reserve 7장과 스크린샷 비교
- 기준선: 대기 화면에서 예약 화면이 그려질 때까지의 요청 수 (API-11, API-10. API-04는 캐시가 없을 때만)
- 측정 못 할 수 있는 것: 실제 오프라인, 실제 새로고침(다시 들어오기로 흉내), 실제 탭 두 개

## 명세에 없어서 정한 것, 질문 (06 F-40부터 기록)

1. 대기 화면이 입장 응답을 `['me']`에 넣고, 예약 화면은 5초(`MY_STATUS_REUSE_MS`) 안이면 API-06 없이 쓴다.
2. API-10은 시간대 목록이 처음 그려진 직후 한 번. 응답 전에는 "05:00"으로 멈추고, `autoStartsAt`이 지나면 API-06을 한 번 부른다.
3. 0초에 만료 창을 띄우고 API-06 한 번으로 서버 판단을 받는다. 서버가 아직 유효하다고 하면 창을 거둔다.
4. `REQUEST_IN_PROGRESS` 뒤 "다음에는 1만 한다"는 다음 한 바퀴만 API-06만 하는 것으로 읽었다.
5. 예약 중 503 문구는 "접속이 많아 다시 시도하고 있어요" / "화면을 그대로 두세요."(FN-08 503 줄 + F-34), 결과를 모를 때는 시안 ReserveSubmitting 문구. 둘 다 요약 카드 안에 둔다.
6. `TIME_SLOT_NOT_FOUND`, `IDEMPOTENCY_KEY_REUSED`, 예약 화면에 남는 `NOT_ENTERED`는 "처리하지 못했어요"(F-7).
7. 예약 화면 머리말은 시안의 "OOO 예약" 대신 F-36대로 팝업 이름만.
8. 예약에 성공하면 `['me']`를 `RESERVATION_CONFIRMED`로 바꾸고 입장 토큰을 지운다 (상세로 돌아가면 바로 "이미 예약함").

## 변경 기록

- 2026-12-15 `ProgressBar`의 `tone` 이름: 계획의 "기본(대기)"를 `queue`로 정했다 (`queue` / `countdown` / `danger`).
- 2026-12-15 `popupQueries.js`는 `useLoadFailed`를 `shared/ui/loadFailed.js`에서 다시 내보낸다. 목록·상세 화면의 import를 고치지 않으려고 했다 (계획에 없는 파일을 건드리지 않음).
- 2026-12-15 매진 화면에서 "다시 연결하고 있어요"가 함께 보였다. vue-query는 다시 보내지 않는 실패(409)도 실패 횟수에 센다. 다시 보내는 중(실패 횟수가 있고 오류 상태가 아님)일 때만 연결 안내를 띄운다 (06 F-49).
- 2026-12-15 API-10 응답 직후 남은 시간이 "05:01"로 보였다. 남은 시간을 제한 시간보다 길게 보이지 않게 잘랐다 (06 F-48).
- 2026-12-15 API-12가 매진(`POPUP_SOLD_OUT`)을 주면 요약 카드에 고른 시간대가 남아 있었다. 시안 ReserveSoldOut대로 지운다.
- 2026-12-15 API-10을 마친 뒤에도 화면을 떠날 때 그 요청의 `AbortController`를 abort했다 (해는 없음). 끝나면 지운다.
- 2026-12-15 `failTimes`(시나리오)가 MSW의 요청 정보를 넘기게 고쳤다. `slot-just-closed`가 고른 시간대를 읽어야 해서다.

## 검증 결과

- `npm run lint` 통과, `npm run test` 6개 파일 60개 통과 (새 테스트 없음), `npm run build` 통과
- 빌드 gzip: `index.html` 0.26 kB, 처음 받는 JS 56.92 kB (4단계 56.63 kB, +0.29 kB. 머리말이 쓰는 `queryData.js`가 처음 묶음에 들어감), CSS 4.54 kB (4단계 4.28 kB). 예약 화면 조각 6.78 kB. 빌드 결과에 MSW 코드 없음
- 가짜 예약 모형을 Vitest 임시 파일로 직접 불러 확인하고 지웠다: 입장 토큰 없음 403 `NOT_ENTERED`, 시작 전 409 `ENTRY_NOT_STARTED`, API-10 두 번 → 같은 기한(남은 초만 줄어듦), 마감 시간대 409 `SLOT_SOLD_OUT`, 없는 시간대 404, 같은 키 두 번 → 예약 한 건(201 → 200), 같은 키 다른 slotId 409 `IDEMPOTENCY_KEY_REUSED`, 다른 키 → 기존 예약 200, 10초 제한 뒤 API-06 `ENTRY_EXPIRED`·API-12/07/09 403 `ENTRY_EXPIRED`, 이전 번호표로 다시 줄 서기 201, 입장 1분 뒤 자동 시작, 모두 마감이면 API-11·12 409 `POPUP_SOLD_OUT`
- 브라우저: 내장 브라우저에서 MSW 서비스 워커가 이번에도 등록되지 않았다(404). 페이지의 `fetch`를 확인하는 동안만 실제 MSW 핸들러와 시나리오(`getResponse`)로 바꿨다 (커밋하지 않음). 로그인은 응답 예시의 로그인 데이터를 저장소에 넣어 흉내 냈다.
  - 정상 흐름(팝업 502): 줄 서기 → 대기 → API-09 → 예약 화면. 예약 화면에 들어오며 API-05, API-11, API-10만 보냄(API-06·API-04 없음). "13:00–14:00"을 고르면 요약에 "12.19(토) 13:00–14:00". "예약하기"를 세 번 눌러도 API-12 1건, 6ms 뒤 "예약하고 있어요"로 잠김. 요청에 `Idempotency-Key`, `X-Entry-Token`, `Authorization`. 201 뒤 완료 주소로 `replace`(방문 기록 수 그대로), `['me']`는 `RESERVATION_CONFIRMED`, 입장 토큰 지워짐
  - 다시 들어오기(캐시와 입장 토큰을 지우고): API-06이 준 기한으로 바로 "04:47"(나가기 전 "04:49"), API-11·10에 API-06이 준 토큰이 실림. 기한이 늘지 않음. 캐시가 없을 때 API-04는 머리말과 요약 카드가 한 건을 나눠 씀
  - `slot-just-closed`: 409 뒤 "방금 마감된 시간대예요" / "남은 자리를 다시 불러왔어요. 다른 시간대를 골라 주세요.", API-11 다시 조회해 13:00이 마감, 고른 것이 지워짐. 다음 제출(14:00)은 새 키로 201
  - `reserve-timeout-saved`: 10.2초에 시간 초과 → "예약 결과를 확인하고 있어요" / "다시 누르지 않아도 돼요." → 11.1초 API-06 `RESERVATION_CONFIRMED` → 완료 화면. 가짜 서버의 예약 1건
  - `reserve-timeout-lost`: 시간 초과 뒤 11.3초 API-06(`ENTRY_GRANTED`) → 같은 키로 API-12 201. 예약 1건
  - `reserve-busy`: 503 두 번 동안 "접속이 많아 다시 시도하고 있어요" / "화면을 그대로 두세요.", 같은 키로 1.05·2.10초 뒤 다시 보내 201
  - `reserve-in-progress`: 409 뒤 다시 보내지 않고 1.1초 뒤 API-06으로 완료
  - `entry-not-started`: 409 → API-10 → 같은 키로 201
  - `entry-start-busy`: API-10 503 두 번(0.99·2.26초 간격) 동안 "05:00"으로 멈춤, 성공 뒤 줄어듦
  - `slots-down`: 목록이 없는 동안 "다시 연결하고 있어요" / "화면을 그대로 두세요.", API-11 간격 1.09·1.86·4.15·7.64·8.24·11.74초, 30.2초에 "연결이 불안정해요. 아직 예약되지 않았어요" / "남은 자리를 다시 불러오고 있어요. 남은 예약 시간은 계속 흘러요.", 43.1초에 회복해 띠가 사라지고 API-10
  - `slots-sold-out`: "매진됐어요" / "모든 시간대가 마감돼 예약할 수 없어요." / "팝업 목록으로", 남은 시간 상자 없음. API-12가 `POPUP_SOLD_OUT`을 줄 때도 같은 화면, 시간대는 모두 마감(시안 ReserveSoldOut과 같은 구성)
  - `reserve-expires`: 처음부터 빨간 상자 "1분도 남지 않았어요. 시간이 끝나면 다시 줄을 서야 해요.", 0초에 API-06 한 번과 만료 창 "예약 시간이 끝났어요" / "예약하려면 다시 줄을 서 주세요.", "확인"에 초점, 뒤 화면 `inert`, 예약하기 잠김. "확인" → 상세로 `replace`(방문 기록 수 그대로), 상세에 만료 안내와 "다시 줄 서기"
  - 결과 확인 중 만료: 10초 제한에서 API-12가 502를 주는 동안 0초가 되어도 창 없이 "예약 결과를 확인하고 있어요" 유지, 서버가 403 `ENTRY_EXPIRED`를 준 뒤 API-06으로 확정 예약이 없음을 확인하고 창 (15.5초)
  - API-10이 응답하지 않을 때: `autoStartsAt`(2초 뒤)이 지나자 API-06 한 번으로 기한을 받아 남은 시간이 흐름
  - 403 `NOT_ENTERED`: API-06(입장함) 뒤 "처리하지 못했어요"와 잠금 풂. 409 `IDEMPOTENCY_KEY_REUSED`: "처리하지 못했어요", 시간대 다시 조회, 고른 것 지움
  - 주소로 들어오기: 번호표 없음 → 상세, 이미 예약(`my-reserved`) → 완료 화면, 번호 지나감(`turn-missed`) → 대기 화면
  - 시안 Reserve, ReserveSubmitting, ReserveSoldOut, ReserveExpired와 스크린샷 비교 (내장 브라우저 폭 800px)
- 기준선: 대기 화면에서 예약 화면이 그려질 때까지 요청 3건 (API-05, API-11, 목록 뒤 API-10). API-04는 상세를 거쳐 오면 0건
- 측정 안 함: 실제 오프라인, 실제 새로고침(캐시를 지우고 다시 들어오기로 흉내), 실제 탭 두 개, 30초 넘는 예약 결과 확인의 FN-11 띠(같은 `useFailureNotice`), `unauthorized` 시나리오(4단계에서 확인한 공통 흐름)
