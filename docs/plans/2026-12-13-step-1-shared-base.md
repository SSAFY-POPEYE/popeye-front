# step-1 공통 기반 계획

- 작성일: 2026-12-13
- 상태: 완료 (커밋 13개, PR #1 `dev` ← `feat-shared-base` https://github.com/SSAFY-POPEYE/popeye-front/pull/1)
- 브랜치: `feat-shared-base` (`dev`에서 분기. `dev`와 `main`은 같은 커밋 `3fede2c`)
- 관련 문서: `docs/07-plan.md` 1단계·2절, `docs/04-resilience.md` 1~3·5·8·11~14절, `docs/03-api.md` 1~6절, `docs/02-screens.md` 3절·FN-11, `docs/05-design.md` 2~3절, 시안 artifact "뽀빠이(POP-EYE) 화면 디자인"

## 배경

07-plan 1단계(목표일 12/13)를 진행합니다. 2단계부터 나올 화면은 모두 이 기반을 씁니다. 재시도 간격, 실패 종류 구분, 서버 시각, 장애 안내, 화면 오류 로그가 여기에 들어갑니다. 이 프로젝트의 핵심인 "실패했을 때의 동작"이 이 기반 위에서 돌아가므로 화면 작업보다 먼저 만듭니다.

이번 세션에서 정한 것:
- 코드 스타일 정리는 이 브랜치의 첫 커밋으로 합니다.
- 07-plan 2절 가운데 1단계 몫인 테스트 다섯 가지를 씁니다.
- 시안은 claude-artifacts 커넥터로 직접 읽을 수 있습니다 (slug `bd37bb87-…`, `project/*.dc.html` 35장). 05-design에는 "Claude Code는 열 수 없다"고 적혀 있어서 이 문장을 고칩니다.

## 범위

**하는 것**
- 기존 코드에 세미콜론을 붙이고 `routes.test.js`의 `for...of`를 `forEach`로 바꿉니다 (동작 변경 없음)
- `config.js`: 04 13절의 값을 모두 넣습니다. `QUEUE_POLL_INTERVAL_MS`는 문서 이름인 `QUEUE_POLL_MS`로 바꿉니다 (아직 쓰는 곳 없음)
- `retryPolicy.js`: `isRetryable`, `retryDelayMs`, 요청 종류별 재시도 표 `isRetryableFor`, 재시도 루프 `retryUntilDone`
  - 재시도 루프는 횟수 제한이 없습니다. `AbortSignal`이 오면 멈추고, `online` 이벤트가 오면 기다리지 않고 바로 다시 시도합니다
- `http.js`: `request()`와 `ApiError`(kind `http`|`timeout`|`network`)
  - HTML이나 빈 본문을 받아도 해석 오류를 내지 않습니다
  - `Retry-After`는 초 단위와 HTTP 날짜를 모두 해석합니다
  - 시간 제한은 `AbortController`로 겁니다
  - 헤더는 필요한 API에만 붙입니다. API-08은 헤더 없이 `credentials: 'omit'`으로 보냅니다
  - 응답에 `serverTime`이 있으면 `serverClock`에 알립니다
  - `configureHttp({ getAccessToken, getEntryToken })`로 토큰을 꽂습니다. 실제 연결은 2단계에서 합니다
- `endpoints.js`: API 18개의 함수, 각 API의 요청 종류(04 1절 표), 응답 모양 JSDoc `@typedef`
- `errors.js`: 03-api 4절의 22개 code와 기반시설 code 4개를 표 하나로 둡니다 (상태, 처리 종류, 명세 문구)
  - 모르는 code를 받았을 때의 기본 처리도 여기에 둡니다
- `myStatus.js`: API-06의 code 7개를 화면(라우트 이름) 표로 둡니다. 모르는 code에도 기본 처리를 둡니다
  - `features/queue`와 `features/reservation`이 둘 다 쓰므로 `shared/api`에 둡니다
- `serverClock.js`: 서버 시각을 맞추고 읽습니다 (`performance.now` 기준, 왕복 시간의 절반을 더함)
  - 한 번도 맞추기 전에는 기기 시계를 씁니다 (C-6)
  - 앱 시작, `visibilitychange`, `online` 때 다시 맞춥니다. 실패하면 화면을 막지 않고 조용히 다시 시도합니다
- `queryClient.js`
  - 조회 기본값: `retry`는 retryPolicy의 함수입니다. 흐름 조회(API-05·06·08·11)만 다시 보내고 화면 조회는 보내지 않습니다. `retryDelay`는 `retryDelayMs`입니다
  - 변경 요청의 기본값은 `retry: false`입니다
- 장애 안내 UI. 색과 모양은 시안을 따릅니다
  - `NoticeBand`: 정보, 주의(도는 표시), 오류
  - `LoadFailed`: "불러오지 못했어요"와 다시 시도
  - `CrashNotice`: "화면을 다시 불러올게요"와 다시 불러오기
  - `BaseButton`: 주 버튼, 보조 버튼, 진행 중, 꺼짐
  - `AppIcon`: 정보, 경고, 도는 표시, 다시 불러오기 아이콘
- `failureNotice.js`: FN-11 단계별 문구 표와 `useFailureNotice(stage)`, `useOnline()`
  - 실패가 30초를 넘으면 그 단계의 안내를 보여줍니다
  - 오프라인이면 30초를 기다리지 않고 "인터넷 연결을 확인해 주세요"를 보여줍니다
  - 성공하면 안내를 지웁니다
- 전역 오류 처리와 API-18
  - 잡는 곳: `app.config.errorHandler`, `error`, `unhandledrejection`, `vite:preloadError`, `router.onError`
  - 화면을 그릴 수 없는 오류면 `RouterView` 자리에 Crash 카드를 띄웁니다
  - API-18로 보낼 때는 개인정보를 지우고, 길이를 자르고, 세션 안에서 같은 메시지는 한 번만 보냅니다. 실패는 무시합니다
- MSW
  - `mocks/fixtures`: API 18개의 성공 예시, API-06 상태 7개의 예시, 오류 본문 만들기 함수. 한 벌만 두고 핸들러와 테스트가 같이 씁니다
  - 18개 핸들러는 예시를 그대로 돌려줍니다. API-05만 현재 시각을 돌려줍니다
  - `?mock=이름` 시나리오 장치를 만들고, 1단계에서는 4개를 넣습니다: `busy`(모든 API 503, HTML 본문), `timeout`(응답 없음), `network-down`(전송 실패), `server-time-ahead`(+3분)
- 테스트 5개: `retryPolicy`, `http`, `serverClock`, `myStatus`, `errors`
- 문서
  - 05-design: 시안 위치와 읽는 방법, 시안에서 가져온 색 토큰 5개
  - 06 F: 1단계에서 정한 것
  - 계획 문서 저장

**하지 않는 것**
- 401 `UNAUTHORIZED`를 받았을 때의 로그인 이동, 토큰 저장소, 로그인 가드 (2단계)
- 상태가 바뀌는 정상 흐름 MSW (번호 증가, 입장, 예약 상태 변화)와 기능별 실패 시나리오 (4·5단계, 해당 화면과 함께)
- `fallback.html` (7단계)
- `eslint.config.js`, `vite.config.js`의 세미콜론 정리. 설정 파일이라 따로 허락이 필요해서 이번 범위에서 뺍니다
- `.idea/`를 `.gitignore`에 넣을지 정하는 일

## 바꿀 파일

| 파일 | 새로 만듦 / 수정 | 무엇을 |
| --- | --- | --- |
| `src/app/{main,queryClient,router,routes,routes.test}.js`, `App.vue`, `src/mocks/{browser,handlers,mockedApis}.js`, `src/shared/config.js` | 수정 | 세미콜론, `forEach` (style 커밋) |
| `src/shared/config.js` | 수정 | 04 13절 값, 이름 `QUEUE_POLL_MS`, API-18 길이 상한 |
| `src/shared/api/retryPolicy.js` (+`.test.js`) | 새로 | 재시도 판단, 간격, 루프 |
| `src/shared/api/http.js` (+`.test.js`) | 새로 | `request`, `ApiError`, `configureHttp` |
| `src/shared/api/endpoints.js` | 새로 | API 18개 함수, `REQUEST_TYPE`, typedef |
| `src/shared/api/errors.js` (+`.test.js`) | 새로 | code 표 |
| `src/shared/api/myStatus.js` (+`.test.js`) | 새로 | 상태 7개 → 화면 표 |
| `src/shared/time/serverClock.js` (+`.test.js`) | 새로 | `createServerClock`과 앱에서 쓰는 인스턴스 |
| `src/shared/ui/{AppIcon,BaseButton,NoticeBand,LoadFailed,CrashNotice}.vue` | 새로 | 시안 모양 |
| `src/shared/ui/failureNotice.js` | 새로 | FN-11 문구 표, `useFailureNotice`, `useOnline` |
| `src/app/errorReporting.js` | 새로 | 전역 오류 잡기, 정리, API-18 전송, crash 상태 |
| `src/app/App.vue`, `src/app/main.js` | 수정 | Crash 카드 자리, 오류 처리 설치, 서버 시각 자동 맞춤 시작 |
| `src/app/queryClient.js` | 수정 | 재시도 기본값 |
| `src/app/styles.css` | 수정 | 시안 색 토큰 5개 (`warning-soft`, `warning-soft-border`, `warning-text`, `danger-soft`, `danger-soft-border`), 도는 애니메이션 |
| `src/mocks/fixtures/responses.js` | 새로 | 성공 예시, 상태 7개 예시, `errorBody()` |
| `src/mocks/handlers.js`, `src/mocks/scenarios.js`, `src/mocks/browser.js` | 수정 / 새로 | API별 핸들러, 시나리오 고르기 |
| `docs/05-design.md` | 수정 | 시안 접근 방법, 토큰 표 |
| `docs/06-open-questions.md` | 수정 | F 항목 |
| `docs/plans/2026-12-13-step-1-shared-base.md` | 새로 | 이 계획 |

시안에서 가져온 값:
- 주의 띠: `#FFF6DB` 바탕, `#F2D98A` 테두리, `#6B4A00` 글자
- 오류 띠: `#FEF1F0` 바탕, `#F7C8C3` 테두리, 글자는 기존 `danger-text`
- 진행 중 버튼: `disabled` 바탕에 `text` 글자, 도는 표시, `cursor: progress`
- 보조 버튼: 흰 바탕에 `border-strong` 테두리
- Crash와 LoadFailed는 가운데 정렬 카드입니다. 56px 원 아이콘, 22px 제목

## 구현 순서

- [x] 1. 이 계획을 `docs/plans/`에 저장하고, `dev`에서 `feat-shared-base` 브랜치를 만듭니다
- [x] 2. style 정리
- [x] 3. 문서: 05-design의 시안 위치와 토큰
- [x] 4. `config.js`와 `retryPolicy`, 테스트
- [x] 5. `serverClock`과 테스트. `http.js`가 이 파일을 쓰므로 먼저 만듭니다
- [x] 6. `http.js`, `endpoints.js`, 테스트
- [x] 7. `errors.js`, `myStatus.js`, 테스트
- [x] 8. `queryClient`의 재시도 기본값
- [x] 9. 토큰, `AppIcon`, `BaseButton`, `NoticeBand`, `LoadFailed`, `failureNotice.js`
- [x] 10. `errorReporting.js`, `CrashNotice`, `App.vue`와 `main.js` 연결 (서버 시각 자동 맞춤 포함)
- [x] 11. MSW 예시, 핸들러 18개, 시나리오 4개
- [x] 12. 검증 (아래), 06 F 기록, 계획 문서 상태 갱신

## 커밋 단위

커밋마다, 또는 묶음마다 메시지를 보여드리고 허락을 받은 뒤 커밋합니다.

1. `docs: 1단계 공통 기반 계획`
2. `style: 기존 코드 세미콜론과 반복문 정리`
3. `docs: 시안 위치와 안내 띠 색 토큰`
4. `feat(shared): 설정 값과 재시도 정책` (Refs: step-1)
5. `feat(shared): 서버 시각` (Refs: step-1)
6. `feat(shared): fetch 래퍼와 API 함수 18개` (Refs: step-1)
7. `feat(shared): 에러 code 표와 내 상태 표` (Refs: step-1)
8. `feat(app): vue-query 재시도 기본값 교체` (Refs: step-1)
9. `feat(shared): 장애 안내 띠와 공통 버튼` (Refs: FN-11)
10. `feat(app): 화면 오류 처리와 오류 로그 전송` (Refs: FN-11)
11. `feat(mocks): API 18개 응답 예시와 실패 시나리오` (Refs: step-1)
12. `docs: 1단계에서 정한 것 기록`

## 확인 방법

- 명령: `npm run lint`, `npm run test`, `npm run build`. gzip 크기를 기준선과 비교합니다 (지난 기준: JS 44.64 kB, CSS 2.40 kB)
- 테스트 (07-plan 2절의 1단계 몫)
  - `retryPolicy`: 간격이 1, 2, 4, 8, 10, 10초로 갑니다. `Retry-After`가 먼저입니다. 502·503·504·시간 초과·네트워크 끊김만 다시 보내고 4xx는 보내지 않습니다. 지터는 0.8~1.2배 안입니다. 루프는 `online`에 바로 다시 시도하고 abort에 멈춥니다
  - `http`
    - HTML 본문의 503에서 `code: null`이 되고 해석 오류가 나지 않습니다
    - 시간 초과와 네트워크 끊김을 구분합니다
    - `Authorization`은 인증 API에만 붙고, API-08에는 헤더가 하나도 없습니다
    - `Idempotency-Key`와 `X-Entry-Token`이 그대로 실립니다
    - `Retry-After`의 초 단위와 날짜를 모두 해석합니다
    - 응답의 `serverTime`이 `serverClock`에 전달됩니다
  - `serverClock`: 기기 시계가 3분 틀려도 남은 시간이 맞습니다. 왕복 시간의 절반을 더합니다. 다시 맞추면 값이 바뀝니다. 맞추기 전에는 기기 시계를 씁니다
  - `myStatus`: code 7개 모두 화면이 있고, 모르는 code에도 기본 처리가 있습니다
  - `errors`: 03-api 4절의 code 22개 모두 처리가 있고, 모르는 code에도 기본 처리가 있습니다
- 브라우저 (preview `popeye-front`)
  - `?mock=busy`, `?mock=timeout`, `?mock=network-down`: 콘솔과 네트워크에서 API-05 재시도 간격(1·2·4초…)을 확인하고, 화면이 막히지 않는지 봅니다
  - `?mock=server-time-ahead`: `serverClock.now()`와 기기 시각의 차이가 약 3분인지 확인합니다
  - 화면 코드 오류를 일부러 내서 Crash 카드가 뜨고 API-18이 한 번만 가는지 확인합니다. `?mock=busy`에서는 API-18 실패가 다시 로그로 가지 않는지도 봅니다
  - `NoticeBand`의 세 종류와 `LoadFailed`는 아직 쓰는 화면이 없습니다. 확인용 코드는 커밋하지 않고, 브라우저에서 잠깐 붙여 시안과 비교한 뒤 스크린샷으로 보여드립니다
- `VITE_USE_MOCK=false`일 때 `src/mocks/*`를 불러오지 않는 것을 다시 확인합니다

## 명세에 없어서 정한 것, 질문 (06 F-1~F-11에 기록)

1. **재시도 기본값.** CLAUDE.md 규칙 12("기본값을 retryPolicy 함수로")와 04 3절("기본 `retry: false`, 필요한 조회에만")을 함께 지킵니다. 기본값은 retryPolicy 함수로 두되, 이 함수가 요청 종류가 흐름 조회일 때만 재시도합니다. 요청 종류는 `ApiError.requestType`에 실려 옵니다.
2. **API 함수 위치.** 03-api("API 함수는 `endpoints.js`에만")를 따라 18개를 `shared/api/endpoints.js`에 둡니다. CLAUDE.md의 "기능 폴더에 API 함수" 문장과 어긋나므로, 기능 폴더에는 조회 훅만 둡니다.
3. **serverClock은 Pinia가 아닌 모듈입니다.** 04 5절의 코드 모양을 따랐습니다. `http.js`가 컴포넌트 밖에서 부르기 때문입니다.
4. **서버 시각 표본.** API-05와 응답의 `serverTime` 중 마지막에 받은 값을 씁니다.
5. **500.** `isRetryable`에는 넣지 않습니다 (04 3절 코드). 흐름 조회와 같은 결과를 주는 변경만 `isRetryableFor`에서 다시 보냅니다 (C-4 임시 기준).
6. **Retry-After에는 지터를 더하지 않습니다** (04 3절 코드 그대로).
7. **사용자가 멈춘 요청.** `ApiError`로 바꾸지 않고 원래의 `AbortError`를 던집니다. vue-query가 취소로 처리합니다.
8. **모르는 API-06 code.** 팝업 상세로 보내고, 개발 모드에서 경고를 남깁니다.
9. **Crash 카드를 띄우는 조건.** Vue 오류 가운데 setup, render, 컴포넌트 갱신, 비동기 컴포넌트, mount 계열일 때, 그리고 라우터 이동 오류와 `vite:preloadError`일 때 띄웁니다. 이벤트 처리기 오류는 로그만 보냅니다. `ApiError`와 `AbortError`는 로그로 보내지 않습니다.
10. **API-18의 `occurredAt`은 기기 시각입니다.** 명세가 "사용자 기기의 관측 시각"이라고 정했습니다.
11. **FN-11 안내 띠의 문구.** 제목은 명세 문구이고, 설명 문장과 색은 시안을 따릅니다.
    - 번호표 전: 오류 색, "화면을 그대로 두면 계속 시도할게요."
    - 대기 중: 주의 색, "화면을 그대로 두면 다시 연결할게요."
    - 예약 전: 주의 색, "남은 자리를 다시 불러오고 있어요. 남은 예약 시간은 계속 흘러요."
    - 예약 후: 주의 색, 제목 "예약 결과를 확인하고 있어요", 설명 "다시 누르지 않아도 돼요."
    - 오프라인 안내는 시안에 없어서 주의 색으로 하고 설명을 붙이지 않습니다.
12. **`?mock=`는 시작할 때 읽어 `sessionStorage`에 둡니다.** 페이지를 옮겨도 시나리오가 유지되고, `?mock=off`로 끕니다 (D-7).

## 변경 기록

- 2026-12-13 커밋 순서: `http.test.js`와 `myStatus.test.js`가 응답 예시를 쓰므로, 응답 예시(`mocks/fixtures/responses.js`)를 6번 커밋 앞의 `feat(mocks): API 18개 응답 예시`로 옮겼다. 11번 커밋은 `feat(mocks): 핸들러 18개와 실패 시나리오`로 바꿨다.
- 2026-12-13 `REQUEST_TYPE`을 `endpoints.js`가 아니라 `retryPolicy.js`에 뒀다. 재시도 표와 함께 두고, `serverClock`이 `endpoints.js`를 거치지 않게 하려는 것이다.
- 2026-12-13 화면 오류 안내를 두 가지로 나눴다. 지금 화면을 그릴 수 없으면 화면 대신 띄우고, 다음 화면 파일을 받지 못하면 보던 화면 위에 띄운다 (규칙 3). 다른 화면으로 옮겨 가면 지운다 (F-8).
- 2026-12-13 MSW 기본 핸들러가 `serverTime`을 지금 시각으로 바꿔 돌려준다 (F-11). `server-time-ahead`는 모든 응답의 `serverTime`을 3분 앞당긴다.
- 2026-12-13 `LoadFailed`의 진행 중 문구를 따로 만들지 않았다. 명세에 없는 문구를 피하려고 "다시 시도" 글자와 도는 표시만 쓴다.

## 검증 결과

- `npm run lint` 통과, `npm run test` 6개 파일 60개 통과, `npm run build` 통과
- 빌드 gzip: `index.html` 0.26 kB, 처음 받는 JS 49.75 kB (기준선 44.64 kB), CSS 3.30 kB (기준선 2.40 kB), 화면 조각 0.21~0.23 kB. 빌드 결과에 MSW 코드 없음
- 브라우저 (MSW)
  - `?mock=busy`: API-05 재시도 간격 1.17, 2.36, 4.64, 8.31초. 화면은 막히지 않음
  - `http.js`가 고른 실패 종류: 503 HTML은 `http`(`code: null`), `network-down`은 `network`, `timeout`은 10.0초 뒤 `timeout`
  - `?mock=server-time-ahead`: 서버 시계가 기기보다 180초 앞섬. API-05와 API-07 응답 모두 같은 값
  - 그리기 오류를 일부러 냄: 화면 대신 안내, API-18 한 번 (이메일·전화번호 지움, 경로에 쿼리 없음), 같은 오류 반복 때 다시 보내지 않음
  - 화면 파일을 받지 못함: 보던 화면 위에 안내, `RESOURCE_LOAD_ERROR`
  - `?mock=busy`에서 스크립트 오류 2개: API-18을 각 한 번 보내고 503을 받은 뒤 다시 보내지 않음
  - 안내 띠 3종과 버튼 4종의 계산된 색·여백·높이가 시안 값과 같음
  - `useFailureNotice`: 29초에는 안내 없음, 30초가 지나면 단계 안내, 성공하면 지움
- 측정 안 함: 팝업 상세에서 대기 화면까지의 요청 수, 대기 중 1분 동안의 요청 수 (화면이 아직 없음)
