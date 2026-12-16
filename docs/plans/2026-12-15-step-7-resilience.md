# step-7 장애 점검 (FN-11) 계획

- 작성일: 2026-12-15
- 상태: 완료. `dev`에 합쳐짐 (PR #9, `bc4d854`)
- 브랜치: `feat-resilience` (`dev`에서 분기. 로컬 `dev`가 `e72870b`라 먼저 `origin/dev` `95d2d3c`(PR #8까지)로 빨리 감기)
- 관련 문서: `docs/02-screens.md` FN-11, `docs/04-resilience.md` 8·10·11·14절, `docs/06-open-questions.md` E-3, F-8, F-9

## Context

07-plan 7단계의 완료 기준은 "04 14절의 시나리오 중 안내 없이 끝나는 화면이 없다"(NFR-06)다. 1~6단계에서 단계별 시나리오는 확인했지만 전체를 한 번에 돌려 본 적이 없고, 코드를 읽어 보니 다음 빈 곳이 있다.

1. **`public/fallback.html`이 없다.** FN-11 "화면 파일을 받지 못함"의 안내 페이지다. 또 index.html은 받았는데 첫 JS를 받지 못하면(배포 직후 옛 index.html 등) 흰 화면만 남는다 → index.html 감시를 넣기로 정함 (서산 답변).
2. **실제 오프라인에서 안내가 빠진다.** vue-query v5는 `offline` 이벤트 뒤 조회를 보내지 않고 멈춘다(`fetchStatus: 'paused'`, `retryer.js`의 `canFetch`). 실패 횟수가 늘지 않으니:
   - 대기 화면: 안내 없음, "2초마다 새로 확인해요"가 그대로 남음 (`useQueueFlow`는 `failureCount`만 봄)
   - 예약 화면: 시간대·내 상태 조회가 멈춰도 안내 없음 (`useReserveFlow`의 `retrying`)
   - 목록·상세·마이페이지·예약 완료: 받은 내용이 없으면 제목만 있는 빈 화면
   - (줄 서기·입장·예약 제출처럼 `retryUntilDone`으로 직접 보내는 요청은 실패로 잡혀 이미 "인터넷 연결을 확인해 주세요"가 나온다)
3. **30초 FN-11 안내를 확인할 시나리오가 없는 단계가 있다.** "대기 중"(API-08이 계속 실패)과 "예약 버튼을 누른 뒤"(결과 확인이 30초 넘게 이어짐). 6단계 기록에 "측정 안 함"으로 남아 있다.

## 범위

- 하는 것: 위 1~3을 메우고, 04 14절 16개 + FN-11 표의 나머지 줄을 전부 돌려 결과를 계획 문서에 표로 남긴다.
- 하지 않는 것: 새 테스트 (요청 시에만), 개선 후보(P1~P3), CloudFront 설정(E-1~E-3), 내장 브라우저 MSW 서비스 워커 원인 조사, 8단계 이후 화면.
- 점검 중에 새 빈 곳을 찾으면 **고치기 전에 멈추고 목록으로 알린 뒤 승인받는다** (변경 기록에 적음).

## 바꿀 파일

| 파일 | 새로/수정 | 무엇을 |
| --- | --- | --- |
| `docs/plans/2026-12-15-step-7-resilience.md` | 새로 | 이 계획 |
| `public/fallback.html` | 새로 | 외부 파일 없는 한 장. 인라인 CSS·SVG·스크립트, 시스템 글꼴. Crash 카드 모양(가운데 카드, 56px 원 아이콘, 22px 제목)과 `styles.css` 토큰 색을 값으로 옮김 |
| `index.html` | 수정 | `<head>` 맨 앞에 인라인 감시 스크립트 (아래) |
| `src/shared/ui/failureNotice.js` | 수정 | `isQueryPaused(query)`, `usePausedNotice(query)` 추가 |
| `src/features/queue/useQueueFlow.js` | 수정 | `connectionFailing`에 `me`·`queueStatus`가 멈춘 경우 포함 |
| `src/features/reservation/useReserveFlow.js` | 수정 | `retrying(query)`에 멈춘 경우 포함 |
| `PopupListPage.vue`, `PopupDetailPage.vue`, `MyPage.vue`, `ReservationCompletePage.vue` | 수정 | 받은 내용 없이 멈춰 있으면 `NoticeBand`로 오프라인 안내 (LoadFailed보다 먼저) |
| `src/mocks/scenarios.js` | 수정 | `status-down`, `reserve-down` 추가 |
| `docs/04-resilience.md` | 수정 | 14절 표에 두 줄 ("API-08이 40초 동안 실패", "예약 결과 확인이 30초 넘게 이어짐") |
| `docs/06-open-questions.md` | 수정 | F-55~ (아래 "정한 것") |

### 구현 요점

- **감시 스크립트 (`index.html`)**: `window`에 capture 단계 `error` 리스너. 대상이 `<script>` 또는 `<link rel="modulepreload">`이고 `#app`이 아직 비어 있으면(=앱이 그려지기 전) 보던 경로(`pathname + search`)를 `sessionStorage['popeye.fallbackFrom']`에 두고 `location.replace('/fallback.html')`. 앱이 그려진 뒤의 화면 조각 실패는 지금처럼 `errorReporting.js`의 Crash 안내(F-8)가 맡는다. CSS 실패는 앱이 동작하므로 보내지 않는다. 빌드 결과에서 Vite가 넣는 진입 스크립트보다 앞에 있는지 확인한다.
- **`fallback.html` 버튼**: 누르는 순간 잠금. CloudFront가 원래 주소에서 이 페이지를 보여준 경우(경로가 `/fallback.html`이 아님)는 `location.reload()`, 감시 스크립트가 보낸 경우는 저장한 경로로 `location.replace` (`/`로 시작, `//`·`/\` 아님 — F-21 규칙. 없으면 `/`). 자동 재시도 없음 (FN-11 "자동으로 하는 일: 없음").
- **멈춘 조회 (`failureNotice.js`)**:
  ```js
  export const isQueryPaused = (query) => query.fetchStatus.value === 'paused';
  // 화면 조회: 받은 내용 없이 멈춰 있으면 OFFLINE_NOTICE, 아니면 null
  export const usePausedNotice = (query) => computed(() => (
    isQueryPaused(query) && query.data.value === undefined ? OFFLINE_NOTICE : null));
  ```
  흐름 화면은 멈춤을 실패로 보고 기존 `useFailureNotice`에 넘긴다 → 오프라인이면 곧바로 `OFFLINE_NOTICE`, 대기 화면 갱신 줄은 "다시 연결하고 있어요". 연결이 돌아오면 vue-query가 멈춘 조회를 이어서 보내고 성공하면 안내가 지워진다. `features/queue`는 shared만 불러온다 (P1 유지).
- **시나리오**: 기존 `failFor`, `badGatewayHtml`, `hang`, `seedOpenEntry`를 재사용.
  - `status-down`: API-08이 첫 요청부터 40초 동안 502(HTML). 상세(502)에서 줄 서기로 들어가 확인.
  - `reserve-down`: API-12가 첫 요청부터 40초 동안 응답 없음(저장 안 함), 그 뒤 정상. 입장한 상태로 시작.
  - 40초는 기존 `TICKET_DOWN_MS`, `SLOTS_DOWN_MS`처럼 상수로.

## 구현 순서

- [x] 1. `dev` 빨리 감기, `feat-resilience` 만들기, 계획 저장
- [x] 2. `fallback.html`, `index.html` 감시
- [x] 3. 멈춘 조회 안내 (`failureNotice.js`, 대기·예약 흐름, 화면 조회 4개)
- [x] 4. 시나리오 두 개
- [x] 5. `lint`·`test`·`build`
- [x] 6. 전체 점검 (아래 표), 결과 기록. 새 빈 곳은 멈추고 승인
- [x] 6-1. 점검에서 찾은 F-59 수정 (12-15 승인)
- [x] 7. 문서(04 14절, 06 F, 계획 결과)

## 커밋 단위

1. `docs: 7단계 장애 점검 계획`
2. `feat(app): 화면 파일을 받지 못했을 때의 안내 페이지` (fallback.html, index.html)
3. `fix(shared): 연결이 끊겨 멈춘 조회에도 오프라인 안내` (helper + 대기·예약 흐름 + 화면 조회 4개)
4. `feat(mocks): 대기 현황과 예약 결과 확인이 30초 넘게 실패하는 시나리오`
5. `fix(reservation): 예약 결과 확인 중 위쪽 연결 안내 숨김` (F-59)
6. `docs: 7단계에서 정한 것 기록`

모두 `Refs: FN-11`. 커밋마다 따로 허락받는다.

## 확인 방법

- 명령: `npm run lint`, `npm run test`(기존 60개), `npm run build`. gzip을 6단계(JS 57.05 kB, CSS 4.66 kB)와 비교, `dist/fallback.html` 크기, 빌드 결과에 MSW 코드 없음.
- 브라우저: 서산이 띄운 5173 개발 서버를 내장 브라우저로 연다. 서비스 워커가 안 되면 지난 단계처럼 `fetch`를 MSW `getResponse`로 바꿔 끼운다 (커밋 안 함, 끝나면 되돌림).

| # | 확인할 것 | 방법 |
| --- | --- | --- |
| 1 | 정상 흐름 줄 서기 → 대기 → 입장 → 예약 → 완료 | 시나리오 없음 |
| 2 | API-07 503×3 | `ticket-busy` |
| 3 | API-07 40초 실패, 30초에 FN-11 | `ticket-down` |
| 4 | API-07 시간 초과 | `ticket-timeout` |
| 5 | API-08 5번에 한 번 502 | `status-flaky` |
| 6 | `NOT_YOUR_TURN` | `not-your-turn` |
| 7 | `TURN_MISSED` | `turn-missed` |
| 8 | API-11 `POPUP_SOLD_OUT` | `slots-sold-out` |
| 9 | API-12 `SLOT_SOLD_OUT` | `slot-just-closed` |
| 10 | API-12 시간 초과, 저장됨 | `reserve-timeout-saved` |
| 11 | API-12 시간 초과, 저장 안 됨 | `reserve-timeout-lost` |
| 12 | 예약 제한 시간 만료 | `reserve-expires` |
| 13 | 로그인 만료 401 → 보던 화면 복귀 | `unauthorized` |
| 14 | 서버 시각 +3분 | `opening-soon` |
| 15 | 오프라인 (대기·예약·상세 줄 서기·목록·마이페이지) | `navigator.onLine`을 false로 바꾸고 `offline` 이벤트, `fetch`는 TypeError. 되돌린 뒤 `online` 이벤트로 이어가는지 |
| 16 | 화면 코드 오류 → Crash, API-18 한 번 | 컴포넌트의 render를 던지게 바꾸고 갱신 |
| 17 | FN-11 대기 중 30초 | `status-down` (새) |
| 18 | FN-11 예약 전 30초 | `slots-down` |
| 19 | FN-11 예약 후 30초 | `reserve-down` (새) |
| 20 | 목록·상세·마이페이지·예약 완료 실패 | `busy`, `timeout`, `network-down` |
| 21 | 앱이 그려진 뒤 화면 조각 실패 → Crash(load) | 실패하는 loader로 라우트를 더해 이동 |
| 22 | `fallback.html`, 감시 스크립트 | 직접 열기(외부 요청 0건). 실제 `index.html`을 받아 진입 스크립트만 없는 주소(404)·HTML 주소(MIME 오류)로 바꿔 iframe에서 열고 `/fallback.html`로 가는지, 버튼이 원래 경로로 가는지 |

각 줄에 "안내가 나오고 보던 내용이 남는가", "안내 없이 끝나는 화면인가"를 적고 실제 숫자만 옮긴다.

## 명세에 없어서 정한 것 (06 F에 적음)

- **fallback.html 문구** (새로 씀, 해요체): 제목 "화면을 불러오지 못했어요", 설명 "번호와 예약은 그대로예요. 잠시 뒤 다시 불러와 주세요.", 버튼 "다시 불러오기", 맨 위 "POP-EYE" 글자. 시안 없음(05-design 5절) → Crash 모양을 따름.
- **index.html 감시**: 앱이 그려지기 전 JS 실패만 fallback으로 (서산 결정, 12-15). 그 뒤는 F-8.
- **멈춘 조회**: vue-query가 오프라인으로 멈춘 조회를 실패와 같이 본다. F-9("실패가 이어지는 작업이 있을 때만")의 "작업"에 멈춘 조회를 넣는다. 화면 조회는 받은 내용이 없을 때만 안내.
- **새 시나리오 두 개**: 이름과 40초.

## 일정

07-plan의 12/15 목표는 7·8·9단계다. 7단계 점검이 길어지면 "밀리면 빼는 순서"대로 8단계(팝업 관리)를 먼저 미루고, 그때 알린다.

## 결과

- 명령: `lint` 통과, `test` 60개 통과 / 0개 실패 (새 테스트 없음), `build` 통과. 빌드 결과에 MSW 코드 없음
- 빌드 gzip: `index.html` 0.71 kB (6단계 0.26 kB, 감시 스크립트), 처음 받는 JS 57.08 kB (6단계 57.05 kB), CSS 4.67 kB (6단계 4.66 kB). 예약 화면 조각 6.79 kB, `failureNotice` 조각 1.46 kB. `fallback.html` 5.0 kB (`gzip -c`로 2.0 kB, 외부 요청 0건)
- 브라우저: 서산이 띄운 5173 개발 서버. 서비스 워커 등록은 이번에도 실패해 페이지의 `fetch`를 MSW `getResponse`로 바꿔 끼워 확인했다 (커밋 안 함, 끝난 뒤 되돌리고 로그아웃, `popeye.*` 세션 값 지움). 오프라인은 `navigator.onLine`을 false로 바꾸고 `offline` 이벤트를 보내고 `fetch`가 TypeError를 던지게 했다. 시각은 시나리오를 고른 뒤 첫 확인 시점 기준이다

| # | 확인할 것 | 결과 | 안내 없이 끝남 |
| --- | --- | --- | --- |
| 1 | 정상 흐름 | 누른 지 1ms에 API-07 201. 대기 16.1초(번호 8개) 동안 API-08 9건(2.0초 간격), 16.07초에 API-09, 17.0초에 예약 화면. "예약하기" 20ms 뒤 "예약하고 있어요"로 잠김, API-12 201 한 건, 완료 화면 | 없음 |
| 2 | `ticket-busy` | 20ms 뒤 "번호표 발급 중"으로 잠김. "접속이 많아 다시 시도하고 있어요 / 화면을 그대로 두세요.". 재시도 간격 1.02·1.90·4.61초, 7.53초에 201, 대기 화면 | 없음 |
| 3 | `ticket-down` | 30.26초에 FN-11 "접속이 많아 번호표를 받지 못했어요 / 화면을 그대로 두면 계속 시도할게요.". 간격 1.19·1.94·3.30·7.73·8.28·11.83·9.53초, 43.8초에 201, 대기 화면 | 없음 |
| 4 | `ticket-timeout` | 10.0초에 "다시 시도하고 있어요 / 화면을 그대로 두세요.", 10.9초에 201, 대기 화면 | 없음 |
| 5 | `status-flaky` | 5번째 조회 502에서 현재 번호(3,103) 유지, 갱신 줄 "다시 연결하고 있어요", 0.95초 뒤 200 | 없음 |
| 6 | `not-your-turn` | 16.04초 403 뒤 대기 화면 그대로, 18.04초에 API-09 다시 → 예약 화면 | 없음 |
| 7 | `turn-missed` | "이미 지나간 번호예요"와 다시 줄 서기. 4초 동안 API-08 0건. 다시 줄 서기 → 새 번호로 대기 | 없음 |
| 8 | `slots-sold-out` | "매진됐어요 / 모든 시간대가 마감돼 예약할 수 없어요." + 팝업 목록으로 | 없음 |
| 9 | `slot-just-closed` | "방금 마감된 시간대예요" 띠, 고른 시간대가 "마감", 남은 시간 04:59 → 04:58(다시 시작 안 함), 다음 제출은 새 키로 201 | 없음 |
| 10 | `reserve-timeout-saved` | 10.0초에 "예약 결과를 확인하고 있어요", 11.2초에 API-06으로 완료 화면. 예약 1건 | 없음 |
| 11 | `reserve-timeout-lost` | 10.0초에 같은 문구, 10.9초에 같은 키로 201, 완료 화면. 예약 1건 | 없음 |
| 12 | `reserve-expires` | 0초에 만료 창, "확인"에 초점, 예약 버튼 잠김, API-06 한 번. 확인 → 팝업 상세 | 없음 |
| 13 | `unauthorized` | 마이페이지 → `/login?redirect=/my` → 로그인 → 마이페이지. 대기 화면 → `/login?redirect=/popups/502/queue` → 로그인 → 같은 번호(3,108) | 없음 |
| 14 | `opening-soon` | 상세가 "00:00:29", 버튼 "10:05에 열려요"(꺼짐, 기기 시각보다 3분 뒤) → 30.1초에 "줄 서기" 켜짐 | 없음 |
| 15 | 오프라인 | 대기: 5초 동안 요청 0건, "인터넷 연결을 확인해 주세요" + 갱신 줄 "다시 연결하고 있어요" → 연결되면 즉시 API-05·06·08, 띠 사라짐. 예약 화면: 같은 띠. 상세 줄 서기: 바로 같은 안내, 버튼 잠김, 연결되면 대기 화면. 목록 2쪽: 1쪽 목록을 두고 띠 → 연결되면 2쪽. 마이페이지·예약 완료: 띠 → 연결되면 내용 | 없음 (수정 뒤) |
| 16 | 화면 코드 오류 | Crash 카드 "화면을 다시 불러올게요 / 번호와 예약은 그대로예요.", API-18 202 한 번(이메일·전화번호 지움), 같은 오류는 다시 보내지 않음 | 없음 |
| 17 | `status-down` (새) | 내 번호 그대로, 현재 번호 "–", "다시 연결하고 있어요", 30.30초에 FN-11 "연결이 불안정해요. 내 번호는 그대로예요". 간격 0.94·2.18·4.23·8.25·11.42·11.70·10.41초, 49.1초에 회복 → 차례가 지나 있어 바로 입장 → 예약 화면 | 없음 |
| 18 | `slots-down` | "다시 연결하고 있어요 / 화면을 그대로 두세요." → 첫 요청 약 30초 뒤 FN-11 "연결이 불안정해요. 아직 예약되지 않았어요", 48.0초 회복, 그 뒤 API-10. 그동안 남은 시간 05:00 | 없음 |
| 19 | `reserve-down` (새) | 10.2초부터 "예약 결과를 확인하고 있어요 / 다시 누르지 않아도 돼요."(30초가 지나도 같은 문구, F-44). API-12 네 번 모두 같은 키, 53.5초에 201 → 완료. 예약 1건 | 없음 |
| 20 | 화면 조회 실패 | `busy`, `network-down`, `timeout`(10초 뒤)에서 목록·상세·마이페이지·예약 완료 모두 "…불러오지 못했어요"와 다시 시도. 대기·예약 화면은 `busy`에서 "다시 연결하고 있어요 / 화면을 그대로 두세요." | 없음 |
| 21 | 앱이 그려진 뒤 화면 조각 실패 | 보던 목록 위에 Crash 안내, API-18 `RESOURCE_LOAD_ERROR` 한 번, 다른 화면으로 옮기면 지워짐 | 없음 |
| 22 | `fallback.html`, 감시 스크립트 | 직접 열면 외부 요청 0건. 버튼은 누르는 순간 잠기고 저장한 `/popups/502?x=1`로, `//evil.example/x`는 `/`로. 개발 서버가 준 실제 `index.html`에서 진입 스크립트를 404 주소와 HTML 주소(MIME 오류)로 바꾸면 둘 다 `/fallback.html`로 감. 앱이 그려진 뒤의 `<script>` 실패에는 보내지 않음 | 없음 |

- 점검에서 찾은 것: 예약 결과를 확인하는 동안 시간대 조회도 실패하면 30.3초에 위쪽 "연결이 불안정해요. 아직 예약되지 않았어요"와 아래쪽 "예약 결과를 확인하고 있어요"가 함께 떴다 (F-59). 고친 뒤 같은 조건에서 33초 동안 "예약 결과를 확인하고 있어요"만 보였고, 그때 오프라인으로 바꾸면 "인터넷 연결을 확인해 주세요" 하나만 보였다. 제출 전 오프라인에서는 위쪽 띠가 그대로 나온다
- 측정 안 함: 고치기 전의 오프라인 화면(요청이 0건이라 실패 횟수가 늘지 않는 것만 확인), 실제 네트워크 끊김, 빌드 결과를 브라우저에서 연 감시 스크립트, CloudFront, 탭 두 개

## 변경 기록

- 12-15: 점검 6번 중 F-59(예약 결과 확인 중 위쪽 연결 안내가 함께 뜸)를 찾아 멈추고 알렸다. 서산 승인으로 `useReserveFlow`의 위쪽 안내를 결과 확인 중에는 띄우지 않게 고쳤다. 커밋 5번을 이 수정으로 채웠다
