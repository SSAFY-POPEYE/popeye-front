# step-9 전체 흐름 연결 확인 계획

- 작성일: 2026-12-15
- 상태: 완료. `dev`에 합쳐짐 (PR #11, `eee6c01`). 9단계 세션 기록 커밋은 PR #11 뒤에 푸시돼 10단계 PR에 넣음. 12-16 오후 `a6d524a` 연결은 `dev`에 합쳐짐 (PR #13, `34772f0`). 이 상태 줄과 12-16 밤 세션 기록은 합친 뒤에 써서 다음 PR에 넣음. 12-17 `3627bea` 연결은 PR #14로 올림 (열림, 합치기 전). 이 상태 줄과 12-17 세션 기록은 PR을 만든 뒤에 써서 다음 PR에 넣음.
- 브랜치: `chore-connect-api` (`dev` `f2011f6`에서 분기)
- 관련 문서: `docs/07-plan.md` 9단계와 "실제 API 연결", `docs/08-local-backend.md` 3~5절, `docs/03-api.md` 1·5절, `docs/06-open-questions.md` A-1, E-4

## Context

07-plan 9단계는 "가짜 API를 모두 끄고 실제 서버로 처음부터 끝까지 확인"이고, 끝났다는 기준은 "응답이 예시와 다른 곳을 전부 찾아 알린다"입니다. 로컬 백엔드(`main` `c3e7fbb`)는 이 Mac에서 8080 포트로 돌고 있습니다 (터미널 탭 c1).

### 계획을 세우면서 이미 찾은 것 (Swagger 문서와 백엔드 코드를 읽어서 찾음. 실제 호출로 다시 확인)

| # | API | 실제 서버 | 우리 예시(`fixtures`)와 명세 | 화면에 미치는 영향 |
| --- | --- | --- | --- | --- |
| 1 | API-02 로그인 | `{ accessToken, member: { memberId: 1, name } }`. `code`와 `data` 껍데기가 없음. `memberId`가 숫자. `tokenType`, `expiresInSeconds`, `role`이 없음 | `{ code: 'LOGIN_COMPLETED', data: { accessToken, tokenType, expiresInSeconds, member: { memberId: '101', name, role } } }` | **로그인이 되지 않습니다.** `http.js`가 `json.data`를 읽는데 null이 됨 |
| 2 | API-01 회원가입 | `{ memberId: 1 }`. 껍데기가 없고 숫자 | `{ code: 'SIGNUP_COMPLETED', data: { memberId: '101' } }` | 가입은 됐는데 화면은 실패 안내 (`SignupPage.vue`가 `code`를 봄) |
| 3 | API-15 팝업 등록 | `{ popupId: '…' }`. 껍데기가 없고 `createdAt`이 없음. 409 코드는 `IDEMPOTENCY_KEY_CONFLICT`, `REQUEST_IN_PROGRESS`는 없음 | `{ code: 'POPUP_CREATED', data: { popupId, createdAt } }`, 409 `IDEMPOTENCY_KEY_REUSED`·`REQUEST_IN_PROGRESS` | 등록됐는데 화면은 실패 안내 (`useCreateHostPopup.js`가 `code`를 봄) |
| 4 | 없는 경로 | 로그인 전이면 401, 로그인 뒤면 403 (`anyRequest().denyAll()`) | 명세에 없음 | API-06~10, 16~18을 부르면 401·403이 옴. 화면이 어떻게 끝나는지 확인 필요 |
| 5 | API-11, 12 | 경로는 있지만 `501 NOT_IMPLEMENTED` | 명세에 501 없음 | 예약 화면까지 갈 수 없음 (대기열이 없어서 어차피 못 감) |

- **명세대로인 것 (호출해 봄):** API-03, 04, 05. 실패 본문 `{ code, message, fieldErrors }`도 명세대로입니다.
- **문서상으로 명세대로인 것:** API-13, 14는 Swagger 문서의 모양이 명세와 같습니다. 실제 호출로 한 번 더 확인합니다.
- **A-1의 답:** 경로에 `/api`가 없습니다.

## 범위

- **하는 것:**
  - 개발 서버 프록시를 넣습니다. `/api` → `http://localhost:8080`로 넘기고, 넘길 때 `/api`를 뗍니다.
  - MSW를 끄고 실제 서버로 화면과 API를 끝까지 돌려 봅니다.
  - 어긋난 곳을 표로 정리해 알립니다. `docs/08`, `docs/06`과 계획 문서에 결과를 적습니다.
  - 백엔드 담당자에게 보낼 요약을 만듭니다.
- **하지 않는 것:**
  - **어긋난 곳은 고치지 않습니다.** 위 1~3번은 "백엔드를 명세에 맞출지, 명세와 프론트를 서버에 맞출지"를 서산님과 이준희님이 정할 일입니다 (06 A-9, 08 1절 "조용히 맞추지 않는다"). 정해지면 따로 승인받아 고치고, 변경 기록에 적습니다.
  - `mockedApis.js`는 바꾸지 않습니다. 지우면 백엔드를 띄우지 않았을 때 개발 서버에서 화면을 볼 수 없고, 1~3번이 풀리기 전이기 때문입니다. 실제 서버 확인은 `.env.development.local`의 `VITE_USE_MOCK=false`로 합니다.
  - `03-api.md`는 고치지 않습니다. 계약이 정해지면 서산님이 고칩니다.
  - 백엔드 저장소는 고치지 않습니다. 새 테스트도 쓰지 않습니다.

## 바꿀 파일

| 파일 | 새로 만듦 / 수정 | 무엇을 |
| --- | --- | --- |
| `docs/plans/2026-12-15-step-9-connect-api.md` | 새로 | 이 계획. 마지막에 점검 결과 표 |
| `vite.config.js` | 수정 (허락 필요 파일) | `server.proxy`의 `/api` 항목: `target: 'http://localhost:8080'`, `/api`를 떼는 `rewrite`. `changeOrigin`은 켜지 않습니다. 켜면 Host가 8080으로 바뀌어 서버가 CORS 요청으로 보고 거절할 수 있습니다 (추론. 구현할 때 확인). 맨 위 A-1 주석도 고칩니다 |
| `.env.development.local` | 새로 (커밋 안 함, `*.local`로 무시됨) | `VITE_USE_MOCK=false` |
| `docs/08-local-backend.md` | 수정 | 2절 Mac에서 해 본 결과 (JDK 21은 IntelliJ로 받음, Docker CLI는 `~/.docker/bin`, TTL은 초 단위, `queue-app` 8081). 3절 프록시 확정. 5절 연결 현황 표 (백엔드 칸은 12/15 Swagger와 코드로 확인한 사실, 프론트 칸은 "확인함(12/15)"과 차이 한 줄). 새 6절 어긋난 곳 |
| `docs/06-open-questions.md` | 수정 | A-1에 답을 적습니다. 1~3번 결정을 C에, 없는 경로 401·403과 501은 F에 추가합니다 |

## 구현 순서

- [x] 1. `dev`로 바꾸고 `chore-connect-api`를 만듭니다. 계획 문서를 저장합니다.
- [x] 2. `vite.config.js`에 프록시를 넣고, `.env.development.local`을 만듭니다. 개발 서버를 띄웁니다 (`.claude/launch.json`의 `popeye-front`).
  - `/api/server-time`이 200인지 확인합니다.
  - 403 CORS 오류가 나면 멈추고 알립니다.
- [x] 3. API별 점검을 합니다 (08 4절 점검표, curl과 내장 브라우저). 실제 응답을 `fixtures`와 필드 단위로 비교합니다.
  - 테스트 계정은 로컬 DB에 만듭니다. 이메일은 `*@example.test`를 씁니다.
  - 데이터를 만드는 방법:
    - 팝업 등록(API-15)으로 몇 분 뒤에 열리는 팝업을 만들어, 목록과 상세에서 `UPCOMING` → `OPEN`을 봅니다.
    - 예약 조회(API-13, 14)는 백엔드의 `scripts/seed-reservation-queries.sql`을 로컬 DB에 한 번 실행해 예약 한 건을 만듭니다 (백엔드 README에 적힌 방법).
  - 실패 응답도 만들어 봅니다: 입력 오류, 401, 없는 대상, 중복 가입, 같은 키 재전송(200), 다른 본문(409).
- [x] 4. 화면을 처음부터 끝까지 돌립니다. 화면마다 "안내 없이 끝나는 곳이 있는지"를 적습니다.
  - 회원가입 → 로그인 → 목록 → 상세(로그아웃, 로그인) → 줄 서기 → 마이페이지 → 예약 완료(시드 예약) → 팝업 등록 → 관리 목록·상세
  - 1번 때문에 로그인이 막히면, 로그인이 필요한 화면은 curl 결과로만 판단합니다. 코드를 우회해 고치지 않습니다.
- [x] 5. 로그인 만료를 확인합니다. 서버를 `JWT_ACCESS_TOKEN_TTL=120s`로 다시 띄웁니다. 401 → 로그인 → 보던 화면으로 돌아오는지는 로그인이 될 때만 볼 수 있으므로, 1번 때문에 안 되면 "확인 못 함"으로 적습니다. → 확인 못 함 (1번 때문에 화면에서 로그인이 되지 않음. 서버는 120s로 다시 띄우지 않음)
- [x] 6. 결과를 문서에 적고 백엔드에 보낼 요약을 만듭니다. `lint`, `test`, `build`를 돌립니다.

## 커밋 단위

1. `docs: 9단계 실제 서버 연결 확인 계획`
2. `chore: 개발 서버에서 /api를 로컬 백엔드로 넘기는 프록시`
3. `docs: 9단계 실제 서버 연결 확인 결과` (08, 06, 계획 문서)

어긋난 곳을 고치는 커밋은 이 계획에 넣지 않습니다. 커밋은 할 때마다 따로 허락받습니다.

## 확인 방법

- **명령:** `npm run lint`, `npm run test`, `npm run build`. 프록시는 개발 서버에만 영향이 있어 gzip 크기는 같아야 합니다. 같은지 보고합니다.
- **MSW:** 기본 설정(`VITE_USE_MOCK=true`)에서 지금처럼 가짜 API가 답하는지 봅니다. `.env.development.local`을 잠시 옮겨 확인합니다.
- **실제 서버:** 위 3~5번. 결과는 API마다 "같음 / 다름(무엇이)", 화면마다 "안내와 함께 끝남 / 안 끝남"으로 표에 남깁니다.

## 명세에 없어서 정한 것, 질문

- **개발 서버만 정한 것:** 개발 서버에서는 프론트가 `/api`를 붙이고 프록시가 뗍니다. 배포 환경에서 `/api`를 어떻게 할지는 E-4, E-6과 함께 박장한님에게 묻습니다 (06에 추가).
- **서산님이 정할 것:** 1~3번 응답 껍데기를 누구에게 맞출지. 이준희님과 정하셔야 합니다 (API-01, 02, 15 담당). 결과 보고와 함께 다시 여쭙겠습니다.

## 결과 (12-15)

자세한 표는 `docs/08-local-backend.md` 5절(연결 현황)과 6절(어긋난 곳)에 있습니다.

- **예시와 같음:** API-03, 04, 05, 13, 14의 성공 모양. 모든 API의 실패 본문 `{ code, message, fieldErrors }`. 단, 6절 4의 405·404는 예외입니다.
- **예시와 다름:**
  - API-01·02·15: 성공 응답에 껍데기가 없습니다 (C-14). 화면에서 회원가입과 로그인이 모두 "처리하지 못했어요"로 끝났습니다. 서버는 201과 200을 줬습니다.
  - API-15: 409 코드 이름이 다릅니다 (C-16).
  - 없는 경로: 401·403이 오고, 405·404는 Spring 기본 본문입니다 (C-15).
  - API-11·12: 501을 줍니다 (F-68).
  - API-04: 상세에 이미 시작한 시간대도 들어 있습니다 (F-67).
- **화면에서 확인한 것:**
  - 목록과 상세: 실제 데이터로 안내와 함께 끝났습니다. 직접 등록한 팝업 636이 14:33에 새로고침 없이 "예약 중"으로 바뀌었습니다.
  - 로그인이 필요한 화면: `/login?redirect=…`로 갔습니다.
- **확인하지 못한 것:** 로그인한 뒤의 모든 화면(대기, 마이페이지, 예약 완료, 팝업 등록, 관리 목록·상세), 로그인 만료. 모두 API-02 차이 때문입니다.
- **만든 데이터 (로컬 DB에만):**
  - 테스트 계정 4개 (`*@example.test`)
  - 팝업 636 (API-15로 등록)
  - 예약 조회 시드 한 번 (팝업 637, 예약 ID 1)

## 끝난 뒤

로컬 백엔드는 켜 둡니다. 세션을 마무리할 때 터미널 탭 c1을 멈추고 `docker compose stop mysql redis`로 끕니다.

## 변경 기록

- 12-15: 5번에서 서버를 `120s`로 다시 띄우지 않았다. 1번 차이 때문에 화면에서 로그인이 되지 않아, 다시 띄워도 401 흐름을 볼 수 없었다. 계획에 적은 "확인 못 함" 처리에 따랐다.

## 백엔드 수정 뒤 재확인 (12-15 저녁, 승인됨)

백엔드가 최신 노션 명세로 고쳤다고 해서 백엔드 `main`을 받았다 (`cb52b24` → `632ceeb`). 업무 API에 `/api`가 붙었고(#63), API-01·02가 명세대로 바뀌었고(#65, #67), 회원 역할(V9)과 API-16이 들어왔다.

서산 결정:

- 회원가입 비밀번호 규칙은 서버 규칙에 맞춘다 (8자 이상, UTF-8 72바이트 이하, 한글·공백·제어·서식 문자 불가)
- 예시와 같다고 확인한 API는 `mockedApis`에서 뺀다
- 남은 차이(API-15 껍데기와 409 이름, API-16 `createdAt`·`ENDED`)는 알리고 기다린다

### 구현 순서

- [x] 1. 백엔드를 새 `main`으로 다시 띄움 (옛 서버 중지, `flyway-dev`는 이미 V9, `bootRun` 1800s)
- [x] 2. 프록시에서 `/api` 떼기 제거 (`vite.config.js`, 허락받음), `.env.development.local` 만듦 (허락받음)
- [x] 3. API 재점검 (비교 스크립트, curl)
- [x] 4. 화면 끝까지 (회원가입 → 관리 상세)
- [x] 5. 로그인 만료 (120s로 다시 띄워 확인, 끝나고 1800s로 되돌림)
- [x] 6. 비밀번호 규칙 맞추기 (`signupForm.js`, `SignupPage.vue`, `03-api.md`, `02-screens.md`, `06` F-15)
- [x] 7. `mockedApis` 정리 (API-01~05, 13, 14 뺌) + 시나리오 처리 수정 (변경 기록)
- [x] 8. 문서 (`08` 2·3·4·5·6절, `06` A-1, C-14~17, E-7, F-66·69·70), `lint`, `test`, `build`

### 결과

- 같음: API-01, 02, 03, 04, 05, 13, 14 (필드 단위). 실패 응답과 비밀번호 규칙 15가지도 화면 검사와 서버 결과가 같다.
- 다름: API-15 (껍데기 없음, 409 `IDEMPOTENCY_KEY_CONFLICT`), API-16 (`createdAt`·`ENDED` 없음). API-17은 아직 없다 (404 Spring 기본 본문).
- 화면: 모든 화면이 안내와 함께 끝났다. 대기 화면 주소를 직접 열면 안내 없이 상세로 돌아간다 (기존 설계). 기본 설정에서 실제 팝업으로 MSW 대기열을 타면 예약 화면이 비어 있다 (F-70).
- 로그인 만료: 401 → `/login?redirect=…` → 다시 로그인 → 보던 화면. 확인함.
- 자세한 표는 `docs/08-local-backend.md` 6절 끝.

### 커밋 단위 (할 때마다 허락받음)

1. `chore: 백엔드 /api 접두사에 맞춰 개발 서버 프록시 수정` (`vite.config.js`)
2. `fix(auth): 회원가입 비밀번호 검사를 서버 규칙에 맞춤` (`signupForm.js`, `SignupPage.vue`, `03-api.md`, `02-screens.md`, `06` F-15)
3. `chore(mocks): 실제 서버에 연결한 API를 MSW 목록에서 제외` (`mockedApis.js`, `handlers.js`, `browser.js`)
4. `docs: 백엔드 수정 뒤 9단계 재확인 결과` (`08`, `06`, 이 문서)

### 변경 기록

- 12-15 저녁: 7번에서 API-04를 목록에서 빼자 `?mock=` 대기·예약 시나리오가 "찾을 수 없는 팝업이에요"로 끝났다 (계획은 "그대로 동작"을 가정). 서산에게 묻고 "시나리오를 고르면 모든 API를 MSW가 답한다"로 바꿨다. 계획에 없던 `src/mocks/handlers.js`, `src/mocks/browser.js`를 고쳤다 (승인받음).
- 12-15 저녁: `flyway-dev`는 계획대로 돌렸지만 V9가 이미 적용돼 있었다 ("No migration necessary").
- 12-15 저녁: 7번 확인 때 `.env.development.local`을 scratchpad로 옮겼다. 다시 둘지는 서산이 정한다.

## 백엔드 `1683c24` 재확인 (12-16, 승인됨)

12-15 저녁에 남긴 차이(API-15 껍데기와 409 이름, API-16 `createdAt`·`ENDED`, API-17 없음)를 백엔드가 고쳤다 (PR #69·#71·#73, DB 마이그레이션 없음). 백엔드 `main`을 풀하고(`632ceeb` → `1683c24`) 다시 띄웠다.

### 구현 순서

- [x] 1. `mockedApis.js`에서 API-15·16·17 삭제 (남은 것: API-06~12, 18)
- [x] 2. 화면 확인 (기본 설정, 백엔드 켬): 등록 → 관리 상세, 관리 목록의 "운영 종료", 관리 상세(642·639·남의 팝업 12), `?mock=host-create-in-progress`·`host-create-timeout`·`off`
- [x] 3. 문서 (`08` 2·3·5·6절, `06` C-14~17)
- [x] 4. `lint`, `test`, `build`

### 결과

- API-15·16·17이 예시와 같다. 409는 `IDEMPOTENCY_KEY_REUSED`. `ENDED`는 로컬 DB에서 테스트 팝업 639의 종료 시각을 과거로 바꿔 확인했다.
- C-14, C-16, C-17이 풀렸다. C-15는 API-06~10·18에만 남았다.
- 남의 팝업 관리 상세는 "찾을 수 없는 팝업이에요"로 끝난다. 다만 처음 두 번은 2초쯤 "팝업 정보를 불러오지 못했어요"가 보였고, 다시 열면 재현되지 않았다 (원인 못 찾음, `08` 6절 끝).
- 자세한 표는 `docs/08-local-backend.md` 6절 끝 "12-16".

### 커밋 단위 (할 때마다 허락받음)

1. `chore(mocks): API-15·16·17을 MSW 목록에서 제외`
2. `docs: 백엔드 1683c24 재확인 결과`

### 변경 기록

- 없음

## 백엔드 `a6d524a` 연결 (12-16, 승인됨)

백엔드 `main`을 풀했다 (`1683c24` → `a6d524a`). 새로 생긴 것:

- PR #77: API-06~10. core(8080)가 아니라 queue-app(8081)에 있다
- PR #75: API-18 (core)
- PR #62: 전역 오류 응답 통일 (C-15의 `fix/13`)

DB는 V10(`queue_control`, `queue_reservation_claims`)이 생겼다. 로컬에서 두 앱을 띄워 호출하니 API-06~10·18의 응답 모양, 상태 코드, `code`, 캐시 헤더가 예시와 같았다.

- 브랜치: `chore-connect-queue` (`dev` `603715b`에서 분기)
- 서산 결정 (12-16):
  - API-06~10은 지금 `mockedApis`에서 뺀다. 12-15 규칙 "예시와 같으면 뺀다"를 따른다. API-11·12가 501이라 예약 화면의 F-70은 지금과 같다
  - C-1·C-11·F-63의 `06` 반영은 계속 미룬다
- 하지 않는 것: API-11·12 연결과 F-70 처리, `03-api.md`·`endpoints.js`·`fixtures`·`errors.js` 수정(어긋난 곳 없음), 배포 경로 분리(E-7에 질문만), 백엔드 저장소 수정, 새 테스트

### 구현 순서

- [x] 1. 브랜치 준비 (`dev`를 `origin/dev`로 맞추고 `chore-connect-queue`를 만듦)
- [x] 2. `vite.config.js` 프록시를 나눈다 (허락받음). 대기열 경로 `^/api/popups/[^/]+/(me|queue|entry)(/|\?|$)`만 8081로 보낸다
- [x] 3. `mockedApis.js`에서 API-06~10, 18을 뺀다
- [x] 4. 화면 확인 (기본 설정, 백엔드 두 앱 켬)
  - 줄 서기 → 대기 → 입장 → 예약 화면
  - 요청 헤더 (API-08에 인증 없음, API-10에 `X-Entry-Token`)
  - 새로고침
  - 5분 만료 → 다시 줄 서기
  - TURN_MISSED (시간이 되면)
  - API-18
  - `?mock=` 시나리오
- [x] 5. 문서 (`08` 2·3·5·6절, `06` C-15·E-7·F-70·F-77), `lint`, `test`, `build`

### 커밋 단위 (할 때마다 허락받음)

1. `docs: 10단계 세션 기록과 계획 상태` (12-16 세션 마무리 때 커밋하지 않은 두 파일)
2. `chore: 개발 서버에서 대기열 API를 queue-app으로 넘기는 프록시` (`vite.config.js`)
3. `chore(mocks): API-06~10·18을 MSW 목록에서 제외` (`mockedApis.js`)
4. `docs: 백엔드 a6d524a 연결 결과` (`08`, `06`, 이 문서)

### 결과

자세한 표는 `docs/08-local-backend.md` 6절 끝 "12-16 오후"에 있다.

- **같음:** API-06~10·18의 응답 모양, 상태 코드, `code`, 캐시 헤더. 예시·명세와 다른 곳이 없어 `03-api.md`, `endpoints.js`, `fixtures`는 고치지 않았다.
- **화면 (기본 설정):**
  - 줄 서기 → 대기 → 입장 → 예약 화면까지 실제 queue-app으로 갔다.
  - 새로고침, 주소 직접 입력, 만료 → 다시 줄 서기, TURN_MISSED → 다시 줄 서기가 모두 안내와 함께 끝났다.
  - API-08 요청에는 헤더가 없고 `credentials: omit`이다.
  - API-18은 202로 접수되고 core 로그에 남았다.
- **안내 없이 끝난 곳:** 예약 화면의 F-70. API-11이 MSW라 실제 팝업의 시간대가 비어 있다. 요청이 반복되지는 않고, 5분 뒤 만료 안내로 끝난다. 백엔드 API-11·12가 생기면 다시 본다.
- **새로 찾은 것:** F-77. 운영 종료 뒤 API-06·08이 404를 준다 (코드로 확인).
- **시나리오:** `?mock=ticket-busy`, `?mock=reserve-timeout-saved`, `?mock=off`는 바꾸기 전과 같다.
- **명령:** `lint` 통과, `test` 6개 파일 60개 통과, `build` 통과.
  - 가장 큰 파일은 `index` 155.99 kB / gzip 57.38 kB, `ReservePage` 17.75 kB / gzip 6.79 kB.
  - MSW와 `mockedApis`는 빌드 결과에 없다 (`dist`에 MSW 파일 없음). 바꾸기 전 빌드와 나란히 비교하지는 않았다.
- **확인하지 못한 것:** queue-app이 꺼졌을 때의 화면, `VITE_USE_MOCK=false`의 예약 화면(실제 API-11 501), 화면의 `QUEUE_NOT_OPEN`.

### 변경 기록

- 12-16: 브랜치 준비에서 `git checkout dev`가 실패했다. `feat-admin`에 커밋 전인 10단계 계획 파일이 옛 `dev`의 같은 파일을 덮게 되어 막혔다. 명령을 파이프로 이어 써서 실패가 가려졌고, 다음 명령 `git merge --ff-only origin/dev`가 `feat-admin`에서 돌았다. 그래서 로컬 `feat-admin`이 `dbf713b` → `603715b`로 fast-forward됐다 (푸시 안 함). 서산 허락을 받아 `git branch -f feat-admin dbf713b`로 되돌렸다. `chore-connect-queue`는 의도대로 `603715b`에서 만들어졌다. `dev`는 `git fetch origin dev:dev`로 맞췄다.

## 백엔드 `3627bea` 연결 (12-17, 승인됨)

백엔드 `main`을 풀했다 (`a6d524a` → `3627bea`). 새로 생긴 것은 PR #79(API-11·12 대기열 연동) 하나다. DB는 V11(`queue_reservation_claims`의 키 유일 제약 삭제)이 생겼다.

core를 `QUEUE_BASE_URL`(queue-app 주소)과 함께 띄우면 API-11·12가 queue-app에 입장 토큰을 확인한다. 이 값이 없으면 예전처럼 501이다. 로컬에서 두 앱을 띄워 scratchpad 스크립트로 불렀다 (팝업 74·142). 응답 모양, 상태 코드, `code`, 캐시 헤더가 `03-api.md`·`fixtures`와 같았다. queue-app을 끄면 API-11·12가 503 `SERVICE_BUSY`(`Retry-After: 1`)를 주고, 이미 확정된 예약은 키와 상관없이 200으로 돌려준다.

- 브랜치: `chore-connect-reservation` (`test-loadtest` `181f782`에서 분기). `181f782`(12-16 밤 세션 기록과 이 문서의 상태 줄)도 step-9 문서를 고쳐서, `dev`에서 따면 다음 PR에서 같은 줄이 부딪힌다. 그래서 이 PR에 함께 넣는다.
- 하지 않는 것:
  - F-70의 화면 처리. 서산이 정할 항목이라 결과만 적는다.
  - `03-api.md`, `endpoints.js`, `fixtures`, `errors.js` 수정. 어긋난 곳이 없다.
  - 명세에 없는 동작 두 가지(예약 뒤 API-11 403, `REQUEST_IN_PROGRESS`의 뜻)의 코드 처리. `06` F-78·F-79에 기록만 한다.
  - `vite.config.js` 수정, C-1·C-11·F-63, 관리자 리포트, 백엔드 저장소 수정, 새 테스트.

### 구현 순서

- [x] 1. 브랜치 준비 (`test-loadtest` `181f782`에서 `chore-connect-reservation`)
- [x] 2. `mockedApis.js`에서 API-11·12를 뺀다
- [x] 3. 화면 확인 (기본 설정, 백엔드 두 앱 켬, core는 `QUEUE_BASE_URL`로)
  - a. 줄 서기 → 대기 → 입장 → 예약 화면. 실제 시간대, API-10 호출, 남은 시간, 요청 헤더
  - b. 예약하기 → 201 → 완료 화면
  - c. 완료 뒤 뒤로 가기, 예약 화면 주소 직접 입력 → 완료 화면
  - d. 예약 전 새로고침 → 그대로 머묾
  - e. 두 탭에서 다른 시간대로 예약 → 먼저 잡힌 예약을 보여줌
  - f. queue-app만 끄고 예약하기 → 재시도 안내, 보던 내용 유지 → 다시 켜면 같은 키로 201
  - g. `?mock=` 시나리오: `reserve-timeout-saved`, `reserve-in-progress`, `slots-sold-out`, `entry-not-started`, `off`
  - h. (시간이 되면) 5분 만료
- [x] 4. 문서 (`08` 2·3·5·6절, `06` F-70·F-78·F-79, 이 문서)
- [x] 5. `lint`, `test`, `build`

### 커밋 단위 (할 때마다 허락받음)

1. `chore(mocks): API-11·12를 MSW 목록에서 제외` (`mockedApis.js`)
2. `docs: 백엔드 3627bea 연결 결과` (`08`, `06`, 이 문서)

### 결과

자세한 표는 `docs/08-local-backend.md` 6절 끝 "12-17"에 있다.

- **같음:** API-11·12의 응답 모양, 상태 코드, `code`, 캐시 헤더. `03-api.md`, `endpoints.js`, `fixtures`, `errors.js`는 고치지 않았다.
- **화면 (기본 설정):**
  - 줄 서기 → 대기 → 입장 → 예약 → 완료까지 처음으로 실제 서버만으로 이어졌다. F-70의 멈춤이 없어졌고, 화면이 API-10을 부른다.
  - 새로고침, 완료 뒤 뒤로 가기, 주소 직접 입력, 두 탭 예약, 5분 만료가 명세대로 끝났다.
  - queue-app이 꺼지자 API-12 503을 같은 키로 약 1초마다 다시 보냈다. 보던 화면은 지우지 않고 "접속이 많아 다시 시도하고 있어요"를 보여줬다. 다시 켜자 201로 완료 화면에 갔다.
- **명세에 없는 동작:** F-78(예약 뒤 API-11 403, 화면 영향 없음), F-79(`REQUEST_IN_PROGRESS`의 뜻). 둘 다 고치지 않았다.
- **시나리오:** `slots-sold-out`, `reserve-in-progress`, `entry-not-started`, `reserve-timeout-saved`, `off`가 모두 안내와 함께 끝났다 (바꾸기 전과 나란히 비교하지는 않았다).
- **명령:** `lint` 통과, `test` 6개 파일 60개 통과, `build` 통과.
  - 가장 큰 파일은 `index` 155.99 kB / gzip 57.38 kB, `ReservePage` 17.75 kB / gzip 6.79 kB. 12-16과 같다.
  - 앱 번들에는 MSW 코드가 없다 (`setupWorker`, 시나리오 문자열 검색 0건). 다만 `dist/mockServiceWorker.js`는 있다. 12-13부터 `public/`에 있던 파일이 그대로 복사된 것이다. 12-16 결과의 "`dist`에 MSW 파일 없음"은 틀린 기록이다. 이번 변경과는 관계없다.
- **확인하지 못한 것:**
  - 실제 서버의 `SLOT_SOLD_OUT`·`POPUP_SOLD_OUT`. 남은 자리가 8~24라 직접 채우기 어렵다.
  - 실제 서버의 시간 초과, 같은 키·다른 키의 `REQUEST_IN_PROGRESS`.
  - `VITE_USE_MOCK=false`인 개발 서버.

### 변경 기록
